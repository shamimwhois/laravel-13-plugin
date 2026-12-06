# Official Laravel for Rust (`laravel-rust` 0.2+) & Modern Rust 2024 Edition Master Guide

> **Document**: `docs/architecture/laravel-for-rust-and-modern-rust.md`  
> **Target Stack**: Rust `2024 Edition` (`rust-version = "1.99"`) · `laravel-rust 0.2` · Tokio + Axum 0.8+ · `mimalloc` · `thiserror 2` · `tracing` · Inertia v3 + SSR  
> **Scope**: Official Laravel for Rust architecture, Rust 2024 & 1.85–1.99+ language idioms (`async ||`, `let` chains, RPIT lifetime rules, Axum 0.8), polyglot Laravel PHP ↔ Rust compute/crypto/vector sidecars, and `cargo-chef` distroless container builds.

---

## 1. When to Deploy Laravel for Rust Alongside Laravel 13 PHP

Use **Laravel for Rust** (`github.com/laravel/rust`, `laravel/rust-framework`) when predictable p99/p999 tail latency (zero GC pauses), minimal memory footprint per pod, CPU-intensive compute (cryptographic signing, media processing, vector indexing, real-time financial matching engines), or strict compile-time safety is mission-critical.

```mermaid
flowchart TD
    Client["Web / Mobile / API Clients"] --> Gateway["API Gateway / Envoy (TLS + Rate Limit)"]
    Gateway -- "SaaS Workflows, Billing, Admin, laravel/ai" --> PHP["Laravel 13 PHP (Octane / FrankenPHP)"]
    Gateway -- "Sub-ms Hot Paths, Compute, Realtime Streams" --> Rust["Laravel for Rust (Tokio + Axum 0.8 + MiMalloc)"]
    PHP -- "gRPC (Tonic) / Redis Streams / Outbox CDC" --> Rust
    Rust --> DB["PostgreSQL + pgvector / MySQL 8.4 LTS"]
    Rust --> Cache["Redis 7+ / NATS JetStream"]
```

---

## 2. Modern Rust 2024 Edition Idioms for Web Services

### 2.1 Flattening Authorization & Guard Clauses with `let` Chains
```rust
pub fn can_approve_payout(user: Option<&User>, payout: &Payout) -> bool {
    if let Some(actor) = user
        && actor.email_verified_at.is_some()
        && let Some(limit) = actor.approval_limit_cents
        && payout.amount_cents <= limit
    {
        return true;
    }

    false
}
```

### 2.2 Typed Domain Errors (`thiserror 2`) & Zero-Panic Handlers
```rust
use thiserror::Error;

#[derive(Debug, Error)]
pub enum BillingError {
    #[error("invoice {0} not found for tenant")]
    InvoiceNotFound(String),

    #[error("insufficient balance: required {required_cents} cents")]
    InsufficientBalance { required_cents: i64 },

    #[error("database error")]
    Database(#[from] laravel::db::Error),
}
```

### 2.3 Dev Compile Speed & Binary Hygiene (`Cargo.toml`)
Official `laravel/rust` sets `debug = "line-tables-only"` for the workspace and `debug = false` for third-party dependencies so panic backtraces stay accurate while dev compile times and binary sizes shrink dramatically, paired with Rust 1.90+'s default **LLD** linker on Linux.

---

## 3. Polyglot Integration Patterns (Laravel 13 PHP ↔ Laravel for Rust)

| Pattern | Transport | Best Fit |
| :--- | :--- | :--- |
| **Async Event Consumer** | MySQL/PostgreSQL `outbox_events` → Debezium CDC → Kafka/Redis Streams → Rust worker | Vector chunking, image/PDF pipelines, anomaly scoring, webhook fan-out with zero blocking in PHP. |
| **Low-Latency RPC Sidecar** | Internal mTLS HTTP/2 or Tonic gRPC (`traceparent` propagated) | Real-time ledger matching, cryptographic verification, rate-limit token buckets, custom search ranking. |
| **Standalone Full-Stack App** | Native `laravel-rust` + Inertia v3 (React/Vue/Svelte) + SSR | Ultra-dense multi-tenant SaaS apps running on 1/5th the container RAM with zero GC pauses. |

---

## 4. Production Multi-Stage `cargo-chef` Distroless Container Blueprint

```dockerfile
# syntax=docker/dockerfile:1.7
FROM node:24-bookworm-slim AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM lukemathwalker/cargo-chef:latest-rust-1 AS chef
WORKDIR /app

FROM chef AS planner
COPY . .
RUN cargo chef prepare --recipe-path recipe.json

FROM chef AS builder
COPY --from=planner /app/recipe.json recipe.json
RUN cargo chef cook --release --recipe-path recipe.json
COPY . .
# Match Cargo.toml's package / [[bin]] target name (default scaffold package is `laravel-rust-skeleton`)
RUN cargo build --release --bin laravel-rust-skeleton

FROM gcr.io/distroless/cc-debian12:nonroot
WORKDIR /app
COPY --from=builder /app/target/release/laravel-rust-skeleton /app/app
COPY --from=frontend /app/public /app/public
USER nonroot:nonroot
EXPOSE 8080
ENTRYPOINT ["/app/app", "serve"]
```
