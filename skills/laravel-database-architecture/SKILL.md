---
name: laravel-database-architecture
description: "Master guide to enterprise database schema design, Mermaid ERD modeling, MySQL 8.4 LTS InnoDB clustered storage physics vs PostgreSQL, zero-downtime Online DDL (ALGORITHM=INSTANT/INPLACE, LOCK=NONE, Error 1553 FK swap, Expand->Migrate->Contract), Eloquent PHP 8 attributes, typed relationship generics, Primary/Foreign Key strategies (Dual BIGINT+BINARY(16) UUID, ULID, UUIDv7, Composite Partition PK), ESR composite & Virtual Generated JSON indexes, sargability, 1M+ row Keyset/Deferred Join pagination, SHA-256 hash-sharded media storage, RANGE COLUMNS partitioning, 4-tier Polyglot AI + Transactional Outbox architecture, ProxySQL pooling, separate-instance Redis isolation, MassPrunable cleanup, and EXPLAIN ANALYZE diagnostics in Laravel 13 & PHP 8.5+/8.6+."
license: MIT
metadata:
  author: shamimwhois
  version: "5.0.0"
  category: database-fintech
---

# Laravel 13 Database Architecture, ERD Modeling & High-Speed MySQL 8.4 / PostgreSQL Schema Design

This skill establishes production-grade architectural standards for **Entity-Relationship Diagram (ERD) modeling**, **MySQL 8.4 LTS InnoDB clustered storage optimization**, **PostgreSQL → MySQL zero-downtime migration**, **4-tier real-time AI polyglot persistence**, **Eloquent PHP 8 attributes**, and **1M+ row indexing & lifecycle management** in **Laravel 13** and **PHP 8.5+ / 8.6+**.

> **Master Guides**: See [`docs/architecture/database-schema-design-and-indexing.md`](../../docs/architecture/database-schema-design-and-indexing.md) for complete DDL blueprints, `my.cnf` 16 GB tuning, ProxySQL hostgroup rules, `StoreHashedMediaAction`, `MassPrunable` schedules, and `performance_schema` diagnostic queries, and [`docs/architecture/system-design-mindmaps-and-infrastructure.md`](../../docs/architecture/system-design-mindmaps-and-infrastructure.md) for the **Distributed Database Mesh** (OLTP + `pgvector` + ClickHouse/DuckDB OLAP + Debezium CDC + Sharding Ladder + Multi-Region RPO/RTO DR).

---

## 1. Database Architectural Decision Matrices

### 1.1 Primary Key (PK) Strategy Matrix (MySQL 8.4 InnoDB Physics vs PostgreSQL Heap)

In PostgreSQL, primary and secondary indexes point to unordered heap tuples. In **MySQL 8.4 InnoDB**, every table is an **Index-Organized Table (Clustered Index)** physically ordered by its Primary Key, and **every secondary index embeds the full Primary Key value** in its leaf nodes.

| Strategy | Schema Pattern | Storage & Secondary Index Footprint | B-Tree Locality | Best Architectural Fit |
| :--- | :--- | :--- | :--- | :--- |
| **Dual-Key Hybrid** *(Recommended for High-Write MySQL 8.4)* | Internal `BIGINT UNSIGNED AUTO_INCREMENT` PK + external `public_uuid BINARY(16)` (`UNIQUE`) or `public_ulid CHAR(26)` | **8 bytes** in every secondary index + 16-byte external lookup | **Optimal** (zero page splits, compact buffer pool) | High-write MySQL 8.4 InnoDB tables with 3+ secondary indexes (orders, conversations, media, ledgers). Zero ID enumeration in APIs/URLs. |
| **Direct ULID PK** *(Recommended for PostgreSQL / Standard SaaS)* | `$table->ulid('id')->primary()` (`CHAR(26)` Base32) | 26 bytes per secondary index leaf | Excellent (millisecond time-ordered) | PostgreSQL SaaS tables and moderate-index Laravel multi-tenant models using `HasUlids`. |
| **Direct UUIDv7 PK** | `$table->uuid('id')->primary()` (or `BINARY(16)` via `UUID_TO_BIN($v7, 0)`) | 16 bytes (binary) or 36 bytes (char) | Excellent (RFC 9562 time-ordered) | Cross-service event meshes (Kafka, Snowflake, external microservices). |
| **Composite Partition PK** | `PRIMARY KEY (id, created_at)` | Sequential `BIGINT` + `DATETIME` | Optimal within active time partition | **Mandatory** for MySQL `RANGE COLUMNS(created_at)` partitioned tables (`ai_messages`, audit logs). |
| **Random UUIDv4 `CHAR(36)` PK** *(Anti-Pattern in MySQL)* | `$table->char('id', 36)->primary()` | **36 bytes** copied into every secondary index | **Severe page splits & 2× disk bloat** | **BANNED** as InnoDB Primary Key. Use Dual-Key Hybrid or time-ordered UUIDv7/ULID. Note: MySQL `UUID_TO_BIN(UUID(), 1)` time-swaps **UUIDv1** only; UUIDv7 is already time-ordered (`swap_flag = 0`). |

### 1.2 Four-Tier Polyglot AI & Transactional Persistence Matrix

Never overload a single relational engine with live token streaming, ANN vector similarity, and high-fanout tool execution. Open-source MySQL 9's `VECTOR` type cannot even serve as a Primary, Unique, or B-Tree secondary index key. Partition workloads cleanly across 4 specialized tiers:

| Tier | Engine | Schema / Key Organization | Isolation, Retention & Why Not Single-DB |
| :--- | :--- | :--- | :--- |
| **1 · Working Memory & Live Streams** | **Redis 7+** (3 isolated DBs/instances) | **DB 0** (`allkeys-lru`): App/Semantic Cache · **DB 1** (`volatile-ttl`): Auth Sessions · **DB 2** (`noeviction`): Horizon Queues, Agent Checkpoints (`ai:ckpt:{thread}`), Streams (`XADD ai:stream:{run} MAXLEN ~ 1000`) | Prevents cache pressure from evicting sessions or dropping SSE tokens; supports `Last-Event-ID` resume (`XREADGROUP`/`XACK`). |
| **2 · ACID System of Record & Outbox** | **MySQL 8.4 LTS** (+ ProxySQL) or PostgreSQL | `ai_conversations`, monthly `RANGE COLUMNS` partitioned `ai_messages`, `ai_tool_executions` (`idempotency_key`), `outbox_events` | Write-behind persistence on completed turns + atomic `DB::transaction()` outbox commit (zero dual-write drift). |
| **3 · Long-Term Semantic Recall (RAG)** | **PostgreSQL + `pgvector`** (HNSW sidecar) or **Pinecone Serverless** | `knowledge_chunks` (`embedding vector(1536)` + BM25 + cross-encoder `Reranking::of()`) | Mandatory `tenant_id` & `user_id` pre-filter/namespace guard prevents cross-tenant memory leaks. |
| **4 · Durable Async Event & Tool Bus** | **Laravel Horizon**, **RabbitMQ** (priority tool queues), or **Apache Kafka + Debezium CDC** | Tailing `outbox_events` via MySQL `binlog_format = ROW` → `ai.memory.embed`, `ai.tool.execute`, `dlq` | Decouples slow third-party tool calls and embedding pipelines with replayable DLQ + `idempotency_key`. |

### 1.3 Multi-Tenancy Isolation Matrix

| Tenancy Model | Isolation Level | Infrastructure Cost | Scalability | Best Architectural Fit |
| :--- | :--- | :--- | :--- | :--- |
| **Single DB, Scoped Column (`tenant_id`)** | Application (`#[ScopedBy([TenantScope::class])]`) | Low (shared pool) | High (100k+ tenants) | Default B2B SaaS; always place `tenant_id` leftmost in composite & unique indexes. |
| **Single DB, Schema-per-Tenant** | Medium (PostgreSQL schemas) | Medium | Medium (1k–10k tenants) | Regulated mid-market requiring isolated search paths. |
| **Database-per-Tenant** | Maximum (physical separation) | High (connection pools) | High (enterprise tier) | Banking, healthcare (HIPAA), or government isolation. |

---

## 2. Entity-Relationship Diagram (ERD) Blueprints & Modeling Standards

Always design and verify a physical **Mermaid `erDiagram`** before writing migrations. Follow these 5 ERD invariants:
1. **3NF Baseline + Intentional Denormalization**: Normalize core transactional tables to 3NF; allow explicitly bounded read caches (`ai_conversations.rolling_summary`, `total_tokens`) updated atomically inside transactions.
2. **Tenant-Scoped Uniqueness**: Composite unique keys on multi-tenant tables MUST include `tenant_id` (e.g., `UNIQUE (tenant_id, email)`, `UNIQUE (tenant_id, content_hash)`).
3. **Soft-Delete Unique Constraint Hygiene**: Standard `UNIQUE (tenant_id, email, deleted_at)` fails in MySQL/PostgreSQL because `NULL != NULL`. Use PostgreSQL partial unique indexes (`WHERE deleted_at IS NULL`) or MySQL a Virtual Generated Column (`active_flag TINYINT GENERATED ALWAYS AS (IF(deleted_at IS NULL, 1, NULL)) VIRTUAL` + `UNIQUE (tenant_id, email, active_flag)`).
4. **MySQL Partitioned-Table FK Boundary (`ERROR 1506`)**: MySQL partitioned tables (`ai_messages`) **cannot declare SQL `FOREIGN KEY` constraints** and **must include the partitioning column in every `PRIMARY KEY` / `UNIQUE KEY`**. Model logical relationships in the ERD with explicit `(partitioned, logical FK)` notation and enforce integrity in application transactions + `outbox_events`.
5. **External vs Internal Keys**: Separate internal InnoDB clustered `id` (`BIGINT UNSIGNED`) from external `public_uuid` (`BINARY(16)`) / `public_ulid` (`CHAR(26)`) on high-write MySQL tables.

### 2.1 ERD #1: Multi-Tenant SaaS Commerce & SHA-256 Hash-Sharded Media

```mermaid
erDiagram
    TENANTS ||--o{ USERS : employs
    TENANTS ||--o{ CUSTOMERS : owns
    TENANTS ||--o{ PRODUCTS : catalogs
    TENANTS ||--o{ ORDERS : scopes
    TENANTS ||--o{ MEDIA_FILES : stores
    CUSTOMERS ||--o{ ORDERS : places
    ORDERS ||--|{ ORDER_ITEMS : contains
    PRODUCTS ||--o{ ORDER_ITEMS : referenced_by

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
        binary_32 content_hash "UK per tenant_id"
        varchar_128 storage_path "2-level sharded"
        varchar_255 original_name "Download header only"
        tinyint is_attached
        datetime created_at
    }
```

### 2.2 ERD #2: 4-Tier Real-Time AI Polyglot & Transactional Outbox

```mermaid
erDiagram
    TENANTS ||--o{ AI_CONVERSATIONS : isolates
    USERS ||--o{ AI_CONVERSATIONS : initiates
    AI_CONVERSATIONS ||--o{ AI_MESSAGES : "has (logical FK, partitioned)"
    AI_MESSAGES ||--o{ AI_TOOL_EXECUTIONS : "triggers (logical FK)"
    AI_CONVERSATIONS ||--o{ OUTBOX_EVENTS : emits
    TENANTS ||--o{ KNOWLEDGE_CHUNKS : "scopes (pgvector sidecar)"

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
        bigint media_file_id "Source reference"
        text content
        vector_1536 embedding "HNSW cosine index"
    }
```

---

## 3. Eloquent Model Attributes, Generics & Laravel 13 Strictness

Declare all Eloquent metadata using **native PHP 8 attributes** (never legacy `protected $table`, `$fillable`, `$hidden` arrays) and enforce typed relationship generics for PHPStan Level 8 / `max`.

```php
<?php

declare(strict_types=1);

namespace App\Models;

use App\Builders\OrderQueryBuilder;
use App\Enums\OrderStatus;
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

#[Table('orders')]
// Never place `tenant_id` in #[Fillable]; assign it explicitly from the authenticated tenant context.
#[Fillable([
    'customer_id',
    'order_number',
    'status',
    'total_amount_cents',
    'currency',
    'metadata',
    'placed_at',
])]
#[Hidden(['internal_notes', 'gateway_payload'])]
#[UseEloquentBuilder(OrderQueryBuilder::class)]
#[ScopedBy([TenantScope::class])]
class Order extends Model
{
    use HasFactory;
    use HasUlids;
    use SoftDeletes;

    /** @return array<string, string|class-string> */
    protected function casts(): array
    {
        return [
            'status' => OrderStatus::class,
            'total_amount_cents' => 'integer',
            'metadata' => AsFluent::class,
            'placed_at' => 'immutable_datetime',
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

    /** @return HasMany<OrderItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class, 'order_id');
    }
}
```

### Global Laravel 13 Strictness & Slow-Query Guard (`AppServiceProvider::boot()`)

```php
<?php

declare(strict_types=1);

namespace App\Providers;

use Illuminate\Database\Connection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\ServiceProvider;

final class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        // Strict in local/testing (catches N+1 lazy loading, silent attribute discarding, missing attributes)
        Model::shouldBeStrict(! $this->app->isProduction());

        // Production safety net in Laravel 13 preventing unexpected N+1 explosions on deep relation graphs
        if ($this->app->isProduction()) {
            Model::automaticallyEagerLoadRelationships();
        }

        // Emit structured telemetry once per request when cumulative SQL duration exceeds 500ms
        // (Pair with DB::listen(static fn (QueryExecuted $event) => ...) for per-statement thresholds)
        DB::whenQueryingForLongerThan(500, static function (Connection $connection, QueryExecuted $event): void {
            Log::warning('Cumulative slow SQL budget exceeded', [
                'connection' => $connection->getName(),
                'total_ms' => $connection->totalQueryDuration(),
                'trigger_time_ms' => $event->time,
                'trigger_sql' => $event->sql,
            ]);
        });
    }
}
```

---

## 4. Zero-Downtime Migrations: Online DDL, Error 1553 & Expand → Migrate → Contract

### 4.1 Four Mandatory PostgreSQL → MySQL 8.4 LTS Shifts
1. **Clustered PK Physics**: Replace random `CHAR(36)` UUIDv4 PKs with sequential `BIGINT UNSIGNED AUTO_INCREMENT` internal PK + `BINARY(16)` `public_uuid` (or time-ordered ULID/UUIDv7).
2. **JSONB GIN → Virtual Generated B-Tree Index**: MySQL lacks PostgreSQL JSONB GIN indexes; promote hot JSON predicates to `GENERATED ALWAYS AS (JSON_UNQUOTE(JSON_EXTRACT(...))) VIRTUAL` columns with B-Tree indexes.
3. **Concurrent Index Syntax**: Replace PostgreSQL `CREATE INDEX CONCURRENTLY` with MySQL Online DDL (`ALGORITHM=INSTANT` for metadata-only column additions; `ALGORITHM=INPLACE, LOCK=NONE` for secondary indexes).
4. **InnoDB Buffer Pool Sizing**: Allocate **70%–80%** of dedicated DB RAM to `innodb_buffer_pool_size` (target `> 99.0%` buffer pool hit ratio).

### 4.2 Expand → Migrate → Contract Protocol (Zero-Breakage Rollouts)
Never rename or drop live columns in a single deploy:
1. **Expand**: Add the new column (`ALGORITHM=INSTANT`) and index (`ALGORITHM=INPLACE, LOCK=NONE`) while keeping the old column untouched.
2. **Migrate**: Deploy dual-write application code and backfill historical rows in 5,000-row `chunkById()` batches.
3. **Cutover**: Verify parity via characterization tests and switch all reads to the new column.
4. **Contract**: After 7 days of stable traffic, remove legacy code branches and drop the old column.

### 4.3 Error 1553-Free Foreign Key Index Replacement (MySQL 8.4 Online DDL)

Dropping a legacy single-column FK index directly throws MySQL `ERROR 1553 (Cannot drop index needed in a foreign key constraint)`. Always **add the new composite index FIRST (keeping the FK column leftmost)** with `LOCK=NONE`, then drop the old single-column index:

```php
<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Metadata-only column addition (0 ms table lock; MySQL 8.4 supports up to 64 INSTANT row versions)
        DB::statement('ALTER TABLE orders ADD COLUMN trace_uuid BINARY(16) NULL, ALGORITHM=INSTANT');

        // 2. Add new composite index FIRST (FK column `customer_id` leftmost) — zero lock!
        DB::statement('ALTER TABLE orders ADD INDEX idx_orders_customer_status_id (customer_id, status, id), ALGORITHM=INPLACE, LOCK=NONE');

        // 3. InnoDB automatically binds the FK constraint to the new composite index; drop legacy single index safely
        DB::statement('ALTER TABLE orders DROP INDEX orders_customer_id_index, ALGORITHM=INPLACE, LOCK=NONE');

        // 4. Virtual Generated Column B-Tree index over JSON metadata (MySQL equivalent of JSONB filtering)
        DB::statement(
            "ALTER TABLE products
             ADD COLUMN brand_slug VARCHAR(80) GENERATED ALWAYS AS (JSON_UNQUOTE(JSON_EXTRACT(meta_json, '$.brand'))) VIRTUAL,
             ADD INDEX idx_products_tenant_brand (tenant_id, brand_slug),
             ALGORITHM=INPLACE, LOCK=NONE",
        );
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE products DROP INDEX idx_products_tenant_brand, DROP COLUMN brand_slug, ALGORITHM=INPLACE, LOCK=NONE');
        DB::statement('ALTER TABLE orders ADD INDEX orders_customer_id_index (customer_id), ALGORITHM=INPLACE, LOCK=NONE');
        DB::statement('ALTER TABLE orders DROP INDEX idx_orders_customer_status_id, ALGORITHM=INPLACE, LOCK=NONE');
        DB::statement('ALTER TABLE orders DROP COLUMN trace_uuid, ALGORITHM=INSTANT');
    }
};
```

---

## 5. High-Scale Indexing, Sargability, 1M+ Row Pagination & Hash-Sharded Media

### 5.1 ESR Leftmost Prefix & Strict Sargability Rule
- Order composite indexes strictly **Equality → Range → Sort**: `index(['tenant_id', 'status', 'created_at'])`.
- **Sargability Guard**: NEVER wrap an indexed column in SQL functions (`whereDate('created_at', ...)`, `whereYear(...)`, `DATE(created_at)`), which forces a full table scan (`type: ALL`). Always use half-open indexable bounds (`>= start` and `< nextStart`):

```php
// BAD — emits `WHERE DATE(created_at) = '2026-12-04'` (destroys B-Tree index!)
Order::query()->where('tenant_id', $tenantId)->whereDate('created_at', $day)->get();

// GOOD — full B-Tree range scan (`type: range`) safe for DATETIME(3)/DATETIME(6) microseconds
$start = $day->toImmutable()->startOfDay();

Order::query()
    ->select(['id', 'customer_id', 'status', 'total_amount_cents', 'created_at'])
    ->where('tenant_id', $tenantId)
    ->where('created_at', '>=', $start)
    ->where('created_at', '<', $start->addDay())
    ->get();
```

### 5.2 1M+ Row Pagination: Keyset Cursor vs Deferred Join
- **Feeds / APIs / Infinite Scroll**: Always use **Keyset Cursor Pagination** (`$query->orderByDesc('id')->cursorPaginate(20)` — $O(\log N)$ regardless of depth).
- **Random Page-Number Jumps (`OFFSET 200000`)**: Use a **Deferred Join** so MySQL skips rows in the lightweight covering index before fetching wide table rows:

```sql
SELECT o.id, o.customer_id, o.total_amount_cents, o.created_at
FROM orders AS o
INNER JOIN (
    SELECT id FROM orders
    WHERE tenant_id = 12 AND status = 'paid'
    ORDER BY id DESC LIMIT 20 OFFSET 200000
) AS page_keys USING (id);
```

### 5.3 Tenant-Scoped SHA-256 `BINARY(32)` + 2-Level Hash-Sharded Media Storage
Never store untrusted 200-character user filenames on disk/S3 or index raw filenames:
- Store `content_hash BINARY(32)` (`hex2bin(hash_file('sha256', ...))`), `storage_path VARCHAR(128)` (`tenants/{tenantId}/a4/f9/{sha256}.{ext}`), and `original_name VARCHAR(255)` (served ONLY in `Storage::download($file->storage_path, basename($file->original_name))`).
- Scope deduplication per tenant (`UNIQUE KEY uq_media_tenant_hash (tenant_id, content_hash)`) to prevent cross-tenant side-channel existence leaks and shared-object deletion hazards.
- Index `(is_attached, created_at)` for lock-free orphan file pruning via `MassPrunable`.

---

## 6. Partitioning, `MassPrunable` Cleanup, ProxySQL, Multi-DB Redis & Diagnostics

1. **MySQL `RANGE COLUMNS(created_at)` Partitioning**: For 10M+ row time-series tables (`ai_messages`, audit streams), partition monthly with `PRIMARY KEY (id, created_at)` and no SQL FKs so old months drop instantaneously (`ALTER TABLE ai_messages DROP PARTITION p2026_11`) with zero undo-log bloat.
2. **Lock-Free Garbage Pruning (`MassPrunable`)**: Implement `use MassPrunable;` + `prunable(): Builder` on audit/outbox/orphan-media models and schedule `Schedule::command('model:prune --chunk=5000')->dailyAt('03:00');` in `routes/console.php`.
3. **ProxySQL Pooling + Laravel `sticky => true`**: Route writes & `SELECT ... FOR UPDATE` to Primary Hostgroup (`6033`), heavy reports to Read Replicas (`6034`, `max_replication_lag = 2s`), and enable `'sticky' => true` in `config/database.php` to avoid read-after-write lag.
4. **3-Tier Redis Isolation + `DB::afterCommit()`**: Isolate `DB 0` (`allkeys-lru` cache), `DB 1` (`volatile-ttl` sessions), and `DB 2` (`noeviction` Horizon queues + AI Streams); ALWAYS invalidate cache inside `DB::afterCommit()`.
5. **Diagnostics & Parallel Backups**: Verify every hot query with `EXPLAIN ANALYZE`, audit top digests via `performance_schema.events_statements_summary_by_digest`, prune dead indexes via `sys.schema_unused_indexes`, and replace single-threaded `mysqldump` with `mysqlsh -- util dump-instance /backups/prod --threads=8`.

---

## 7. Pest 3 Architecture & Database Integrity Tests

```php
<?php

declare(strict_types=1);

namespace Tests\Arch;

use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\UseEloquentBuilder;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

arch('models extend eloquent')
    ->expect('App\Models')
    ->toExtend(Model::class);

arch('models declare Table attribute')
    ->expect('App\Models')
    ->toHaveAttribute(Table::class);

arch('models declare UseEloquentBuilder attribute')
    ->expect('App\Models')
    ->toHaveAttribute(UseEloquentBuilder::class);

arch('query builders reside in Builders and extend Eloquent Builder')
    ->expect('App\Builders')
    ->toHaveSuffix('QueryBuilder')
    ->toExtend(Builder::class);
```
