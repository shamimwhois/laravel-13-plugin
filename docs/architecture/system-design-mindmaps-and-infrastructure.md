# Enterprise System Design, Architectural Mindmaps, Polyglot Infrastructure & Distributed Database Mesh

> **Document**: `docs/architecture/system-design-mindmaps-and-infrastructure.md`  
> **Scope**: Polyglot Architecture Mindmaps (Laravel 13 PHP + Laravel Go + Laravel Rust), Distributed Database Mesh (OLTP + Vector + Cache + OLAP + CDC), Multi-Service Sequence Flows, Capacity & SLO Engineering, Kubernetes Production Manifests, OpenTelemetry Tracing, and Multi-Region Disaster Recovery (RPO/RTO).

---

## 1. End-to-End Polyglot Request, Event & Data Flow Blueprint

```mermaid
sequenceDiagram
    autonumber
    participant Client as Web / Mobile / API Client
    participant Edge as CDN + WAF + API Gateway
    participant PHP as Laravel 13 PHP (Octane/FrankenPHP)
    participant DB as MySQL 8.4 LTS / PostgreSQL (Primary)
    participant CDC as Debezium CDC -> Kafka / NATS
    participant Go as Laravel Go (Workflows & Webhooks)
    participant Rust as Laravel Rust (Compute / Vector / Ledger)
    participant OLAP as ClickHouse / pgvector Sidecar

    Client->>Edge: HTTPS Request (Idempotency-Key, traceparent)
    Edge->>PHP: mTLS Forward (X-Request-Id, Rate Limit Verified)
    PHP->>DB: DB::transaction() -> Domain Write + outbox_events
    DB-->>PHP: Commit Confirmed
    PHP-->>Client: 201 Created (RFC 7807 on error, trace_id)
    DB->>CDC: Binlog ROW / WAL Logical Stream
    CDC->>Go: Trigger Durable Workflow / External Webhook Fan-out
    CDC->>Rust: Trigger High-Speed Embedding / Media / Ledger Indexing
    Rust->>OLAP: Upsert Tenant-Filtered Embeddings & OLAP Metrics
```

---

## 2. Distributed Database Mesh & Engine Responsibility Matrix

| Layer | Engine | Workload & Access Pattern | Isolation, Consistency & Backup Standard |
| :--- | :--- | :--- | :--- |
| **Core ACID OLTP** | **MySQL 8.4 LTS** (+ ProxySQL) or **PostgreSQL** (+ PgBouncer) | Transactional SaaS records, double-entry ledgers, `outbox_events`, auth | Read/Write split (`sticky => true`), `binlog_format = ROW` / logical WAL, parallel `mysqlsh` / `pg_basebackup` + PITR. |
| **Hot Memory & Streams** | **Redis 7+ / Valkey** (dedicated instances/clusters per policy) | Cache instance (`allkeys-lru` SWR) · Session instance (`volatile-ttl`) · Queue/Lock/Stream instance (`noeviction` Horizon & AI Streams) | Separate instances/clusters are mandatory because `maxmemory-policy` is instance-wide (logical DBs on one server do NOT isolate eviction); use DB 0 on Redis Cluster and invalidate cache inside `DB::afterCommit()`. |
| **Semantic Vector RAG** | **PostgreSQL `pgvector` HNSW** or **Pinecone Serverless** | Dense embeddings (`vector(1536)`), cosine/inner-product ANN + `Reranking::of()` | Mandatory `tenant_id` pre-filter on every vector query; async sync from `outbox_events`. |
| **Analytical OLAP** | **ClickHouse** or **DuckDB** (Parquet on S3) | Executive BI dashboards, funnel rollups, multi-year billing telemetry | Populated asynchronously via Debezium CDC / Kafka — zero `GROUP BY` scans on OLTP primary! |
| **Object & Media Tier** | **S3 / Cloudflare R2** (private bucket) | Tenant-scoped SHA-256 2-level sharded objects (`tenants/{tid}/a4/f9/{sha256}.{ext}`) | Private signed URLs or streamed downloads; lifecycle policies for unattached orphans. |

---

## 3. Capacity Estimation & Back-of-the-Envelope Engineering Checklist

Before finalizing any system design, document these 6 explicit numbers:
1. **Traffic Profile**: Peak QPS (reads vs writes), burst multiplier ($3\times$–$10\times$), and payload size.
2. **Storage Growth**: Row bytes $\times$ daily writes $\times$ retention days $\times$ index amplification factor ($2.2\times$–$3\times$ for InnoDB secondary indexes).
3. **Buffer Pool & Memory Budget**: Working set size fits within `70%–80%` of dedicated DB RAM (`innodb_buffer_pool_size`, targeting `> 99%` hit ratio).
4. **Concurrency & Pool Limits**: App workers $\times$ connections per worker $\le$ ProxySQL/PgBouncer max pool (keep DB `max_connections` conservative, e.g. `300`).
5. **Latency Budget (SLO)**: Edge (`5 ms`) + App (`25 ms`) + Cache/DB (`15 ms`) + Serialization (`5 ms`) $\le 50\text{ ms}$ p95.
6. **Disaster Recovery Targets**: Explicit **RPO** (Recovery Point Objective, e.g. `< 1 min` via continuous binlog/WAL shipping) and **RTO** (Recovery Time Objective, e.g. `< 15 min` via automated standby promotion + quarterly restore drills).

---

## 4. Kubernetes Production Baseline (Graceful Shutdown, HPA & PDB)

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: platform-api-pdb
spec:
  minAvailable: 2
  selector:
    matchLabels:
      app: platform-api
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: platform-api-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: platform-api
  minReplicas: 3
  maxReplicas: 30
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 65
```

- **Liveness vs Readiness Probes**: Point readiness to `/up` (verifying DB/Redis connectivity only where appropriate with short timeouts) and liveness to a lightweight process-only check so transient downstream slowness never causes a cascading restart storm.
- **Graceful Shutdown (`SIGTERM`)**: Set `terminationGracePeriodSeconds: 60` + a `5s` `preStop` sleep so load balancers drain traffic before FrankenPHP / Laravel Go / Laravel Rust closes listening sockets.
- **Unified OpenTelemetry Observability**: Export traces, metrics, and structured JSON logs (with `trace_id`, `span_id`, `tenant_id`, and scrubbed PCI/auth fields) via OTLP to an OpenTelemetry Collector across every PHP, Go, and Rust service.
