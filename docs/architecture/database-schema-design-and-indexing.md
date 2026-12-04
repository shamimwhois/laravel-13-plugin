# Laravel 13 & High-Speed MySQL 8.4 LTS / PostgreSQL Database Schema Design, ERD & Polyglot AI Architecture

> **Document**: `docs/architecture/database-schema-design-and-indexing.md`  
> **Target Framework**: Laravel 13 & PHP 8.5+ / 8.6+  
> **Scope**: Mermaid ERD Modeling, MySQL 8.4 LTS InnoDB Clustered Physics vs PostgreSQL Heap, Zero-Downtime Online DDL (`INSTANT`/`INPLACE`, Error 1553 FK Swap, Expand → Migrate → Contract), Eloquent PHP 8 Attributes, Typed Generics, ESR & Virtual JSON Indexing, 1M+ Row Pagination, SHA-256 Hash-Sharded Media, `RANGE COLUMNS` Partitioning, 4-Tier Real-Time AI Polyglot & Transactional Outbox, ProxySQL Pooling, Multi-DB Redis Isolation, `MassPrunable` Cleanup, and `EXPLAIN ANALYZE` Diagnostics.

---

## 1. Executive Architectural Decision Framework

Database schema design sets the permanent physical performance envelope of an application. Poor choices in Primary Key width, non-sargable queries, locking DDL migrations, or pushing real-time AI streams and vectors into a single relational engine create catastrophic write contention and unrecoverable outages at 1M+ rows.

```mermaid
flowchart TD
    Domain["Domain Entities & Access Patterns"] --> ERD["1. Physical Mermaid ERD (3NF + Tenant Keys + Partition Boundaries)"]
    ERD --> Engine{"Engine & Workload Tier"}

    Engine -- "High-Write MySQL 8.4 InnoDB" --> DualPK["Dual-Key Hybrid: BIGINT PK + BINARY(16) public_uuid"]
    Engine -- "PostgreSQL / Moderate SaaS" --> UlidPK["ULID / UUIDv7 PK"]
    Engine -- "10M+ Time-Series (MySQL)" --> PartPK["RANGE COLUMNS(created_at) + Composite PK (id, created_at)"]

    DualPK --> Eloquent["PHP 8 Model Attributes (#[Table], #[Fillable], #[UseEloquentBuilder])"]
    UlidPK --> Eloquent
    PartPK --> Eloquent

    Eloquent --> DDL["Zero-Downtime Online DDL (INSTANT / INPLACE, LOCK=NONE)"]
    DDL --> Indexing["ESR Composite + Virtual JSON + Covering Indexes (Sargable)"]
    Indexing --> Polyglot["4-Tier Polyglot Data Plane: Redis Streams + MySQL/ProxySQL + pgvector/Pinecone + Kafka/Horizon Outbox"]
```

---

## 2. InnoDB Clustered Storage Physics vs PostgreSQL Heap & Primary Key Strategy

Understanding physical storage differences between PostgreSQL and **MySQL 8.4 LTS InnoDB** prevents 90% of post-migration performance regressions:

- **PostgreSQL (Heap Table)**: Rows live in an unordered heap; both primary and secondary indexes store 6-byte physical tuple pointers (`ctid`). Random UUID primary keys have minimal secondary-index amplification.
- **MySQL 8.4 LTS InnoDB (Clustered Index-Organized Table)**: Rows are physically sorted inside the Primary Key B-Tree leaf pages, and **every secondary index stores a full copy of the Primary Key** as its row locator.
  - Using a random `CHAR(36)` UUIDv4 as an InnoDB PK causes continuous 16 KB page splits, 50% fill-factor fragmentation, and bloats every secondary index by 36 bytes per row!
  - **Optimal MySQL 8.4 Strategy (Dual-Key Hybrid)**: Keep the clustered internal PK as `BIGINT UNSIGNED AUTO_INCREMENT` (8 bytes, strictly sequential, zero page splits) and expose a unique `public_uuid BINARY(16)` (16 bytes via `UUID_TO_BIN(UUID(), 1)` for UUIDv1 or `UUID_TO_BIN($uuidv7, 0)` for RFC 9562 UUIDv7) or `public_ulid CHAR(26)` for public APIs and route model binding.

| Identifier Strategy | Column Definition | Secondary Index Cost | B-Tree Locality | Anti-Scraping | Recommended Target |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Dual-Key Hybrid** *(MySQL 8.4 Default)* | `BIGINT UNSIGNED` PK + `public_uuid BINARY(16)` UK | **8 bytes** | Optimal (append-only) | Immune (external UUID/ULID only) | High-write MySQL 8.4 tables with 3+ secondary indexes (orders, media, AI conversations). |
| **Direct ULID PK** | `$table->ulid('id')->primary()` (`CHAR(26)`) | 26 bytes | Excellent (ms time-ordered) | Immune | PostgreSQL SaaS tables & moderate-index Laravel models (`HasUlids`). |
| **Direct UUIDv7 PK** | `$table->uuid('id')->primary()` or `BINARY(16)` | 16–36 bytes | Excellent (RFC 9562) | Immune | Cross-service event meshes (Kafka, Snowflake, microservices). |
| **Composite Partition PK** | `PRIMARY KEY (id, created_at)` | 16 bytes | Optimal per monthly partition | Internal / paired with external ID | MySQL `RANGE COLUMNS(created_at)` partitioned tables (`ai_messages`, audit trails). |

---

## 3. Entity-Relationship Diagram (ERD) Architecture & Modeling Standards

Every new domain module or schema redesign MUST produce a verified Mermaid `erDiagram` before authoring migrations.

### 3.1 ERD & Schema Integrity Rules
1. **Tenant Leftmost Rule**: Every multi-tenant table includes `tenant_id` as the leftmost column of composite query indexes and composite unique constraints (`UNIQUE (tenant_id, sku)`).
2. **Soft-Delete Uniqueness Pattern**: Because `NULL != NULL` in SQL unique constraints, `UNIQUE (tenant_id, email, deleted_at)` permits duplicate active rows!
   - **PostgreSQL**: Partial unique index `CREATE UNIQUE INDEX uq_users_active_email ON users (tenant_id, email) WHERE deleted_at IS NULL`.
   - **MySQL 8.4**: Virtual Generated Column `active_flag TINYINT GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) VIRTUAL` + `UNIQUE KEY uq_users_active_email (tenant_id, email, active_flag)`.
3. **MySQL Partitioned-Table FK Constraint Rule (`ERROR 1506`)**: MySQL InnoDB does **not** allow SQL `FOREIGN KEY` constraints on partitioned tables, and requires the partition key (`created_at`) in every `PRIMARY KEY` / `UNIQUE KEY`. Document partitioned relationships explicitly as logical FKs in the ERD and enforce ownership via domain transactions + `outbox_events`.
4. **Intentional Denormalization Boundaries**: Keep transactional truth in 3NF; restrict denormalized columns (`rolling_summary`, `total_tokens`, `order_items_count`) to transactionally maintained read caches.

### 3.2 Production ERD #1: Multi-Tenant Commerce & Tenant-Scoped Hash-Sharded Media

```mermaid
erDiagram
    TENANTS ||--o{ USERS : employs
    TENANTS ||--o{ CUSTOMERS : owns
    TENANTS ||--o{ PRODUCTS : manages
    TENANTS ||--o{ ORDERS : scopes
    TENANTS ||--o{ MEDIA_FILES : isolates
    CUSTOMERS ||--o{ ORDERS : places
    ORDERS ||--|{ ORDER_ITEMS : contains
    PRODUCTS ||--o{ ORDER_ITEMS : billed_in

    TENANTS {
        bigint id PK
        binary_16 public_uuid UK
        varchar_120 slug UK
        varchar_160 name
        datetime created_at
    }
    USERS {
        bigint id PK
        bigint tenant_id FK
        binary_16 public_uuid UK
        varchar_191 email
        datetime deleted_at
        tinyint active_flag "VIRTUAL UK helper"
    }
    CUSTOMERS {
        bigint id PK
        bigint tenant_id FK
        binary_16 public_uuid UK
        varchar_191 email
        datetime created_at
    }
    PRODUCTS {
        bigint id PK
        bigint tenant_id FK
        varchar_64 sku
        bigint unit_price_cents
        json meta_json
        varchar_80 brand_slug "VIRTUAL B-Tree indexed"
    }
    ORDERS {
        bigint id PK
        bigint tenant_id FK
        bigint customer_id FK
        binary_16 public_uuid UK
        varchar_32 status
        bigint total_amount_cents
        datetime created_at
    }
    ORDER_ITEMS {
        bigint id PK
        bigint order_id FK
        bigint product_id FK
        int quantity
        bigint unit_price_cents
    }
    MEDIA_FILES {
        bigint id PK
        bigint tenant_id FK
        binary_16 public_uuid UK
        binary_32 content_hash "UK (tenant_id, content_hash)"
        varchar_128 storage_path "tenants/{tid}/a4/f9/{sha256}.ext"
        varchar_255 original_name "Download header only"
        tinyint is_attached "Indexed with created_at"
        datetime created_at
    }
```

### 3.3 Production ERD #2: 4-Tier Real-Time AI Polyglot & Transactional Outbox

```mermaid
erDiagram
    TENANTS ||--o{ AI_CONVERSATIONS : isolates
    USERS ||--o{ AI_CONVERSATIONS : owns
    AI_CONVERSATIONS ||--o{ AI_MESSAGES : "logs (partitioned logical FK)"
    AI_CONVERSATIONS ||--o{ AI_TOOL_EXECUTIONS : audits
    AI_CONVERSATIONS ||--o{ OUTBOX_EVENTS : publishes
    TENANTS ||--o{ KNOWLEDGE_CHUNKS : "filters (pgvector / Pinecone)"

    AI_CONVERSATIONS {
        bigint id PK
        binary_16 public_uuid UK
        bigint tenant_id FK
        bigint user_id FK
        varchar_64 model_name
        text rolling_summary
        int total_tokens
        datetime updated_at
    }
    AI_MESSAGES {
        bigint id PK "Composite PK (id, created_at)"
        datetime created_at PK "RANGE COLUMNS partition key"
        bigint conversation_id "Indexed logical FK"
        enum role "system|user|assistant|tool"
        mediumtext content
        int prompt_tokens
        int output_tokens
        tinyint vector_synced
    }
    AI_TOOL_EXECUTIONS {
        bigint id PK
        bigint conversation_id FK
        bigint message_id
        char_64 idempotency_key UK
        varchar_80 tool_name
        enum status "queued|running|succeeded|failed"
        json args_json
        json result_json
        int duration_ms
        datetime_3 created_at
    }
    OUTBOX_EVENTS {
        bigint id PK
        varchar_48 aggregate_type
        bigint aggregate_id
        varchar_64 event_type
        char_64 idempotency_key UK
        json payload
        datetime_3 published_at "NULL until dispatched"
        datetime_3 created_at
    }
    KNOWLEDGE_CHUNKS {
        ulid id PK
        bigint tenant_id "Mandatory pre-filter"
        bigint media_file_id "Logical source ref"
        text content
        vector_1536 embedding "HNSW cosine ops"
    }
```

---

## 4. Production MySQL 8.4 LTS DDL Blueprints (AI Polyglot, Outbox & Sharded Media)

```sql
-- 1. AI Conversations (Dual-Key Hybrid + Tenant/User Composite Index)
CREATE TABLE ai_conversations (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    public_uuid     BINARY(16) NOT NULL,
    tenant_id       BIGINT UNSIGNED NOT NULL,
    user_id         BIGINT UNSIGNED NOT NULL,
    model_name      VARCHAR(64) NOT NULL,
    rolling_summary TEXT NULL,
    total_tokens    INT UNSIGNED NOT NULL DEFAULT 0,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_ai_conv_uuid (public_uuid),
    INDEX idx_ai_conv_tenant_user_updated (tenant_id, user_id, updated_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Monthly RANGE COLUMNS Partitioned AI Messages (No SQL FK per MySQL ERROR 1506; instant DROP PARTITION archival)
CREATE TABLE ai_messages (
    id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    conversation_id BIGINT UNSIGNED NOT NULL,
    role            ENUM('system', 'user', 'assistant', 'tool') NOT NULL,
    content         MEDIUMTEXT NOT NULL,
    prompt_tokens   INT UNSIGNED NOT NULL DEFAULT 0,
    output_tokens   INT UNSIGNED NOT NULL DEFAULT 0,
    vector_synced   TINYINT(1) NOT NULL DEFAULT 0,
    created_at      DATETIME NOT NULL,
    PRIMARY KEY (id, created_at),
    INDEX idx_ai_msg_conv_created (conversation_id, created_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
PARTITION BY RANGE COLUMNS(created_at) (
    PARTITION p2026_12 VALUES LESS THAN ('2027-01-01'),
    PARTITION p2027_01 VALUES LESS THAN ('2027-02-01'),
    -- Split p_future via REORGANIZE PARTITION *before* each month begins while p_future is empty
    PARTITION p_future VALUES LESS THAN (MAXVALUE)
);

-- 3. Idempotent AI Tool Executions
CREATE TABLE ai_tool_executions (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    conversation_id BIGINT UNSIGNED NOT NULL,
    message_id      BIGINT UNSIGNED NULL,
    idempotency_key CHAR(64) NOT NULL,
    tool_name       VARCHAR(80) NOT NULL,
    status          ENUM('queued', 'running', 'succeeded', 'failed') NOT NULL,
    args_json       JSON NOT NULL,
    result_json     JSON NULL,
    duration_ms     INT UNSIGNED NULL,
    created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE KEY uq_tool_idempotency (idempotency_key),
    INDEX idx_tool_conv_status (conversation_id, status),
    CONSTRAINT fk_tool_conversation FOREIGN KEY (conversation_id) REFERENCES ai_conversations (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Transactional Outbox (Tailed by Debezium MySQL Binlog CDC -> Kafka or Laravel Horizon)
CREATE TABLE outbox_events (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    aggregate_type  VARCHAR(48) NOT NULL,
    aggregate_id    BIGINT UNSIGNED NOT NULL,
    event_type      VARCHAR(64) NOT NULL,
    idempotency_key CHAR(64) NOT NULL,
    payload         JSON NOT NULL,
    published_at    DATETIME(3) NULL,
    created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE KEY uq_outbox_idempotency (idempotency_key),
    INDEX idx_outbox_prune (published_at, created_at),
    INDEX idx_outbox_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tenant-Scoped SHA-256 Hash-Sharded Media Table
CREATE TABLE media_files (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    tenant_id     BIGINT UNSIGNED NOT NULL,
    public_uuid   BINARY(16) NOT NULL,
    content_hash  BINARY(32) NOT NULL, -- hex2bin(hash_file('sha256', ...))
    storage_path  VARCHAR(128) NOT NULL, -- tenants/{tenantId}/a4/f9/{sha256}.pdf
    original_name VARCHAR(255) NOT NULL, -- Content-Disposition header only
    mime_type     VARCHAR(128) NOT NULL,
    size_bytes    BIGINT UNSIGNED NOT NULL,
    is_attached   TINYINT(1) NOT NULL DEFAULT 0,
    created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_media_uuid (public_uuid),
    UNIQUE KEY uq_media_tenant_hash (tenant_id, content_hash),
    INDEX idx_media_orphan_cleanup (is_attached, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

---

## 5. Secure Tenant-Scoped Hash-Sharded Media Action (Laravel 13)

Pairs **2-level directory sharding** (avoiding 200-char filenames, inode exhaustion, and path traversal) with **binary magic-byte verification (`finfo`)** and **tenant-scoped SHA-256 deduplication**:

```php
<?php

declare(strict_types=1);

namespace App\Actions\Media;

use App\Models\MediaFile;
use finfo;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use InvalidArgumentException;
use NoDiscard;
use RuntimeException;

final readonly class StoreHashedMediaAction
{
    private const array ALLOWED_MIMES = [
        'application/pdf' => 'pdf',
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];

    #[NoDiscard]
    public function execute(UploadedFile $file, int $tenantId): MediaFile
    {
        $realPath = $file->getRealPath();
        if ($realPath === false) {
            throw new RuntimeException('Unable to resolve uploaded file path.');
        }

        // 1. Verify true binary magic bytes via finfo (never trust client extension)
        $detectedMime = new finfo(FILEINFO_MIME_TYPE)->file($realPath);
        if (! is_string($detectedMime) || ! isset(self::ALLOWED_MIMES[$detectedMime])) {
            throw new InvalidArgumentException('Unsupported or spoofed file MIME type.');
        }

        $ext = self::ALLOWED_MIMES[$detectedMime];
        $sha256Hex = hash_file('sha256', $realPath);
        if ($sha256Hex === false) {
            throw new RuntimeException('Failed to compute SHA-256 content digest.');
        }

        $binaryHash = hex2bin($sha256Hex);
        if ($binaryHash === false) {
            throw new RuntimeException('Failed to encode binary SHA-256 digest.');
        }

        $sizeBytes = $file->getSize();
        if ($sizeBytes === false) {
            throw new RuntimeException('Unable to determine uploaded file size.');
        }

        // 2. Tenant-scoped deduplication (never deduplicate across tenants!)
        $existing = MediaFile::query()
            ->where('tenant_id', $tenantId)
            ->where('content_hash', $binaryHash)
            ->first();

        if ($existing instanceof MediaFile) {
            return $existing;
        }

        // 3. 2-level content-addressed sharded path keeps inodes & S3 prefixes balanced
        $storagePath = sprintf(
            'tenants/%d/%s/%s/%s.%s',
            $tenantId,
            substr($sha256Hex, 0, 2),
            substr($sha256Hex, 2, 2),
            $sha256Hex,
            $ext,
        );

        $storedPath = Storage::disk('private_s3')->putFileAs(
            dirname($storagePath),
            $file,
            basename($storagePath),
        );

        if ($storedPath === false) {
            throw new RuntimeException('Failed to persist hashed media object to private storage.');
        }

        $publicUuid = hex2bin(str_replace('-', '', Str::uuid7()->toString()));
        if ($publicUuid === false) {
            throw new RuntimeException('Failed to encode binary UUIDv7 identifier.');
        }

        $sanitizedName = preg_replace(
            '/[\x00-\x1F\x7F"\\\\]/',
            '',
            basename($file->getClientOriginalName()),
        ) ?? '';

        $media = new MediaFile();
        $media->tenant_id = $tenantId; // Assigned explicitly from tenant context, never mass-assigned
        $media->public_uuid = $publicUuid;
        $media->content_hash = $binaryHash;
        $media->storage_path = $storagePath;
        $media->original_name = Str::limit($sanitizedName !== '' ? $sanitizedName : 'download', 255, '');
        $media->mime_type = $detectedMime;
        $media->size_bytes = $sizeBytes;
        $media->is_attached = false;

        try {
            $media->save();

            return $media;
        } catch (UniqueConstraintViolationException) {
            // Concurrent identical upload within the same tenant won the unique key (same content-addressed object)
            return MediaFile::query()
                ->where('tenant_id', $tenantId)
                ->where('content_hash', $binaryHash)
                ->firstOrFail();
        }
    }
}
```

---

## 6. Eloquent Model Attributes, Relationships & Foreign Key Cascades

Declare all model metadata using **native PHP 8 attributes** (`#[Table]`, `#[Fillable]`, `#[Hidden]`, `#[UseEloquentBuilder]`, `#[ScopedBy]`) and annotate every relationship with **PHPStan Level 8 generics**:

```php
<?php

declare(strict_types=1);

namespace App\Models;

use App\Builders\InvoiceQueryBuilder;
use App\Enums\InvoiceStatus;
use App\Models\Scopes\TenantScope;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\ScopedBy;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\UseEloquentBuilder;
use Illuminate\Database\Eloquent\Casts\AsFluent;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Table('invoices')]
// Never place `tenant_id` in #[Fillable]; assign it explicitly from the authenticated tenant context.
#[Fillable([
    'customer_id',
    'invoice_number',
    'status',
    'subtotal_cents',
    'tax_cents',
    'total_cents',
    'metadata',
    'due_date',
])]
#[Hidden(['audit_trail', 'gateway_raw'])]
#[UseEloquentBuilder(InvoiceQueryBuilder::class)]
#[ScopedBy([TenantScope::class])]
class Invoice extends Model
{
    use HasFactory;
    use HasUlids;
    use SoftDeletes;

    /** @return array<string, string|class-string> */
    protected function casts(): array
    {
        return [
            'status' => InvoiceStatus::class,
            'subtotal_cents' => 'integer',
            'tax_cents' => 'integer',
            'total_cents' => 'integer',
            'metadata' => AsFluent::class,
            'due_date' => 'immutable_date',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
            'deleted_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<Customer, $this> */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'customer_id');
    }

    /** @return HasMany<InvoiceItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(InvoiceItem::class, 'invoice_id');
    }
}
```

### Foreign Key Cascade Matrix

| Cascade Rule | Migration Syntax | Appropriate Scenario |
| :--- | :--- | :--- |
| **`cascadeOnDelete()`** | `$table->foreignId('order_id')->constrained()->cascadeOnDelete();` | Tightly-bound child records meaningless without parent (`order_items`). |
| **`restrictOnDelete()`** | `$table->foreignId('product_id')->constrained()->restrictOnDelete();` | Master catalog or financial entities referenced in historical ledgers. |
| **`nullOnDelete()`** | `$table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();` | Optional user/owner links where deletion should detach rather than block. |

---

## 7. Zero-Downtime Online DDL, Indexing, Sargability & Vector Sidecars

### 7.1 Expand → Migrate → Contract + Error 1553 Safe FK Index Swap
1. **Expand**: Add columns with `ALGORITHM=INSTANT` (0 ms lock) and indexes with `ALGORITHM=INPLACE, LOCK=NONE`.
2. **Error 1553 Swap**: To upgrade a single-column FK index `(customer_id)` into a composite index `(customer_id, status, id)` without breaking the FK constraint:
   ```sql
   ALTER TABLE orders ADD INDEX idx_orders_customer_status_id (customer_id, status, id), ALGORITHM=INPLACE, LOCK=NONE;
   ALTER TABLE orders DROP INDEX orders_customer_id_index, ALGORITHM=INPLACE, LOCK=NONE;
   ```
3. **Migrate**: Dual-write in application code and backfill legacy rows in 5,000-row `chunkById()` batches.
4. **Contract**: Drop obsolete columns only after 7 days of verified production reads.

### 7.2 ESR Leftmost Prefix, Sargability & 1M+ Row Pagination
- **Leftmost Prefix**: Index `(tenant_id, status, created_at)` satisfies `(tenant_id)`, `(tenant_id, status)`, and `(tenant_id, status, created_at >= ...)`, but NEVER `(status)` or `(created_at)` alone.
- **Sargability**: NEVER wrap indexed columns in `DATE()`, `YEAR()`, `LOWER()`, or arithmetic (`whereDate()`, `whereYear()`). Use half-open ranges (`created_at >= '2026-12-04 00:00:00' AND created_at < '2026-12-05 00:00:00'`).
- **Covering Indexes**: Avoid `SELECT *`; specify explicit columns (`->get(['id', 'customer_id', 'total_amount_cents'])`) so MySQL answers directly from the index leaf pages.
- **Keyset Cursor vs Deferred Join**: Use `->orderByDesc('id')->cursorPaginate(20)` for infinite feeds ($O(\log N)$), and a **Deferred Join** (`INNER JOIN (SELECT id ... LIMIT 20 OFFSET 200000) USING (id)`) whenever random page numbers are required at 1M+ rows.

### 7.3 Tenant-Isolated Vector Sidecar (`pgvector` HNSW + Hybrid RAG Reranking)
Even when core ACID tables live in MySQL 8.4 LTS, pair a dedicated **PostgreSQL + `pgvector` HNSW** sidecar (or Pinecone Serverless) for semantic retrieval, always pre-filtering by `tenant_id` and reranking candidates with Laravel 13's `Reranking::of()`:

```sql
-- Dedicated PostgreSQL + pgvector sidecar schema
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE knowledge_chunks (
    id            CHAR(26) PRIMARY KEY,
    tenant_id     BIGINT NOT NULL,
    media_file_id BIGINT NULL,
    content       TEXT NOT NULL,
    embedding     vector(1536) NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_chunks_tenant ON knowledge_chunks (tenant_id);
CREATE INDEX idx_chunks_embedding_hnsw ON knowledge_chunks
    USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
```

---

## 8. Production Operations: `my.cnf`, ProxySQL, Multi-DB Redis, `MassPrunable` & Diagnostics

### 8.1 Dedicated MySQL 8.4 LTS Server Baseline (16 GB RAM Example)

```ini
[mysqld]
innodb_buffer_pool_size        = 12G      # 70%-80% of dedicated DB RAM (target > 99% hit ratio)
innodb_buffer_pool_instances   = 8
innodb_redo_log_capacity       = 2G
innodb_flush_log_at_trx_commit = 1        # Full ACID durability
innodb_flush_method            = O_DIRECT
binlog_format                  = ROW      # Mandatory for Debezium CDC / Outbox
max_connections                = 300      # Pooled in front via ProxySQL
slow_query_log                 = 1
long_query_time                = 0.2      # Log any query slower than 200ms
```

### 8.2 ProxySQL Read/Write Split + Laravel `sticky => true` + 3-Tier Redis Isolation

```php
// config/database.php — ProxySQL Hostgroup 10 (Primary :6033) & Hostgroup 20 (Replicas :6034)
'mysql' => [
    'driver' => 'mysql',
    'read' => ['host' => [env('DB_READ_HOST', '127.0.0.1')], 'port' => env('DB_READ_PORT', '6034')],
    'write' => ['host' => [env('DB_WRITE_HOST', '127.0.0.1')], 'port' => env('DB_WRITE_PORT', '6033')],
    'sticky' => true, // Prevents stale replica reads after a write in the same HTTP request
    'database' => env('DB_DATABASE', 'laravel'),
    'username' => env('DB_USERNAME', 'root'),
    'password' => env('DB_PASSWORD', ''),
],
```

- **ProxySQL Query Rules**: Route `^SELECT.*FOR UPDATE` and all transactional writes to **Hostgroup 10 (Primary)**; route heavy read-only reporting queries to **Hostgroup 20 (Read Replicas, `max_replication_lag = 2s`)**.
- **3-Tier Redis Isolation**: Separate **DB 0** (`allkeys-lru` cache + `Cache::flexible()` SWR), **DB 1** (`volatile-ttl` sessions), and **DB 2** (`noeviction` Horizon queues + AI Streams with `MAXLEN ~ 1000` + explicit TTL). Always run `Cache::forget()` inside `DB::afterCommit()`.

### 8.3 Lock-Free Garbage Pruning (`MassPrunable`) & Batched Outbox Cleanup

Choose the `prunable()` cutoff that matches your outbox transport:

- **Variant A — Horizon / Polling Relay** (workers stamp `published_at` after dispatching): prune only confirmed published rows so undispatched events are never dropped.
- **Variant B — Debezium MySQL Binlog CDC** (append-only rows; `published_at` remains `NULL`): prune by `created_at` strictly beyond your verified binlog retention and confirmed CDC consumer lag window (using `idx_outbox_created`).

```php
<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\MassPrunable;
use Illuminate\Database\Eloquent\Model;

#[Table('outbox_events')]
final class OutboxEvent extends Model
{
    use MassPrunable;

    // Covariant typed constant narrowing (valid in PHP 8.3+ / 8.5+ against untyped Model::UPDATED_AT)
    public const ?string UPDATED_AT = null;

    /**
     * Variant A: Horizon / Polling Outbox Relay (uses `idx_outbox_prune`).
     *
     * @return Builder<self>
     */
    public function prunable(): Builder
    {
        return static::query()
            ->whereNotNull('published_at')
            ->where('published_at', '<', now()->subDays(3));
    }
}
```

```php
// Variant B: Debezium MySQL Binlog CDC (rows are append-only; `published_at` stays NULL).
// Set cutoff strictly beyond your verified MySQL binlog retention + max CDC consumer lag window.
/** @return Builder<self> */
public function prunable(): Builder
{
    return static::query()
        ->where('created_at', '<', now()->subDays(7));
}
```

```php
// routes/console.php — Lock-free nightly pruning in 5,000-row batches
Schedule::command('model:prune --chunk=5000')->dailyAt('03:00');
```

### 8.4 Slow-Query Diagnostics, Dead-Index Pruning & Parallel Backups

```sql
-- 1. Verify actual execution time & rows scanned (MySQL 8.0.18+ / 8.4 LTS)
EXPLAIN ANALYZE
SELECT id, customer_id, total_amount_cents
FROM orders
WHERE tenant_id = 5 AND status = 'paid'
ORDER BY id DESC LIMIT 20;

-- 2. Top 5 total-time SQL digests (Performance Schema)
SELECT DIGEST_TEXT, COUNT_STAR,
       ROUND(SUM_TIMER_WAIT / 1e12, 2) AS total_sec,
       ROUND(AVG_TIMER_WAIT / 1e9, 2)  AS avg_ms
FROM performance_schema.events_statements_summary_by_digest
WHERE SCHEMA_NAME = DATABASE()
ORDER BY SUM_TIMER_WAIT DESC
LIMIT 5;

-- 3. Identify unused secondary indexes before dropping with ALGORITHM=INPLACE, LOCK=NONE
SELECT object_schema, object_name, index_name
FROM sys.schema_unused_indexes
WHERE object_schema = DATABASE();
```

```bash
# 4. Multi-threaded parallel backup (replaces single-threaded mysqldump)
mysqlsh root@127.0.0.1 -- util dump-instance /backups/mysql-prod --threads=8
```

---

## 9. Concurrency, ACID Boundaries & Row Locking

Protect balances, inventories, and state transitions with deadlocked-retried transactions (`attempts: 3`), canonical lock ordering, and `DB::afterCommit()` side effects:

```php
<?php

declare(strict_types=1);

use App\Enums\OrderStatus;
use App\Exceptions\InvalidStateException;
use App\Models\Order;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

DB::transaction(attempts: 3, callback: static function () use ($orderId, $tenantId): void {
    $order = Order::query()
        ->where('tenant_id', $tenantId)
        ->where('id', $orderId)
        ->lockForUpdate()
        ->firstOrFail();

    if ($order->status !== OrderStatus::Pending) {
        throw new InvalidStateException('Order is no longer pending.');
    }

    $order->update(['status' => OrderStatus::Paid]);

    DB::afterCommit(static fn (): bool => Cache::forget("tenant:{$order->tenant_id}:order:{$order->id}"));
});
```
