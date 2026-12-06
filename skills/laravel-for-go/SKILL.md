---
name: laravel-for-go
description: "Master guide to Official Laravel for Go (`go.laravel.com` v0.2+, released Dec 2026) and Modern Go 1.25 / 1.26 / 1.27 architecture. Covers canonical project layout (`bootstrap/app.go`, `routes/`, `handlers/`, `models/`, `services/services.go`, `jobs/`, `commands/`, `database/`, `tests/feature/`), idiomatic `net/http` + goroutines, explicit `services.From(ctx)` wiring, typed `[]models.T` queries, `r.Validate` / `validation.For`, `auth.Session[models.User]`, durable workflows, Inertia v3 + Vite, OpenTelemetry tracing, `tests.New(t)` fakes, Go 1.27 generic methods / `encoding/json/v2` / `crypto/mldsa` / stdlib `uuid`, Go 1.26 `new(expr)` / self-referential generics / `errors.AsType`, Go 1.25 container-aware `GOMAXPROCS` / `testing/synctest`, and polyglot Laravel PHP <-> Go sidecar integration."
license: MIT
metadata:
  author: shamimwhois
  version: "5.0.0"
  category: polyglot-devops
---

# Official Laravel for Go (`go.laravel.com` v0.2+) & Modern Go 1.25–1.27 Architecture

Official **Laravel for Go** (`github.com/laravel/go`, `github.com/laravel/go-framework`, announced Dec 2, 2026) brings Laravel's full-stack architecture to idiomatic **Go 1.27** on top of Go's standard `net/http` and native goroutines — with zero dynamic reflection container magic and compile-time type safety.

> **Master Guide**: See [`docs/architecture/laravel-for-go-and-modern-go.md`](../../docs/architecture/laravel-for-go-and-modern-go.md) for complete Go 1.25–1.27 syntax matrices, durable workflow patterns, OpenTelemetry wiring, polyglot PHP ↔ Go integration over shared DB / Redis Streams / gRPC, and multi-stage distroless Docker blueprints.

---

## 1. Canonical Laravel for Go Project Layout (`go 1.27`)

```text
app/
├── go.mod                  # go 1.27 · require go.laravel.com v0.2.0
├── main.go                 # Thin entrypoint booting bootstrap.Options()
├── bootstrap/app.go        # Routes, middleware, drivers, migrations, commands, jobs, services
├── routes/
│   ├── web.go              # Web & Inertia v3 routes
│   ├── api.go              # Stateless JSON API routes
│   └── channels.go         # Broadcast / Reverb channels
├── handlers/<resource>/    # Lean resource handlers (Index, Show, Create, Store, Edit, Update, Destroy)
├── models/                 # Explicit Go structs + CurrentUser(ctx) + co-located policies
├── services/services.go    # Explicit startup wiring via services.New + services.From(ctx)
├── commands/               # Console commands & Schedule
├── jobs/                   # Queued jobs & durable workflows
├── events/ & listeners/    # Grouped domain events & listeners
├── database/               # Compiled-in forward-only migrations, schema dumps, seeders & factories
├── resources/js/pages/     # Inertia v3 + React / Vue / TypeScript + Vite assets
└── tests/feature/          # Isolated feature & subsystem-fake tests using tests.New(t)
```

---

## 2. Verified Laravel for Go Application Core (`go.laravel.com v0.2.0`)

### 2.1 Application Bootstrap (`bootstrap/app.go`)
```go
package bootstrap

import (
	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/db/postgres"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/commands"
	"app/database/migrations"
	"app/database/schema"
	"app/database/seeders"
	"app/jobs"
	"app/listeners"
	"app/models"
	"app/resources"
	"app/routes"
	"app/services"
)

func Options() laravel.Options {
	return laravel.Options{
		Routes: laravel.Routes{
			Web:      routes.Web,
			API:      routes.API,
			Channels: routes.Channels,
			Health:   "/up",
		},
		Middleware: func(m *laravel.Middleware, cfg *config.Config) {
			m.Web.Append(auth.Session[models.User]{})
			m.Web.Append(inertia.Middleware{
				Share:     share,
				ErrorPage: "Error",
			})
		},
		Views:      resources.Views,
		Drivers:    []db.Driver{postgres.Driver},
		Migrations: migrations.All,
		Schema:     schema.Dumps,
		Seeders:    seeders.All,
		Commands:   commands.All,
		Schedule:   commands.Schedule,
		Listeners:  listeners.All,
		Jobs:       jobs.All,
		Services:   laravel.BuildServices(services.New),
	}
}

func share(r *web.Request) (inertia.Props, error) {
	return inertia.Props{
		"name":   config.From(r).App.Name,
		"status": r.Session().Get("status"),
	}, nil
}
```

### 2.2 Explicit Services (`services/services.go`), Models & Resource Handlers
```go
// services/services.go — Explicit compile-time dependency wiring via context.Context
package services

import (
	"context"

	laravel "go.laravel.com"
	"go.laravel.com/config"
)

type Services struct{}

func New(env *config.Env, app *laravel.App) Services {
	return Services{}
}

func From(ctx context.Context) *Services {
	return laravel.ServicesOf[*Services](ctx)
}
```

```go
// models/user.go — Explicit typed model struct (zero hidden lazy-load N+1)
package models

import (
	"context"
	"time"

	"go.laravel.com/auth"
)

type User struct {
	ID              int64      `json:"id"`
	Name            string     `json:"name"`
	Email           string     `json:"email"`
	EmailVerifiedAt *time.Time `json:"email_verified_at"`
	Password        string     `json:"-"`
	RememberToken   *string    `json:"-"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

func CurrentUser(ctx context.Context) *User {
	return auth.User[User](ctx)
}
```

```go
// handlers/welcome/show.go — Lean Inertia v3 handler on standard net/http goroutines
package welcome

import (
	laravel "go.laravel.com"
	"go.laravel.com/inertia"
	"go.laravel.com/web"
)

func Show(r *web.Request) *web.Response {
	return inertia.Render("Welcome", inertia.Props{"laravelVersion": laravel.Version})
}
```

---

## 3. Modern Go 1.25, Go 1.26 & Go 1.27 Syntax & Stdlib Matrix

| Go Version | Verified Feature | Architectural Usage |
| :--- | :--- | :--- |
| **Go 1.27** (Aug 2026) | **Generic Methods** (`func (*Store) Get[T any](id string) (T, error)`), **Promoted Struct Literal Fields**, Generalized Type Inference | Cleaner typed service helpers without package-level generic wrapper functions (interfaces still cannot declare generic methods). |
| **Go 1.27** | **`encoding/json/v2`** + `encoding/json/jsontext`, **`crypto/mldsa`** (Post-Quantum Signatures), stdlib **`uuid`** (`[16]byte`), **Goroutine Leak Profiling** | Zero-allocation JSON streaming, post-quantum webhook signing, dependency-free binary UUIDs, and CI goroutine leak detection. |
| **Go 1.26** (Feb 2026) | **Expressions in `new(expr)`** (`Age: new(yearsSince(born))`), **Self-Referential Generics** (`type Adder[A Adder[A]] interface`), **`errors.AsType[T](err)`**, revamped `go fix` | Eliminates pointer-helper boilerplate for optional DTO/JSON/Protobuf fields and cleans up typed error inspection. |
| **Go 1.25** (Aug 2025) | **Container-Aware `GOMAXPROCS`** (Linux cgroup CPU limits), **`testing/synctest`** (virtualized concurrent time), **Green Tea GC** (`greenteagc`), `go build -asan` leak detection | Prevents Kubernetes CPU throttling automatically; makes concurrent queue/timeout tests 100% deterministic with zero real sleeps. |

---

## 4. Verification, Testing & Idiomatic Go Guardrails

1. **Always Consult Installed Framework Docs**: Never guess `go.laravel.com` APIs from Laravel PHP, Gin, or Fiber; check the installed module's bundled docs and sibling handlers first.
2. **Shallow, Idiomatic Structure**: Avoid speculative repository interfaces or Java-style indirection layers; group closely related events/listeners and co-locate policies with models.
3. **Standard Verification Commands**:
   ```bash
   gofmt -w .
   go vet ./...
   go test -race ./...
   laravel route:list
   ```
4. **Subsystem Fakes**: Use `tests.New(t)` with first-party fakes (`queuetest.New`, `mailtest.New`, `eventtest`, `httpclienttest`, `workflowtest`, `broadcasttest`, `processtest`) plus `testing/synctest` for concurrent timers and durable workflows.
