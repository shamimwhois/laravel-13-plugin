# Changelog

All notable changes to **[Laravel 13 & Polyglot PHP · Go · Rust · TS — Universal Multi-IDE Package](https://github.com/shamimwhois/laravel-13-plugin)** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [5.1.0] - 2026-12-23

### Added
- **Zero-Trust Multi-Method Authentication Skill, Master Guide & Rule #31 (`laravel-social-otp-magic-auth`)**:
  - Added Skill #37 (`skills/laravel-social-otp-magic-auth/SKILL.md`), Master Architectural Guide #34 (`docs/architecture/social-oauth-otp-and-magic-link-auth.md`), and Always-On Rule #31 in `rules/AGENTS.md` (**37 Skills · 34+3 Master Guides · 31 Always-On Rules**).
  - Covers **Google OIDC & GitHub OAuth 2.0** (dynamic AES-256-GCM encrypted Admin credentials + `.env` fallback, PKCE S256, optional Google Workspace `hd` domain restriction, and multi-provider `user_social_accounts` linking/unlinking).
  - Enforces **Pre-Account-Takeover (Pre-ATO) Defense**: strictly requires provider-verified email before matching local users and automatically rotates any unverified squatted local password to 48-byte CSPRNG entropy before linking.
  - Covers **Unbiased CSPRNG 6-Digit Gmail/Email OTP** (stored strictly as peppered `HMAC-SHA256`, constant-time verification, per-IP/email rate limits, 5-attempt lockout, and atomic single-use conditional `UPDATE`).
  - Covers **Scanner-Safe Two-Step Magic Links** (Split 16B Selector + 32B 256-bit Verifier, read-only `GET /auth/magic/verify` with `Referrer-Policy: no-referrer` immune to SafeLinks/Gmail pre-fetchers, and CSRF-protected atomic `POST /auth/magic/consume`).
  - Covers **Inertia.js v3 + React 19 Auth UX** sharing `auth_methods` globally across standalone `/login`, `/register`, `/auth/magic/verify`, Workspace Settings Connected Accounts, Admin OAuth Console (`/admin?tab=auth`), and inline navbar `AuthModal` dialogs.
  - Synced all 8 cross-IDE manifests (`plugin.json`, `package.json`, `skills-catalog.json`, `.claude-plugin/*`, `.cursor-plugin/*`, `.codex-plugin/*`, `gemini-extension.json`) and all 37 `skills/*/SKILL.md` frontmatter versions to `5.1.0`.

---

## [5.0.0] - 2026-12-06

### Added
- **Universal Cross-IDE Multi-Agent Package (`npx skills add` + Bundled One-Click & Selective Skill Installer CLI)**:
  - Made the entire repository natively installable via **`npx skills add https://github.com/shamimwhois/laravel-13-plugin`** across **79+ AI editors and agents** (Cursor, OpenCode, Claude Code, OpenAI Codex, Antigravity, GitHub Copilot, Gemini CLI, Windsurf, Cline, Roo Code, Kiro CLI, Trae, Amp, Goose, Zed, and more) with interactive skill/editor picking, one-click `--all`, wildcard globs (`--skill 'laravel-*-guard'`), and `--list`.
  - Added zero-dependency Node 22+ interactive & one-click CLI installer (`bin/cli.mjs` + `package.json` `bin`) supporting:
    - Interactive TTY wizard: choose **One-Click Full Suite (All 36 skills + rules + 5 agents)**, **6 Curated Preset Bundles** (`core`, `frontend-ts`, `security-testing`, `ai-mcp`, `database-fintech`, `polyglot-devops`), or **Individual Skill Selection** by number, range (`1-5,14`), or slug, plus auto-detected AI editor/agent targets and project/global scope.
    - Non-interactive CI/automation flags (`--all`, `--bundle`, `--skill`, `--agent`, `--global`, `--project`, `--target`, `--with-rules`, `--with-agents`, `--with-hooks`, `--dry-run`, `--yes`, `--list`, `--uninstall`, `--json`) with path-traversal containment guards and non-destructive marker-delimited rule syncing (`<!-- BEGIN LARAVEL-13-PLUGIN --> ... <!-- END LARAVEL-13-PLUGIN -->`).
  - Added single-source-of-truth catalog `skills-catalog.json` mapping all 36 skills, 6 preset bundles, and 16 built-in IDE/agent path conventions.
  - Added first-class native manifests across every major AI IDE ecosystem without duplicating skill files:
    - **Claude Code**: `.claude-plugin/plugin.json` & `.claude-plugin/marketplace.json` (`/plugin marketplace add shamimwhois/laravel-13-plugin`).
    - **Cursor**: `.cursor-plugin/plugin.json` & `.cursor/rules/laravel-13-polyglot.mdc`.
    - **OpenCode (V1 & V2)**: `index.js` & `.opencode/plugins/laravel-13-plugin.js` (dual-compatible V1 `config` hook + V2 `setup(ctx)` `ctx.skill.transform()`, supporting optional `LARAVEL_SKILLS_ONLY` and `LARAVEL_SKILLS_BUNDLES` filtering).
    - **OpenAI Codex CLI**: `.codex-plugin/plugin.json` & root `AGENTS.md`.
    - **Google Gemini CLI**: `gemini-extension.json` & `GEMINI.md`.
    - **GitHub Copilot**: `.github/copilot-instructions.md`.
    - **Antigravity**: Updated `plugin.json` (`5.0.0`) & added root `LICENSE` (MIT).
  - Upgraded `scripts/validate-plugin.mjs` to enforce SemVer parity across all 8 JSON manifests, strict double-quoted YAML frontmatter on all 36 `skills/*/SKILL.md` files, 1:1 `skills-catalog.json` bundle/skill coverage, Node syntax checks on all 6 JS/MJS entrypoints, full `bin/cli.mjs` install/selective/uninstall/marker-preservation smoke tests, and live OpenCode V1/V2 plugin registration smoke tests.
  - Refreshed `assets/banner.png` (`v5.0.0` Universal Multi-IDE & `npx skills add` overview), `README.md`, and `.github/pull_request_template.md`.

### Fixed
- **Strict `agentskills.io` / `npx skills add` YAML Frontmatter Normalization across all 36 Skills**:
  - Fixed 9 skills (`laravel-ai-sdk`, `laravel-api-design`, `laravel-controllers-and-middleware`, `laravel-eloquent-orm`, `laravel-mcp`, `laravel-memory-safety`, `laravel-routing`, `laravel-scaffolding`, `laravel-security-and-hardening`) whose unquoted `: ` inside YAML `description:` caused strict YAML parsers (`npx skills add`) to skip them with `Nested mappings are not allowed in compact mappings`.
  - Fixed `php-modern-syntax` where unquoted ` #[Override]` was interpreted as a YAML inline comment and truncated the description.
  - Standardized all 36 `skills/*/SKILL.md` frontmatter blocks with double-quoted YAML descriptions (`<= 1024` chars), `license: MIT`, and `metadata` (`author`, `version: "5.0.0"`, `category`), achieving **36/36** skill discovery in `npx skills add . --list` with zero warnings.

### Hardened (CodeRabbit CLI Review Findings Resolved — 1/1)
- Clarified in `README.md` that `npx skills add ... --all` installs all 36 skills across ALL supported agents without prompts (`--skill '*' --agent '*' -y`), and documented `--skill '*'` / `--skill '*' -a cursor -a opencode -a claude-code -y` for targeting only detected or explicitly chosen editors.
- Upgraded `bin/cli.mjs` `--with-rules` syncing to copy the full 30-rule guide to `.agents/rules/laravel-13-rules.md` and inject a context-efficient marker-delimited bootstrap block into root `AGENTS.md`/`CLAUDE.md`/`GEMINI.md`/`.github/copilot-instructions.md` (with clean removal on `--uninstall`).

---

## [4.1.0] - 2026-12-06

### Added
- **Modern Frontend & Full-Stack TypeScript Clean Code, Top-Level Imports, Typed Routing & Latest 2026 Frameworks**:
  - Added Skill #36 (`skills/modern-frontend-and-fullstack-ts/SKILL.md`), Master Guide #33 (`docs/architecture/modern-frontend-and-fullstack-ts-frameworks.md`), and Always-On Rule #30 in `rules/AGENTS.md` (**30 Always-On Rules**).
  - Enforced strict **top-of-file grouped imports** (zero inline `import(...)` type annotations, `verbatimModuleSyntax: true`, ESLint `@typescript-eslint/consistent-type-imports` with `disallowTypeAnnotations: true`, dynamic `import()` restricted to top-level code-splitting route registries) and **centralized typed frontend route management** (zero hardcoded URL strings).
  - Covered latest verified 2026 stacks & Laravel 13 integrations: **Laravel Wayfinder** (type-safe TS route/controller actions), **React 19.3 + React Compiler 1.0** (`<ViewTransition>`, `<Activity />`, Fragment Refs, `useEffectEvent`), **Next.js 16.4+** (default Turbopack, Cache Components `'use cache'`, `proxy.ts`, `typedRoutes`), **Vue 3.5+/3.6** (Vapor Mode) & **Nuxt 4** (`app/`), **Svelte 5 + SvelteKit**, **NestJS 12** (native ESM + Standard Schema Zod/Valibot validation), **T3 Stack** (Next.js 16 + tRPC v11 + Drizzle ORM + Tailwind CSS v4 + TypeScript 5.9/6.0), **TanStack Router/Start**, and **Astro 5+**.
  - Added automated TypeScript inline `import(...)` type-annotation detection across all `ts`/`tsx`/`js`/`jsx`/`vue`/`svelte` code fences in `scripts/validate-plugin.mjs`.
  - Cross-linked top-level import & Wayfinder routing standards in `skills/laravel-inertia-spa/SKILL.md`, `skills/laravel-frontend-layouts-and-pages/SKILL.md`, `agents/polyglot-systems-architect.md`, `plugin.json` (`4.1.0` + polyglot `displayName`), and `README.md`.
  - Refreshed `assets/banner.png` (`v4.1.0` dark Swiss bento poster showcasing `Laravel 13 · PHP · Go · Rust`, `36 Skills`, `36 Master Guides`, `30 Always-On Rules`, `19 Security Guards`, `Pest 4`, and `5 Eng Roles`), expanded `README.md` with Testing/Security Verification Guide & GitHub All-Loop Workflow showcase tables plus updated polyglot Mermaid diagrams, and updated `.github/pull_request_template.md`.

### Hardened (CodeRabbit CLI Review Findings Resolved — 8/8)
- Registered `...tseslint.configs.recommended` and scoped TypeScript file patterns (`**/*.{ts,tsx,mts,cts}`) in the ESLint flat config blueprint in `docs/architecture/modern-frontend-and-fullstack-ts-frameworks.md`.
- Added an explicit tenant predicate (`and(eq(orders.id, input.id), eq(orders.tenantId, ctx.session.user.tenantId))`) to the tRPC v11 `ordersRouter.byId` query to prevent cross-tenant IDOR.
- Documented Next.js 16 `proxy.ts` cookie checks strictly as optimistic UX redirects and added an authoritative `requireAuthenticatedUser()` server-side verification helper calling Laravel's `/api/v1/auth/me` at the data boundary.
- Refined the TypeScript inline `import()` type detector in `scripts/validate-plugin.mjs` with built-in self-tests to catch direct annotations, nested generic types (`Promise<import(...).User>`), type aliases, and `typeof import(...)` while permitting runtime code-splitting dynamic imports (`lazy(() => compact ? import(...) : import(...))`).
- Updated the React 19.3 + Wayfinder example in `skills/modern-frontend-and-fullstack-ts/SKILL.md` to link "New Order" to `createOrder.url()`, place it outside `<Activity mode={showFilters ? 'visible' : 'hidden'}>`, and invoke `useEffectEvent` strictly inside `useEffect()`.

---

## [4.0.0] - 2026-12-06

### Added
- **Complete Laravel 13 Official AI SDK Kit (`laravel/ai` `1.x`, Verified Dec 2026)**:
  - Overhauled `skills/laravel-ai-sdk/SKILL.md`, `docs/architecture/ai-sdk-and-llm-integration.md`, and `rules/AGENTS.md` (Section 14) directly against live `laravel/ai` `1.x`: verified `config/ai.php` (`providers`, per-modality defaults, `caching.embeddings`), all **14 native PHP attributes** (`#[Provider]` failover chains, `#[Model]`, `#[MaxSteps]`, `#[MaxTokens]`, `#[Temperature]`, `#[TopP]`, `#[Timeout]`, `#[UseCheapestModel]`, `#[UseSmartestModel]`, `#[CacheInstructions]`, `#[CacheToolDefinitions]`, `#[RepairToolCalls]`, `#[Strict]`, `#[WithoutBroadcasting]`), `AnonymousAgent`/`StructuredAnonymousAgent`, `Embeddings`, `Reranking`, `Classification`, `Image`, `Audio`, `Transcription`, `Files`/`Stores`, tenant-scoped `SimilaritySearch::usingModel(...)`, `McpServerTool`, `AgentTool` (`CanActAsTool`), `HasSkills` (`Skill::fromDirectory`), Human-in-the-Loop `Approvable` (`InteractsWithApprovals`), `HasMiddleware`, Vercel AI SDK / SSE streaming, and all 9 fakes with `Laravel\Ai\Prompts\AgentPrompt`.
- **Official Laravel for Go (`go.laravel.com v0.2.0`) & Modern Go 1.25–1.27**:
  - Added Skill #32 (`skills/laravel-for-go/SKILL.md`) and Master Guide #29 (`docs/architecture/laravel-for-go-and-modern-go.md`) verified directly against `laravel/go` & `laravel/go-framework` (announced Dec 2, 2026): canonical project layout, standard `net/http` + goroutines, `bootstrap/app.go`, `services.From(ctx)`, typed `[]models.T`, `auth.Session[models.User]`, Inertia v3 + Vite, durable workflows, automatic OpenTelemetry tracing, `tests.New(t)` + `testing/synctest`, Go 1.27 generic methods / `encoding/json/v2` / `crypto/mldsa` / stdlib `uuid`, Go 1.26 `new(expr)` / self-referential generics / `errors.AsType`, Go 1.25 container-aware `GOMAXPROCS`, and distroless Docker builds.
- **Official Laravel for Rust (`laravel-rust 0.2`) & Modern Rust 2024 Edition (1.85–1.99+)**:
  - Added Skill #33 (`skills/laravel-for-rust/SKILL.md`) and Master Guide #30 (`docs/architecture/laravel-for-rust-and-modern-rust.md`) verified directly against `laravel/rust` & `laravel/rust-framework`: `edition = "2024"`, `rust-version = "1.99"`, `mimalloc::MiMalloc`, Tokio + Axum 0.8+, `Application::configure()`, co-located `#[model]` / `#[derive(Authenticatable)]` / `#[factory]` / `#[policy]`, `Valid<T>` / `Query<T>`, Inertia v3 SSR, Rust 2024 `async ||` closures & `let` chains, `thiserror 2`, `#[laravel::test]`, and `cargo-chef` distroless builds.
- **System Design, Architectural Mindmaps, Polyglot Infrastructure & Distributed Database Mesh**:
  - Added Skill #34 (`skills/system-design-mindmaps-and-infrastructure/SKILL.md`) and Master Guide #31 (`docs/architecture/system-design-mindmaps-and-infrastructure.md`) with Mermaid polyglot platform mindmaps, end-to-end sequence diagrams, the 4-tier Distributed Database Mesh scaling ladder (OLTP MySQL 8.4/ProxySQL + PostgreSQL `pgvector` + Debezium CDC + ClickHouse/DuckDB OLAP + cell sharding), capacity/SLO math, Kubernetes `PodDisruptionBudget` & `HorizontalPodAutoscaler`, W3C `traceparent` OpenTelemetry propagation, and multi-region RPO/RTO DR; cross-linked in `skills/laravel-database-architecture/SKILL.md`.
- **5 Specialized Engineering Role Subagents (`agents/`)**:
  - Added `agents/polyglot-systems-architect.md`, `agents/ai-ml-platform-engineer.md`, and `agents/staff-qa-sre-engineer.md` alongside `agents/laravel-architect.md` and `agents/laravel-security-auditor.md`.
- **GitHub All-Loop Systems & Live SHA-Pinned Loop Workflows**:
  - Added Skill #35 (`skills/github-loop-workflows/SKILL.md`), Master Guide #32 (`docs/architecture/github-loop-systems-and-workflows.md`), and 2 new live SHA-pinned workflows: `.github/workflows/scheduled-audit-loop.yml` (weekly self-healing health audit with deduplicated issue auto-open/auto-close) and `.github/workflows/pr-triage-loop.yml` (fork-safe automated PR size/area labeling and idempotent summary comment).
  - Upgraded `rules/AGENTS.md` with Rules #27–#29 (**29 Always-On Rules**), upgraded `scripts/validate-plugin.mjs` to enforce 5-agent README coverage and 40-char SHA pinning + top-level `permissions:` across all `.github/workflows/*.yml`, and updated `plugin.json` (`4.0.0`) and `README.md`.

### Hardened (CodeRabbit CLI Review Findings Resolved — 11/11)
- Added `'typesafe' => ['driver' => 'typesafe', 'key' => env('TYPESAFE_API_KEY')]` to `config/ai.php` in `docs/architecture/ai-sdk-and-llm-integration.md`.
- Updated `TrackTenantTokenBudget` middleware in `docs/architecture/ai-sdk-and-llm-integration.md` to use the exact `laravel/ai` `PendingStep` + `$next($step)->then(fn (StepResponse $response) => ...)` contract.
- Made `RefundInvoiceTool::handle()` verify tenant invoice ownership and dispatch `ProcessInvoiceRefundJob::dispatch(...)` before returning `status: queued`.
- Replaced unsupported `threshold:` named argument with verified Laravel 13 `minSimilarity:` on `whereVectorSimilarTo()` in `docs/architecture/ai-sdk-and-llm-integration.md` and `skills/pest-testing/SKILL.md`.
- Updated `Classification::of($ticketBody)` in `skills/laravel-ai-sdk/SKILL.md` to add a `Laravel\Ai\Classification\Boolean` question and call `->classify()` (instead of non-existent `->generate()`).
- Clarified across `skills/laravel-ai-sdk/SKILL.md`, `docs/architecture/ai-sdk-and-llm-integration.md`, and `rules/AGENTS.md` that `<user_input>` XML tagging is a defense-in-depth mitigation (not a security boundary) and that callers MUST explicitly verify `conversationBelongsTo()` + tenant ownership before calling `RemembersConversations::continue()`.
- Clarified in `docs/architecture/system-design-mindmaps-and-infrastructure.md` that different Redis `maxmemory-policy` workloads (`allkeys-lru` vs `volatile-ttl` vs `noeviction`) require separate Redis instances or clusters (DB 0 on Redis Cluster), not logical DB numbers on a single instance.
- Added Node 24 Vite frontend build stages copying `/app/public` to both `laravel-for-go-and-modern-go.md` and `laravel-for-rust-and-modern-rust.md` Dockerfiles, and fixed the Rust release build target to match the scaffold's executable binary name (`laravel-rust-skeleton`).

---

## [3.4.0] - 2026-12-06

### Added
- **Complete Pest 4 / Pest 3 Full-Stack Testing & Defensive Security Verification Overhaul**:
  - Overhauled `skills/pest-testing/SKILL.md` into a 16-pillar testing encyclopedia covering `tests/Pest.php` strict defaults (`LazilyRefreshDatabase`, `Model::preventLazyLoading()`, `Model::preventSilentlyDiscardingAttributes()`, `Http::preventStrayRequests()`), PHP 8.5+/8.6+ Unit/DTO/Property-Hook tests, RFC 7807 & `Idempotency-Key` Feature/API tests, **Pest Arch Presets** (`arch()->preset()->php()/security()/laravel()`), First-Party Fakes (`Process::fake()`, `Agent::fake()->preventStrayPrompts()`, `Http`, `Event`, `Queue`, `Storage`), **Inertia.js v3** (`loadDeferredProps()`, `assertInertiaFlash()`, `hasFlash()`) & **Livewire v3/v4** (`#[Locked]` immutability, `wire:stream`) & Blade tests, **Native Pest v4 Playwright Browser Testing** (`visit()`, `on()->mobile()`, `inDarkMode()`, `assertNoSmoke()`, `assertNoJavaScriptErrors()`, `assertNoConsoleLogs()`, `assertScreenshotMatches()`), `expectsDatabaseQueryCount()` N+1 query budgets, **Built-in Pest Mutation Testing** (`covers()`, `mutates()`, `--mutate --parallel --covered-only --min=80`), **Stressless Local/Staging Load Testing** (`stress()`, `$requests->failed->count`, `med`, `p95`), `--type-coverage --min=100`, and sharded CI pipelines (`--shard=1/4`).
  - Added new Defensive Security Testing Master Runbook `docs/testing/security-testing-and-verification.md` covering a 6-stage authorized OWASP ASVS L2 self-verification pipeline: automated route surface & middleware inventory (`artisan route:list --json` + Pest `RouteSurfaceTest`), SAST/Arch/SCA gates (`laravel-security-scan.mjs`, `composer audit --abandoned=fail`, `npm audit`, `gitleaks`), complete 19-point + TLS + Fintech + AI verification matrix, Pest v4 Browser security checks, local/staging rate-limit load checks, and a ready-to-drop Laravel 13 GitHub Actions quality & security gate workflow.
  - Expanded `skills/laravel-security-guard/references/pest-security-tests.md` to cover all **19/19** vulnerability classes + TLS + Livewire `#[Locked]` + Fintech HMAC/replay ($\pm 300\text{s}$) + Session Fixation regeneration + `Process::fake()` array-arg verification + `finfo` spoofed upload rejection + Monolog secret redaction + AI `<user_input>` boundary verification + `arch()->preset()->security()`.
  - Upgraded `docs/testing/assertions.md` (adding `AssertableJson`, RFC 7807, Security Headers, Inertia v3, Livewire, Pest v4 Browser, Stressless, `Process::fake()`, and `Agent::fake()` assertions) and `docs/testing/database-testing.md` (adding `expectsDatabaseQueryCount()`, `Model::preventLazyLoading()`, `DB::afterCommit()`, MySQL 8.4 soft-delete uniqueness & tenant isolation, Keyset cursor pagination determinism, and `MassPrunable` pruning tests).
  - Upgraded **Laravel 13 `PreventRequestForgery` CSRF Guard & Scanner**: updated `scripts/pre-write-guard.mjs` (`#3 CSRF Bypass`), `skills/laravel-security-guard/scripts/laravel-security-scan.mjs` (`CSRF-001` & `CSRF-002`), and `scripts/validate-plugin.mjs` smoke tests to detect wildcard CSRF exemptions in Laravel 13's `preventRequestForgery(except: ['*'])` and `PreventRequestForgery.php` alongside `validateCsrfTokens` / `VerifyCsrfToken.php`.
  - Synced `rules/AGENTS.md` (Sections 11 & 13), `agents/laravel-architect.md` (Section 10), `agents/laravel-security-auditor.md`, `plugin.json` (`3.4.0`), and `README.md`.

### Fixed
- Replaced invalid `$this->withoutMiddleware([])` CSRF test pattern in `skills/laravel-security-guard/references/pest-security-tests.md` (Laravel skips CSRF during `runningUnitTests()`) with route middleware verification (`PreventRequestForgery::class`) plus direct `PreventRequestForgery` `TokenMismatchException` / cross-site `Sec-Fetch-Site` testing.
- Fixed section numbering (missing Section 7), replaced hardcoded absolute `file:///` links with portable relative links, and added explicit top-level `use` imports across `skills/pest-testing/SKILL.md`.

### Hardened (CodeRabbit CLI Review Findings Resolved — 10/10)
- Updated `Agent::assertPrompted(...)` callbacks across `docs/testing/assertions.md`, `skills/pest-testing/SKILL.md`, and `skills/laravel-security-guard/references/pest-security-tests.md` to accept `Laravel\Ai\Prompts\AgentPrompt` and use `$prompt->contains(...)`.
- Resolved route middleware groups via `app('router')->gatherRouteMiddleware($route)` before asserting `PreventRequestForgery::class` in `pest-security-tests.md`, `pest-testing/SKILL.md`, and `docs/testing/security-testing-and-verification.md`.
- Updated `docs/testing/assertions.md` to fake both `SendEmailJob` and `DeleteAccountJob` when asserting `Queue::assertNotPushed(DeleteAccountJob::class)`.
- Updated `docs/testing/database-testing.md` to hydrate a multi-record collection for `LazyLoadingViolationException` testing (avoiding recently-created model exemption) and wrapped duplicate-insert tests in a nested `DB::transaction()` savepoint so PostgreSQL does not abort the outer `LazilyRefreshDatabase` transaction.
- Hardened `skills/laravel-security-guard/references/pest-security-tests.md` to pass `HTTP_STRIPE_SIGNATURE` and `CONTENT_TYPE` via `call()`'s `$server` argument (preserving raw webhook bytes) and reuse the pre-login session cookie via `withCookie(session()->getName(), $oldSessionId)` when verifying session fixation protection.
- Separated the DB-writing `CreateOrderAction` test (`tests/Feature/Orders/CreateOrderActionTest.php`) from the pure in-memory property-hook test (`tests/Unit/Models/ArticleReadingMinutesTest.php`) in `skills/pest-testing/SKILL.md`.
- Required both `SQLI-001` and `CSRF-001` explicitly in `scripts/validate-plugin.mjs` scanner smoke tests.

---

## [3.3.0] - 2026-12-04

### Added
- **Enterprise Database Schema Design, Mermaid ERDs, MySQL 8.4 LTS & 4-Tier Polyglot AI Overhaul**:
  - Overhauled `skills/laravel-database-architecture/SKILL.md` and Master Architectural Guide `docs/architecture/database-schema-design-and-indexing.md` covering:
    - **InnoDB Clustered Storage Physics vs PostgreSQL Heap**: Primary Key Strategy Matrix comparing Dual-Key Hybrid (`BIGINT UNSIGNED AUTO_INCREMENT` internal PK + `BINARY(16)` `public_uuid` / `CHAR(26)` `public_ulid`), Direct ULID PK, RFC 9562 UUIDv7 (`UUID_TO_BIN($v7, 0)` vs UUIDv1 `swap_flag = 1`), Composite Partition PK `PRIMARY KEY (id, created_at)`, and banning random `CHAR(36)` UUIDv4 PKs in MySQL InnoDB.
    - **Physical Mermaid `erDiagram` Blueprints & 5 ERD Invariants**: Added two complete production ERDs (Multi-Tenant SaaS Commerce & SHA-256 Hash-Sharded Media; 4-Tier Real-Time AI Polyglot & Transactional Outbox), tenant-scoped uniqueness, soft-delete unique constraint patterns (PostgreSQL partial unique index `WHERE deleted_at IS NULL` & MySQL `VIRTUAL` `active_flag` generated column), MySQL partitioned-table `ERROR 1506` FK boundary notation, and 3NF + bounded denormalization rules.
    - **Zero-Downtime Online DDL & PostgreSQL → MySQL 8.4 Migration Playbook**: 4 mandatory PostgreSQL → MySQL 8.4 shifts, `Expand → Migrate → Contract` protocol, `ALGORITHM=INSTANT` and `ALGORITHM=INPLACE, LOCK=NONE`, **Error 1553-free FK composite index swap** (add composite index with FK column leftmost first, then drop legacy single-column index), and Virtual Generated JSON column B-Tree indexing.
    - **Sargability, 1M+ Row Pagination & Tenant-Scoped Hash-Sharded Media**: Strict sargability rule banning `whereDate()`/`whereYear()` in favor of immutable half-open ranges (`>= $start` and `< $start->addDay()`), Keyset Cursor Pagination (`cursorPaginate()`) vs Deferred Join pagination for 1M+ rows, and production `StoreHashedMediaAction` with `finfo` magic-byte verification, tenant-scoped `UNIQUE (tenant_id, content_hash)` deduplication, 2-level sharded object paths (`tenants/{tid}/a4/f9/{sha256}.{ext}`), `Content-Disposition` filename sanitization, and `UniqueConstraintViolationException` race handling.
    - **4-Tier Polyglot AI Persistence, Partitioning, Pooling & Diagnostics**: Production MySQL 8.4 DDL (`ai_conversations`, monthly `RANGE COLUMNS(created_at)` partitioned `ai_messages` with `INT UNSIGNED` token counters, `ai_tool_executions`, `outbox_events` with `published_at`, `media_files`), dedicated `pgvector` HNSW sidecar schema with mandatory `tenant_id` pre-filters, 16 GB RAM `my.cnf` baseline, ProxySQL Hostgroup 10/20 + Laravel `'sticky' => true` Read/Write split, 3-tier Redis DB isolation (`allkeys-lru` DB 0, `volatile-ttl` DB 1, `noeviction` DB 2) + `DB::afterCommit()`, lock-free `MassPrunable` `OutboxEvent` pruning, Laravel 13 `AppServiceProvider::boot()` guards (`Model::shouldBeStrict()`, production `Model::automaticallyEagerLoadRelationships()`, cumulative `DB::whenQueryingForLongerThan(500, ...)`), and `EXPLAIN ANALYZE` / `performance_schema` / `sys.schema_unused_indexes` / `mysqlsh util.dumpInstance()` runbook.
  - Upgraded `rules/AGENTS.md` (Section 23), `agents/laravel-architect.md` (Section 3), `plugin.json` (`3.3.0`), `README.md`, and refreshed `assets/banner.png` (`v3.3.0`, `ERD, MySQL 8.4 & Payments`).
- **GitHub Actions CI/CD & Automated Validation Suite**:
  - Added zero-dependency validator & security smoke-test runner `scripts/validate-plugin.mjs` checking `plugin.json`/`hooks.json`, SemVer parity across `plugin.json`/`README.md`/`CHANGELOG.md`, `31/31` skill frontmatter, `28/28` architecture guides, balanced markdown fences, relative links, README anchors, Mermaid ERDs, zero inline-backslash PHP hygiene, Node `--check` syntax, and functional smoke tests for both `scripts/pre-write-guard.mjs` (SQLi + TLS bypass + `tests/../app` traversal protection) and `laravel-security-scan.mjs`.
  - Added SHA-pinned least-privilege GitHub Actions workflows `.github/workflows/ci.yml` (Node 24 CI on `main` pushes & PRs with `concurrency` cancellation), `.github/workflows/release.yml` (tag-verified SemVer GitHub Release automation extracting notes directly from `CHANGELOG.md`), and `.github/dependabot.yml` (monthly GitHub Actions SHA updates).

### Fixed
- Removed `'tenant_id'` from `#[Fillable([...])]` in `Order` (`skills/laravel-database-architecture/SKILL.md`) and `Invoice` (`docs/architecture/database-schema-design-and-indexing.md`) to enforce Laravel Security Guard Rule #8 (mass-assignment protection).
- Changed `prompt_tokens` and `output_tokens` on `ai_messages` from `SMALLINT UNSIGNED` (65,535 cap) to `INT UNSIGNED` to prevent integer overflow on modern 128k–1M token LLM context windows.
- Added `public const ?string UPDATED_AT = null;` and `published_at` filtering to `OutboxEvent` (`MassPrunable`) so nightly pruning aligns with the DDL schema and never deletes unpublished outbox events.

### Hardened (CodeRabbit CLI Review Findings Resolved — 2/2)
- Split `OutboxEvent::prunable()` in `docs/architecture/database-schema-design-and-indexing.md` into explicit **Variant A (Horizon / Polling Relay)** (`published_at`) and **Variant B (Debezium MySQL Binlog CDC)** (`created_at` beyond verified binlog retention & lag window) implementations so CDC deployments where `published_at` remains `NULL` prune cleanly without unbounded table growth.
- Verified `public const ?string UPDATED_AT = null;` live on PHP 8.5.12 against an untyped parent `const UPDATED_AT = 'updated_at'` (covariant narrowing valid in PHP 8.3+ / 8.5+ and forward-compatible if parent adds `?string`), and documented the rationale inline.

---

## [3.2.0] - 2026-11-28

### Added
- **Authoritative Inertia.js v3 Upgrade (`@inertiajs/*` v3.11.0 & `inertiajs/inertia-laravel` v3.8.0)** (verified live against `inertiajs.com/docs/v3/*`, `inertiajs/inertia` `v3.11.0`, and `inertiajs/inertia-laravel` `v3.8.0`):
  - Complete overhaul of `skills/laravel-inertia-spa/SKILL.md` and Master Architectural Guide `docs/architecture/inertia-and-frontend-stacks.md` covering `@inertiajs/vite` zero-config setup & out-of-the-box Dev SSR (Vite 7/8, Node 22+ prod SSR, ES2022 ESM-only), built-in XHR client & `http.onRequest/onResponse/onError` interceptors (Axios, `qs`, and `lodash-es` removed; optional `axiosAdapter()`), standalone `useHttp()` hook, first-class Optimistic Updates with automatic partial-key rollback, Instant Visits (`component` / Wayfinder `instant`), Persistent Layouts & Layout Props (`setLayoutProps()`, `resetLayoutProps()`, `[Layout, props]`, React `[ArrowLayout]` wrapper rule), `<Form>` component with built-in Precognition (`createForm<T>()`, `<Form<T>>`, `useFormContext<T>()`), `<Deferred>` (`#rescue` slot with `Inertia::defer(..., rescue: true)`), `Inertia::optional()`, `Inertia::once()`/`shareOnce()`, `Inertia::scroll()` + `<InfiniteScroll>`, `<WhenMounted>`, `usePoll()` (`mode`, `background`, `polling`), `QUERY` HTTP method, Live Props (`Inertia::live()` + `Inertia::broadcastProps()` + `echo()`/`pusher()`/`actionCable()` + `useProp()`), `Inertia::flash()`/`forgetFlashed()` (preserved across `Inertia::location()` in v3.8.0), `preserveBigIntegers()`, `<x-inertia::head>` (with SSR fallback slot) & `<x-inertia::app />` Blade components, `Inertia::handleExceptionsUsing()`, `config/inertia.php` v3.8.0 reference, Pest 3 assertions (`loadDeferredProps()`, `hasFlash()`, `assertInertiaFlash()`), and complete **Inertia v2 → v3** upgrade & anti-hallucination checklist.
  - Updated `rules/AGENTS.md` (Sections 18, 19, 25), `skills/laravel-error-handling-and-pages/SKILL.md`, `docs/architecture/error-handling-pages-and-components.md`, `docs/architecture/blade-and-livewire.md`, `docs/architecture/frontend-layouts-components-and-pages.md`, `skills/laravel-best-practices/SKILL.md`, `skills/laravel-frontend-design-craft/SKILL.md`, `skills/laravel-frontend-layouts-and-pages/SKILL.md`, `plugin.json` (`3.2.0`), `README.md`, and refreshed `assets/banner.png` (`v3.2.0`, `Inertia v3`).

### Fixed
- Replaced removed Inertia v2 `Inertia::lazy()` with `Inertia::optional()` in `skills/laravel-inertia-spa/SKILL.md`.
- Replaced renamed Inertia v2 client event `router.on('exception', ...)` with verified Inertia v3 `router.on('networkError', ...)` and `router.on('httpException', ...)` in `skills/laravel-error-handling-and-pages/SKILL.md`.
- Removed dropped React 18 references across Inertia v3 docs and rules (React 19+ and Svelte 5+ strictly required in Inertia v3).

### Hardened (CodeRabbit CLI Review Findings Resolved — 10/10)
- Replaced string channel names with `new PrivateChannel("team.{$teamId}")` in `Inertia::live()` examples (since Inertia v3.8 treats string channels as public) and added `configureEcho({ broadcaster: 'reverb' })` before `live: echo()`.
- Guarded `document.querySelector(...)` CSP nonce lookup with `typeof document !== 'undefined'` for `@inertiajs/vite` SSR execution, and moved `prefetch: { cacheFor: '1m' }` into `createInertiaApp({ defaults: ... })` so initialization does not reset it.
- Corrected the history encryption middleware alias to `'inertia.encrypt'`, removed React-only `strictMode` from the Vue `@inertiajs/vue3` bootstrap example, consumed the CSV `download_url` response in the Svelte 5 `useHttp` example, scoped optimistic note updates to `notesCount` instead of `pendingCount`, and added `Team`/`RevenueMetric` fixtures + `user.name` assertions to Pest 3 deferred-prop tests.

---

## [3.1.0] - 2026-11-28

### Added
- **Authoritative PHP 8.5.0 GA & PHP 8.6.0 GA Syntax & Cumulative Migration Overhaul** (verified live against `php.net/releases/8.5/en.php`, `php.net/releases/8.6/en.php`, `php.watch/versions/8.5`, `php.watch/versions/8.6`, `php/php-src` `PHP-8.5/UPGRADING` & `PHP-8.6/UPGRADING`, and `wiki.php.net/rfc`):
  - New **Master Architectural Guide #28**: `docs/architecture/php-8-6-modern-syntax-and-migration.md` covering every shipped PHP 8.5.0 GA and PHP 8.6.0 GA feature, full standard-library API synopses (`Uri\Rfc3986\Uri`, `Uri\WhatWg\Url`, `Time\Duration`, `Io\Poll\*`, `StreamError*`), engine/compiler optimizations, Laravel 13 integration blueprints, a cumulative **PHP 8.4 → 8.5 → 8.6** upgrade runbook, and an anti-hallucination & version-boundary table.
  - Complete overhaul of `skills/php-modern-syntax/SKILL.md`:
    - **PHP 8.6.0 GA**: Partial Function Application (`?` required placeholder, trailing `...` variadic placeholder, named placeholders, strict ordering & optionality rules), `clamp()` on numbers and comparable objects (`Time\Duration`, `DateTimeImmutable`), Readonly Property Defaults (single-initialization invariant), `#[Override]` on class/interface/trait constants & enum cases, Object Property Writes on Constants (`const_object_property_write`, with Octane safety warning), Debugable Enums (`__debugInfo(): array`), Parameter DocComments (`ReflectionParameter::getDocComment()`), `WeakMap` reference assignment, global `SortDirection` enum, structured Stream Error Handling (`StreamErrorMode`, `StreamErrorStore`, `StreamError`, `StreamException`, `stream_last_errors()`), Reflection additions (`isReadable`/`isWritable`, `ReflectionAttribute` namespace methods), `UriBuilder`/`UrlBuilder`, Session Security Defaults, Sodium IPcrypt/XOF/Post-Quantum KEM, and complete PHP 8.6 deprecation & BC matrix.
    - **PHP 8.5.0 GA**: Pipe Operator (`|>`, exact precedence, parenthesized RHS arrow-function/`??`/`?:` rules, by-ref constraints), Clone With v2 (`clone($obj, [...])`, `__clone()` execution order, `clone(...)` FCC, `readonly` unlocking & visibility enforcement), `#[NoDiscard]` + statement-only `(void)` cast (`T_VOID_CAST`), `#[DelayedTargetValidation]`, `#[Override]` on properties, `#[Deprecated]` on traits & compile-time non-class constants, attributes on constants, `final` constructor property promotion, asymmetric visibility for static properties, static closures/FCCs/casts in constant expressions, native `Uri\Rfc3986\Uri` & `Uri\WhatWg\Url` extension, `array_first()`/`array_last()`, `Closure::getCurrent()`, `get_error_handler()`/`get_exception_handler()`, `FILTER_THROW_ON_FAILURE`, `IntlListFormatter`, `Locale::isRightToLeft()`, `grapheme_levenshtein()`, `curl_multi_get_handles()`, `curl_share_init_persistent()`, `Pdo\Sqlite::setAuthorizer()`, `"partitioned"` CHIPS cookies, built-in OPcache, `fatal_error_backtraces`, `max_memory_limit`, `php --ini=diff`, and complete PHP 8.5 deprecation & BC matrix.
  - Updated `rules/AGENTS.md` (Section 1), `agents/laravel-architect.md` (Section 9), `docs/architecture/clean-code-and-concerns.md`, `docs/architecture/enums.md` (adopting native global `SortDirection`, `__debugInfo(): array`, and `#[Override]` on enum constants/cases), and `docs/architecture/namespace-import-class-standards.md`.
- **README Architectural Overview Header Poster (`assets/banner.png`)**: Added a custom dark Swiss-grid bento overview banner (`1280×714` rounded-corner PNG) showcasing the plugin's key architecture, security guard, PHP 8.5/8.6 GA capabilities, and KPIs (`31 Skills`, `28 Architecture Guides`, `26 Always-On Rules`, `19 Security Guards`) at the top of `README.md`.

### Fixed
- **PHP 8.5 Clone With v2 Syntax**: Corrected invalid `clone $obj with (prop: $val)` to the shipped `clone($obj, ['prop' => $val])` syntax across `skills/php-modern-syntax/SKILL.md`, `rules/AGENTS.md`, `agents/laravel-architect.md`, `docs/architecture/clean-code-and-concerns.md`, and `README.md`.
- **Exact `Time\Duration` API**: Replaced fabricated `Duration::ofSeconds()`, `toIsoString()`, and `toSeconds()` calls with verified `Duration::fromSeconds()`, `fromIso8601DurationString()`, `static compare()`, and readonly `$seconds` / `$nanoseconds` / `$negative` properties.
- **Exact `Io\Poll\*` API**: Replaced fabricated `new Io\Poll()` / `Poll::READ` / `wait(timeoutMs: ...)` with verified `Io\Poll\Context`, global `StreamPollHandle`, `Io\Poll\Event`, `Io\Poll\Backend`, `Io\Poll\Watcher`, and `wait(timeout: Duration::fromSeconds(...), maxEvents: ...)`.
- **Exact JSON Error Location API**: Replaced fabricated `JsonException::getOffset()` with verified `json_last_error_msg()` / `JsonException::getMessage()` (`near location {line}:{column}`).
- **Repo-Wide Zero Inline Backslashes & PHP 8.5/8.6 Hygiene**: Replaced all 49 remaining PHP-block occurrences of `#[\Override]` and `#[\NoDiscard]` plus 8 inline leading-backslash FQCNs across 26 `skills/` and `docs/` files with explicit alphabetically sorted top-level `use` imports; removed an invalid `#[NoDiscard]` on a `: void` method in `docs/architecture/oop-pillars-and-organization.md` (compile-time error in PHP 8.5+); and removed stray unbalanced fence lines in `docs/architecture/senior-developer-code-review-and-refactoring.md`.

### Hardened (CodeRabbit CLI Review Findings Resolved)
- Updated `Io\Poll\Context::wait()` across `SKILL.md`, `php-8-6-modern-syntax-and-migration.md`, `rules/AGENTS.md`, and `CHANGELOG.md` to PHP 8.6.0 GA's shipped `wait(?Time\Duration $timeout = null, ?int $maxEvents = null): array` signature.
- Nested `error_mode` and `error_store` under `'stream' => [...]` inside `stream_context_create()` in `SKILL.md` and `rules/AGENTS.md` to prevent top-level `ValueError`.
- Kept the PHP 8.5 pipe-operator example in `SKILL.md` strictly PHP 8.5-parseable (using a closure instead of PHP 8.6 `?`).
- Fixed `Duration::add(Duration $duration)` / `sub(Duration $duration)` parameter names for named-argument compatibility and fixed class constant object initialization in `php-8-6-modern-syntax-and-migration.md` to reference a global constant instead of an unsupported class-constant `new` expression.
- Clarified in `enums.md`, `SKILL.md`, `php-8-6-modern-syntax-and-migration.md`, and `rules/AGENTS.md` that enum `__debugInfo(): array` redacts debug dumps (`var_dump()`/`dd()`), whereas Monolog JSON normalization requires separate log scrubbing.
- Added explicit PHP 8.5 vs PHP 8.6 version-gating in `rules/AGENTS.md` and `agents/laravel-architect.md` so PHP 8.6-only syntax is required only on PHP 8.6+ projects; documented value-object invariant preservation with `clone($obj, [...])`; replaced invalid `fn(...)` FCC placeholder examples with `strlen(...)`/`trim(...)`.
- Hardened `SafeUrlNormalizer` in `skills/php-modern-syntax/SKILL.md` so `canonicalHttpsOrigin()` returns only `scheme://host[:port]` and `resolveWebhookCallback()` enforces a strict same-origin HTTPS check without userinfo; updated `DATE_RFC7231` replacement guidance to require converting to UTC before formatting.
- Fixed the PHP 8.5/8.6 pre-upgrade audit `grep` regex in `docs/architecture/php-8-6-modern-syntax-and-migration.md` to match full `MHASH_*` / `PDO::MYSQL_ATTR_*` / `PDO::PGSQL_*` / `PDO::SQLITE_*` / `mb_ereg*` symbol names, and added explicit `use NoDiscard;` imports in `docs/architecture/patterns.md` and `docs/architecture/senior-developer-code-review-and-refactoring.md`.

---

## [3.0.0] - 2026-11-27

### Added
- **Merged [`shamimwhois/laravel-security-guard`](https://github.com/shamimwhois/laravel-security-guard)** directly into `laravel-13-plugin`:
  - **Active `PreToolUse` Security Guard Hook** (`hooks.json` + `scripts/pre-write-guard.mjs`) inspecting Laravel PHP, Blade, `.env*`, and proxy `.conf` edits across 19 vulnerability classes plus `#19b HTTPS / TLS Verification Disabled` (`withoutVerifying()`, `verify => false`, `CURLOPT_SSL_VERIFYPEER => false`), hardened with canonical `path.resolve` + `path.relative` allow-list containment checks.
  - **Zero-Dependency 19-Point + TLS Static Security Scanner** (`skills/laravel-security-guard/scripts/laravel-security-scan.mjs`) with `--json`, `--fail-on-high`, and `--category=<slug>` CLI modes.
  - **Dedicated AppSec Subagent** (`agents/laravel-security-auditor.md`) alongside upgraded `agents/laravel-architect.md`.
  - **4 Security Skills**: `laravel-security-guard`, `laravel-injection-and-input-guard`, `laravel-auth-and-access-guard`, `laravel-edge-and-supply-chain-guard`, plus `references/pest-security-tests.md` and `assets/logo.svg`.
- **Error Handling, Error Pages & HTTP/HTTPS Transport Error Components**:
  - New Skill `skills/laravel-error-handling-and-pages/SKILL.md` and Master Guide `docs/architecture/error-handling-pages-and-components.md`.
  - Unified Laravel 13 `bootstrap/app.php` `withExceptions()`, RFC 7807 `ProblemDetailsFactory`, ULID `X-Request-Id` Trace IDs, strict `Cache-Control: no-store, private` on `4xx`/`5xx`, zero stack-trace exposure in production.
  - Complete custom Error Pages (`400, 401, 402, 403, 404, 419, 422, 429, 500, 502, 503, 504`) across Blade, Livewire v3/v4, and Inertia.js v2 (Vue 3 TS, React 19 TS, Svelte 5 Runes) with zero-DB-query discoverable error layout (`resources/views/components/layouts/error.blade.php`).
  - Reusable UI validation & boundary error components (`field`, `summary`, `inline-fallback`, React `ErrorBoundary`, Svelte `<svelte:boundary>`) and dedicated **HTTP & HTTPS Transport Error Components** (`http-status`, `https-transport`, `EnsureHttpsRequest` `426`/`308` middleware, live `429` retry countdown, `419` CSRF refresh, offline/TLS alerts).
- **Resilient Request Handling & Cache Handling**:
  - New Skill `skills/laravel-request-and-cache-handling/SKILL.md` and Master Guide `docs/architecture/request-and-cache-resilience.md`.
  - Inbound pipeline: `AttachRequestContextMiddleware`, strict Form Requests + DTOs, authoritative DB-backed `EnforceIdempotencyKeyMiddleware` (authenticated user scoping + `2xx` replay), tiered `RateLimiter`, `TrustProxies` $\rightarrow$ `TrustHosts` $\rightarrow$ `AttachRequestContext` $\rightarrow$ `EnsureHttpsRequest` ordering.
  - Outbound resilience: `Http::resilient()` macro with timeouts/jittered retries, transient-status-aware `CircuitBreaker` with atomic `Cache::add()` counter initialization, strict TLS verification, and parser-differential-safe `SafeHttpClient` with multi-IP `CURLOPT_RESOLVE` pinning.
  - Resilient caching: Laravel 13 `failover` cache store reserved for recomputable cached data, `ResilientCache` preserving callback exceptions without double invocation, eviction/race-safe ULID `TenantCacheKey`, and HTTP `Cache-Control` / `ETag` / `no-store` policies.
- **Always-On Rules (`rules/AGENTS.md`)**: Upgraded Section 13 to all 19 mandatory security guardrails and added Section 25 (Error Handling/Pages & HTTP/HTTPS Components) and Section 26 (Resilient Request & Cache Handling).
- **Repository Hygiene**: Added `CHANGELOG.md` and `.github/pull_request_template.md`.

### Hardened (CodeRabbit CLI Review Findings Resolved)
- Separated authoritative idempotency storage (`Cache::store('database')`) from best-effort `failover` cache reads and limited replay caching to `2xx` responses with authenticated user scoping.
- Fixed middleware ordering so `TrustProxies` and `TrustHosts` execute before `AttachRequestContextMiddleware` and `EnsureHttpsRequest`.
- Hardened `CircuitBreaker` to initialize counters atomically via `Cache::add($failKey, 0, ...)` and ignore non-transient client `400`/`404`/`422` errors.
- Fixed `ResilientCache::flexible()` and `ResilientCache::withLock()` so exceptions thrown inside the inner callback propagate rather than double-invoking or falling back to `$onTimeout()`.
- Made `TenantCacheKey` eviction- and race-safe using a non-evicting authoritative store, lock-serialized updates, and ULID generation tokens.
- Placed Blade error layout at discoverable `resources/views/components/layouts/error.blade.php` and serialized `$resolvedTrace` in Alpine attributes with `Js::from()`.
- Hardened `SafePath::safeExtractZip()` against ZIP symlink attacks (`getExternalAttributesIndex`) while permitting legitimate filenames containing `..`.
- Hardened `SafeHttpClient` to reconstruct canonical URLs from validated components and pin all validated A/AAAA IPs in `CURLOPT_RESOLVE`.
- Hardened `scripts/pre-write-guard.mjs` allow-lists using `path.resolve()` + `path.relative()` containment checks and expanded written-text key extraction with stderr diagnostics.

---

## [2.17.0] - 2026-11-19
- Added `laravel-frontend-design-craft` skill, Master Guide (`frontend-design-craft-and-anti-ai-slop.md`), and Rule Section 24 synthesizing Impeccable, Taste Skill, and Hallmark anti-AI-slop standards.

## [2.16.0] - 2026-11-19
- Added `laravel-database-architecture` skill, Master Guide (`database-schema-design-and-indexing.md`), and Rule Section 23 covering PHP 8 model attributes, typed relationship generics, ULID PKs, FK cascades, ESR composite indexing, and `pgvector` HNSW.

## [2.15.0] - 2026-11-18
- Hardened `laravel-payment-gateways` with replay defense ($\pm 300\text{s}$ window + Redis nonces), double-entry ledgers, payment FSM guards, Monolog PCI card scrubbers, and zero-float integer cents.

## [2.14.0] - 2026-11-18
- Added `laravel-payment-gateways` skill, Master Guide, and Rule Section 22 covering Top 10 payment gateways (Stripe, bKash Tokenized Checkout, Binance Pay Crypto, PayPal, Razorpay, Paddle, Mollie, Adyen, Square, SSLCommerz).

---

[5.0.0]: https://github.com/shamimwhois/laravel-13-plugin/compare/v4.1.0...v5.0.0
[4.1.0]: https://github.com/shamimwhois/laravel-13-plugin/compare/v3.3.0...v4.1.0
[3.3.0]: https://github.com/shamimwhois/laravel-13-plugin/compare/v3.2.0...v3.3.0
[3.2.0]: https://github.com/shamimwhois/laravel-13-plugin/compare/v3.1.0...v3.2.0
[3.1.0]: https://github.com/shamimwhois/laravel-13-plugin/compare/v3.0.0...v3.1.0
[3.0.0]: https://github.com/shamimwhois/laravel-13-plugin/releases/tag/v3.0.0
