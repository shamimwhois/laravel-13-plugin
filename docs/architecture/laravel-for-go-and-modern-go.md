# Official Laravel for Go (`go.laravel.com` v0.2+) & Modern Go 1.25–1.27 Master Guide

> **Document**: `docs/architecture/laravel-for-go-and-modern-go.md`  
> **Target Stack**: Go `1.27` · `go.laravel.com v0.2.0` (`github.com/laravel/go` & `github.com/laravel/go-framework`) · PostgreSQL / MySQL 8.4 · Redis · Inertia v3 + Vite · OpenTelemetry  
> **Scope**: Official Laravel for Go architecture, Go 1.25–1.27 language & runtime upgrades, durable workflows, concurrent testing (`tests.New(t)` + `testing/synctest`), polyglot Laravel PHP ↔ Go integration, and distroless container infrastructure.

---

## 1. Why Laravel for Go Fits Alongside Laravel 13 PHP

Announced by Taylor Otwell on December 2, 2026, **Laravel for Go** (`go.laravel.com`) provides a compiled, goroutine-native full-stack framework sharing Laravel's mental model — routing, middleware, typed models, migrations compiled straight into the binary, Inertia v3, queues, durable workflows, and automatic OpenTelemetry tracing — while compiling to a single static binary with sub-millisecond cold starts and native `net/http` concurrency.

```mermaid
flowchart LR
    Edge["Edge Proxy / WAF / TLS"] --> Choice{"Workload Profile"}
    Choice -- "Rich SaaS Domain, AI SDK, Rapid CRUD" --> PHP["Laravel 13 PHP 8.5/8.6 (Octane / FrankenPHP)"]
    Choice -- "High-Fanout I/O, Webhooks, Streaming, Durable Workflows" --> Go["Laravel for Go (go.laravel.com v0.2 · Go 1.27 net/http)"]
    Go --> PG["PostgreSQL / MySQL 8.4 LTS (Shared Schema or Bounded DB)"]
    Go --> Redis["Redis 7+ (Queues, Cache, Streams, Reverb)"]
    Go --> OTel["OpenTelemetry Collector (Traces & Metrics)"]
    PHP <--> Redis
```

---

## 2. Core Laravel for Go Patterns (`go.laravel.com v0.2.0`)

### 2.1 Routing (`routes/web.go` & `routes/api.go`)
```go
package routes

import (
	"net/http"

	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/welcome"
)

func Web(route *routing.Router, cfg *config.Config) {
	route.Get("/", welcome.Show)

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}
```

### 2.2 Modern Go 1.26–1.27 Idioms in Services & Handlers
- **Pointer-to-Expression `new(expr)` (Go 1.26+)**: Initialize optional nullable DTO/JSON fields inline (`ExpiresAt: new(time.Now().Add(24 * time.Hour))`) without throwaway pointer helpers.
- **Typed Error Matching `errors.AsType[T](err)` (Go 1.26+)**: Replace verbose `var target *MyErr; if errors.As(err, &target)` with single-line generic matching:
  ```go
  if rateErr, ok := errors.AsType[*RateLimitError](err); ok {
      return web.Abort(http.StatusTooManyRequests).WithHeader("Retry-After", rateErr.RetryAfter)
  }
  ```
- **Generic Methods (Go 1.27+)**: Attach type-parameterized helper methods directly to concrete service structs (remembering interface methods cannot declare type parameters).
- **`encoding/json/v2` & stdlib `uuid` (Go 1.27+)**: Use standard-library streaming JSON v2 and `[16]byte` UUIDs for high-throughput webhook and API payloads, matching MySQL 8.4 `BINARY(16)` `public_uuid` columns with zero conversion overhead!
- **Container-Aware `GOMAXPROCS` (Go 1.25+)**: Automatically tunes scheduler threads to Kubernetes cgroup CPU limits, eliminating tail-latency spikes from CFS throttling.

---

## 3. Concurrency, Durable Workflows, Testing & Observability

- **Durable Workflows (`go.laravel.com/workflow`)**: Express multi-step long-running business processes (payment settlement, onboarding drips, AI tool pipelines) that can sleep, retry with backoff, and resume safely across deploys and pod restarts.
- **Automatic OpenTelemetry (`go.laravel.com/tracing`)**: Propagates W3C `traceparent` across HTTP handlers, SQL queries, and background jobs seamlessly — enabling unified distributed traces across Laravel PHP ↔ Laravel Go ↔ Laravel Rust services.
- **Deterministic Concurrency Testing**: Combine `tests.New(t)` + subsystem fakes (`queuetest`, `mailtest`, `workflowtest`, `httpclienttest`) with Go 1.25+'s `testing/synctest` virtual clock so timeout and retry tests run in milliseconds with `go test -race ./...`.

---

## 4. Production Multi-Stage Distroless Container Blueprint

```dockerfile
# syntax=docker/dockerfile:1.7
FROM node:24-bookworm-slim AS frontend
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM golang:1.27-bookworm AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/app .

FROM gcr.io/distroless/static-debian12:nonroot
WORKDIR /app
COPY --from=builder /out/app /app/app
# Copy compiled Vite assets (`public/build`) so Inertia & default views resolve manifests cleanly
COPY --from=frontend /src/public /app/public
USER nonroot:nonroot
EXPOSE 8080
ENTRYPOINT ["/app/app", "serve"]
```
