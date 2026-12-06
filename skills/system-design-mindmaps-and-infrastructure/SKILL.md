---
name: system-design-mindmaps-and-infrastructure
description: "Master guide to Enterprise System Design, Architectural Mindmaps, Polyglot Cloud Infrastructure (Laravel 13 PHP + Laravel Go + Laravel Rust), Distributed Database Mesh (OLTP MySQL 8.4/ProxySQL + PostgreSQL pgvector + OLAP ClickHouse/DuckDB + Separate-Instance Redis 7+ + Debezium CDC / Kafka / NATS), Multi-Region High Availability (RPO/RTO), Kubernetes HPA/PDB/Zero-Downtime Deploys, and OpenTelemetry Observability."
license: MIT
metadata:
  author: shamimwhois
  version: "5.0.0"
  category: polyglot-devops
---

# Enterprise System Design, Architectural Mindmaps & Polyglot Cloud Infrastructure

This skill establishes architectural mindmapping, capacity modeling, distributed database mesh selection, and production cloud infrastructure standards across **Laravel 13 (PHP 8.5/8.6)**, **Laravel for Go (`go.laravel.com` / Go 1.27)**, and **Laravel for Rust (`laravel-rust` / Rust 2024)**.

> **Master Guide**: See [`docs/architecture/system-design-mindmaps-and-infrastructure.md`](../../docs/architecture/system-design-mindmaps-and-infrastructure.md) for full polyglot topology diagrams, capacity/SLO math, distributed database sharding vs partitioning matrices, Kubernetes manifests (HPA, PDB, graceful shutdown), OpenTelemetry `traceparent` propagation, and multi-region RPO/RTO disaster recovery runbooks.

---

## 1. Enterprise Platform Mindmap (Polyglot Laravel Ecosystem)

Always produce a visual architecture mindmap before breaking an epic into services, databases, or infrastructure tiers:

```mermaid
flowchart LR
    Core(["Enterprise Platform Architecture"])

    Core --> Compute["Compute Plane (Polyglot)"]
    Compute --> PHP["Laravel 13 PHP 8.5/8.6<br/>Octane/FrankenPHP · SaaS · AI SDK · Billing"]
    Compute --> Go["Laravel Go (Go 1.27)<br/>net/http · Webhooks · Durable Workflows · Streams"]
    Compute --> Rust["Laravel Rust (Rust 2024)<br/>Tokio/Axum 0.8 · MiMalloc · Crypto · Sub-ms Hot Paths"]

    Core --> DataPlane["Distributed Database Mesh"]
    DataPlane --> OLTP["OLTP ACID<br/>MySQL 8.4 LTS + ProxySQL / PostgreSQL"]
    DataPlane --> Vector["Semantic AI Recall<br/>pgvector HNSW / Pinecone (tenant_id filtered)"]
    DataPlane --> Cache["State & Streaming<br/>Redis 7+ (Separate Instances: Cache · Session · Queues/Streams)"]
    DataPlane --> OLAP["OLAP & Event Bus<br/>Debezium CDC -> Kafka/NATS -> ClickHouse/DuckDB"]

    Core --> Edge["Edge, Security & Delivery"]
    Edge --> WAF["CDN + WAF + Rate Limit + mTLS"]
    Edge --> AppSec["19-Point Guard · PreventRequestForgery · RFC 7807"]
    Edge --> Loops["GitHub Loop CI/CD · Canary · Auto-Rollback"]

    Core --> Ops["Observability & SRE"]
    Ops --> OTel["OpenTelemetry (W3C traceparent PHP <-> Go <-> Rust)"]
    Ops --> SLO["SLOs, Error Budgets & Multi-Region DR (RPO/RTO)"]
```

---

## 2. Polyglot Compute Selection Matrix (PHP vs Go vs Rust)

| Workload Characteristic | Recommended Runtime | Rationale |
| :--- | :--- | :--- |
| Core SaaS domain, Admin/Customer UI, Eloquent CRUD, Billing, `laravel/ai` & `laravel/mcp` | **Laravel 13 PHP 8.5/8.6** (Octane / FrankenPHP) | Fastest product velocity, richest first-party ecosystem, Pest 4 + PHPStan Max safety. |
| High-concurrency I/O fan-out, webhook ingestion, SSE/WebSocket gateways, durable workflows | **Laravel for Go** (`go.laravel.com v0.2` / Go 1.27) | Lightweight goroutines on stdlib `net/http`, container-aware `GOMAXPROCS`, tiny distroless binaries. |
| Sub-millisecond p999 hot paths, ledger matching, vector/media/crypto compute, ultra-dense pods | **Laravel for Rust** (`laravel-rust 0.2` / Rust 2024) | Zero GC pauses, `mimalloc`, compile-time memory safety, 1/5th RAM footprint. |

---

## 3. Distributed Database Mesh & Scaling Decision Ladder

Follow this strict scaling ladder — never jump to horizontal sharding before exhausting simpler, lower-risk tiers:

1. **Tier 1 (0–10M rows)**: Single primary **MySQL 8.4 LTS** (Dual-Key Hybrid `BIGINT` + `BINARY(16)` UUID) or **PostgreSQL** (`ULID`), ESR composite indexes, sargable half-open ranges, Keyset Cursor Pagination, `Redis` 3-DB isolation.
2. **Tier 2 (10M–200M rows)**: Add **ProxySQL / PgBouncer** connection pooling + Read Replicas (`'sticky' => true` in Laravel), monthly `RANGE COLUMNS(created_at)` partitioning for append-only tables (`ai_messages`, audit logs), `MassPrunable` nightly pruning.
3. **Tier 3 (Analytics & AI Isolation)**: Stream `outbox_events` via **Debezium Binlog/WAL CDC** into **Kafka / NATS JetStream** → **ClickHouse / DuckDB** for heavy BI/OLAP aggregations and **PostgreSQL `pgvector` HNSW** for semantic RAG retrieval (zero analytical queries on OLTP primary!).
4. **Tier 4 (1B+ rows / Multi-Region)**: Tenant-hash **Horizontal Sharding** (Vitess / Citus / cell-based architecture) with strict single-cell tenant affinity and async cross-region replication.

---

## 4. Non-Negotiable Infrastructure & SRE Invariants

- **Zero Single Points of Failure**: Multi-AZ app pods with `PodDisruptionBudget` (`minAvailable: 2`), `HorizontalPodAutoscaler` on CPU + request queue depth, and graceful `SIGTERM` drain (`terminationGracePeriodSeconds: 60`) so in-flight HTTP requests and Horizon/Go/Rust workers finish cleanly.
- **Unified Distributed Tracing**: Emit and forward W3C `traceparent` + `X-Request-Id` across Edge → Laravel PHP → Laravel Go → Laravel Rust → Queue workers → DB comments.
- **Explicit SLOs & Error Budgets**: Define p95/p99 latency, availability (`99.95%` = `21.6 min/month` budget), RPO, and RTO in every system design doc before provisioning cloud infrastructure.
- **Automated Rollback & Chaos Readiness**: Every rollout uses health checks (`/up`), readiness probes separate from liveness probes, canary traffic shifting, and automated backup restore drills (`mysqlsh util.dumpInstance()` / `pg_basebackup`).
