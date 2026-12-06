---
name: laravel-for-rust
description: "Master guide to Official Laravel for Rust (`laravel-rust` 0.2+, `github.com/laravel/rust` & `laravel/rust-framework`) and Modern Rust 2024 Edition (Rust 1.85–1.99+) architecture. Covers canonical project layout (`src/main.rs` with `mimalloc`, `src/app.rs` `Application::configure()`, `src/routes/`, `src/http/handlers/`, `src/http/middleware/`, `src/models/` with `#[model]` / `#[derive(Authenticatable)]` / `#[factory]` / `create!`, `database/migrations/`, `tests/` with `#[laravel::test]`), `Valid<T>` / `Query<T>` extractors, `#[policy]` authorization, Inertia v3 + SSR, durable workflows, Rust 2024 RPIT lifetime capture, `if let` temporary drop rules, native `async |...|` closures, `let` chains, Axum 0.8 + Tokio, LLD default linker, v0 symbol mangling, and polyglot Laravel PHP <-> Rust sidecar integration."
license: MIT
metadata:
  author: shamimwhois
  version: "5.0.0"
  category: polyglot-devops
---

# Official Laravel for Rust (`laravel-rust` 0.2+) & Modern Rust 2024 Edition (1.85–1.99+)

Official **Laravel for Rust** (`github.com/laravel/rust`, `github.com/laravel/rust-framework`) pairs Laravel's expressive full-stack developer experience with **Tokio**, **Axum 0.8+**, **Rust 2024 Edition** (`rust-version = "1.99"`), and **`mimalloc`** — delivering zero-GC predictable tail latency, compile-time memory safety, and native Inertia.js v3 support.

> **Master Guide**: See [`docs/architecture/laravel-for-rust-and-modern-rust.md`](../../docs/architecture/laravel-for-rust-and-modern-rust.md) for the complete Rust 2024 Edition & 1.85–1.99+ language matrix, `cargo chef` multi-stage Docker builds, `#[laravel::test]` subsystem fakes, and polyglot PHP ↔ Rust gRPC / Redis Streams / FFI integration patterns.

---

## 1. Canonical Laravel for Rust Project Layout (`edition = "2024"`)

```text
app/
├── Cargo.toml                  # edition = "2024" · rust-version = "1.99" · laravel-rust = "0.2" · mimalloc
├── build.rs                    # Compile-time migration / asset integration
├── src/
│   ├── main.rs                 # MiMalloc global allocator + app::configure().run()
│   ├── lib.rs                  # Library crate (`name = "app"`) exporting modules for tests
│   ├── app.rs                  # Application::configure() (migrations, schema, auth, routing, middleware)
│   ├── routes/                 # web.rs, api.rs, channels.rs
│   ├── http/
│   │   ├── handlers/           # Resource-oriented async handlers (index, show, create, store, edit, update, destroy)
│   │   └── middleware/         # HandleInertiaRequests & custom Tower/Axum middleware
│   ├── models/                 # #[model], #[derive(Authenticatable)], co-located #[factory] & #[policy]
│   ├── config/                 # Strongly typed configuration structs
│   ├── console/                # CLI commands & schedules
│   ├── events/ & listeners/    # Grouped domain events & listeners
│   └── testing.rs              # Shared test harness helpers
├── database/migrations/        # Forward-only SQL migrations
├── resources/js/pages/         # Inertia v3 + React / Vue / Svelte + TypeScript + Vite assets
└── tests/                      # Feature & component tests using #[laravel::test]
```

---

## 2. Verified Laravel for Rust Application Core (`laravel-rust 0.2`)

### 2.1 Entrypoint (`src/main.rs`) & Bootstrap (`src/app.rs`)
```rust
// src/main.rs — mimalloc handles high-churn multi-threaded web allocations cleanly
use std::process::ExitCode;

#[global_allocator]
static GLOBAL: mimalloc::MiMalloc = mimalloc::MiMalloc;

fn main() -> ExitCode {
    app::configure().run()
}
```

```rust
// src/app.rs — Declarative fluent application builder
use laravel::foundation::ApplicationBuilder;
use laravel::{Application, inertia, model};

use crate::http::middleware::{HandleInertiaRequests, example_middleware};
use crate::models::User;
use crate::routes;

laravel::db::migrations!(fn migrations = "database/migrations");

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_migrations(migrations())
        .with_schema(laravel::db::schema!("database/schema"))
        .with_auth(|auth, _| {
            auth.session::<model::Users<User>>();
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .channels(routes::channels::routes)
                .health("/up");
        })
        .with_middleware(|middleware, _| {
            middleware.web(|web| {
                web.append(inertia::middleware(HandleInertiaRequests))
                    .append(example_middleware);
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
```

### 2.2 Typed Models, Co-Located Factories (`src/models/user.rs`) & Inertia v3 Handlers
```rust
use laravel::auth::{Authenticatable, RememberToken};
use laravel::hash::PasswordHash;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

#[model]
#[derive(Authenticatable)]
pub struct User {
    pub id: u64,
    pub name: String,
    pub email: String,
    pub email_verified_at: Option<Timestamp>,
    #[serde(skip)]
    pub password: PasswordHash,
    #[serde(skip)]
    pub remember_token: Option<RememberToken>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[factory(User)]
pub struct UserFactory;

impl UserFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<User> {
        create!(User {
            name: fake.name(),
            email: fake.unique().email(),
            email_verified_at: laravel::now(),
            password: "password",
        })
    }

    pub fn unverified(self) -> Self {
        self.state(|user, _| user.email_verified_at(None::<Timestamp>))
    }
}
```

```rust
// src/http/handlers/welcome.rs & src/routes/web.rs
use laravel::inertia::{self, Page, props};

pub async fn show() -> Page {
    inertia::render("Welcome", props! { laravelVersion => laravel::VERSION })
}

// src/routes/web.rs (uses Rust 2024 native async closure `async ||`)
use laravel::prelude::*;
use crate::http::handlers::welcome;

pub fn routes(route: &mut Router) {
    route.get("/", welcome::show);
    route.fallback(async || laravel::abort(404));
}
```

---

## 3. Modern Rust 2024 Edition & Compiler 1.85–1.99+ Syntax Matrix

| Milestone | Verified Feature | Production Benefit |
| :--- | :--- | :--- |
| **Rust 2024 Edition** (1.85+) | **RPIT Lifetime Capture**, **`if let` Temporary Drop Scope**, **Native `async |args| { ... }` Closures** | Eliminates lifetime boilerplate on `impl Trait`, prevents hidden lock-guard extensions in `if let`, and powers `route.fallback(async || ...)` cleanly. |
| **Rust 1.88–1.89** | **`let` Chains** (`if let Some(u) = user && u.active && let Some(p) = u.perms`), inferred const generics, storable `format_args!` | Flattens deeply nested `if let` pyramids into clean, readable guards. |
| **Rust 1.90–1.94** | **LLD Default Linker** (`x86_64-unknown-linux-gnu`), `.array_windows()` vectorization, `unused_visibilities` lint | Cuts incremental & CI link times drastically and sharpens visibility hygiene. |
| **Rust 1.95–1.99+** | **v0 Symbol Mangling** (1.97+), `irrefutable_let_patterns` & `if let` guard refinements, `laravel-rust` 0.2 toolchain baseline | Cleaner stack traces/profiling symbols, faster `line-tables-only` dev builds, and full compatibility with Axum 0.8 + Tokio + `thiserror 2`. |

---

## 4. Verification, Testing & Idiomatic Rust Guardrails

1. **Zero Unsafe & Zero `.unwrap()` in Handlers**: Return typed `Result<T, AppError>` using `thiserror 2` and propagate cleanly with `?`; reserve `.expect()` strictly for startup invariants or tests.
2. **Co-Locate Domain Types**: Keep a model's `#[factory]` and `#[policy]` alongside the model in `src/models/<domain>.rs`; validate payloads through typed `Valid<T>` and `Query<T>` extractors.
3. **Standard Verification Commands**:
   ```bash
   cargo fmt --check
   cargo clippy --all-targets -- -D warnings
   cargo test
   laravel route:list
   ```
4. **Subsystem Fakes**: Write behavior-focused HTTP tests using `#[laravel::test]` with `app.get` / `app.post` and first-party fakes (`queue::fake`, `mail::fake`).
