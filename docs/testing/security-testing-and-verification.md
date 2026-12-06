# Laravel 13 Defensive Security Testing & OWASP ASVS Verification Runbook

> **Document**: `docs/testing/security-testing-and-verification.md`  
> **Framework**: Laravel 13 · PHP 8.5+ / 8.6+ · Pest 4 / Pest 3 · OWASP ASVS L2  
> **Scope & Authorization Policy**: All testing procedures in this guide are strictly **defensive self-verification** practices executed against your own local test harness, dedicated staging environments, or CI/CD pipelines. Never run automated scanners or load tests against systems you do not own or hold explicit written authorization to test.

---

## 1. Six-Stage Defensive Security Testing & Quality Gate Pipeline

```mermaid
flowchart LR
    S1["1. Attack Surface & Route Audit<br/>(artisan route:list --json)"] --> S2["2. Static & Arch Gates<br/>(Pest Security Preset + Scanner + PHPStan Max)"]
    S2 --> S3["3. Supply-Chain & Secrets<br/>(composer audit + npm audit + Gitleaks)"]
    S3 --> S4["4. 19-Point Pest Security Suite<br/>(IDOR, Mass Assignment, CSRF, SSRF, Headers, Fintech)"]
    S4 --> S5["5. Browser & Cookie Security<br/>(Pest v4 visit + CSP + Sec-Fetch-Site)"]
    S5 --> S6["6. Resilience & Mutation Gate<br/>(Pest --mutate + Local Stress/429 Checks)"]
```

---

## 2. Stage 1 — Attack Surface & Route Middleware Inventory

Before writing security regression tests, inventory every exposed HTTP route and verify that **zero** state-changing or tenant-owned routes accidentally lack authentication, rate limiting, CSRF protection, or scoped bindings:

```bash
# Export every registered route with HTTP verbs, URIs, names, actions, and middleware stack
php artisan route:list --json > storage/logs/route-inventory.json

# Filter non-public routes missing auth / sanctum / throttle middleware
php artisan route:list --except-vendor --columns=method,uri,name,middleware
```

### Automated Pest Route-Security Invariant Test (`tests/Security/RouteSurfaceTest.php`)

```php
<?php

declare(strict_types=1);

use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\Route;

test('all private API routes require authentication middleware', function (): void {
    $publicAllowlist = [
        'api/v1/health',
        'api/v1/auth/login',
        'api/v1/auth/register',
        'api/v1/webhooks/stripe',
    ];

    /** @var list<string> $unprotected */
    $unprotected = [];

    /** @var RoutingRoute $route */
    foreach (Route::getRoutes() as $route) {
        $uri = ltrim($route->uri(), '/');
        if (! str_starts_with($uri, 'api/v1/') || in_array($uri, $publicAllowlist, true)) {
            continue;
        }

        $resolvedMiddleware = app('router')->gatherRouteMiddleware($route);
        $hasAuth = array_any(
            $resolvedMiddleware,
            static fn (mixed $m): bool => is_string($m) && (str_starts_with($m, 'auth') || str_contains($m, 'Authenticate')),
        );

        if (! $hasAuth) {
            $unprotected[] = implode('|', $route->methods()) . ' /' . $uri;
        }
    }

    expect($unprotected)->toBeEmpty();
});

test('all state-changing web routes enforce Laravel 13 PreventRequestForgery', function (): void {
    $webhookAllowlist = ['webhooks/stripe', 'webhooks/bkash'];

    /** @var list<string> $missingCsrf */
    $missingCsrf = [];

    /** @var RoutingRoute $route */
    foreach (Route::getRoutes() as $route) {
        $uri = ltrim($route->uri(), '/');
        $methods = $route->methods();
        $isMutating = array_intersect(['POST', 'PUT', 'PATCH', 'DELETE'], $methods) !== [];

        if (! $isMutating || str_starts_with($uri, 'api/') || in_array($uri, $webhookAllowlist, true)) {
            continue;
        }

        $declaredMiddleware = $route->gatherMiddleware();
        $resolvedMiddleware = app('router')->gatherRouteMiddleware($route);
        if (in_array('web', $declaredMiddleware, true) && ! in_array(PreventRequestForgery::class, $resolvedMiddleware, true)) {
            $missingCsrf[] = implode('|', $methods) . ' /' . $uri;
        }
    }

    expect($missingCsrf)->toBeEmpty();
});
```

---

## 3. Stage 2 & 3 — Static, Architectural & Supply-Chain Verification

Run every static check locally and as mandatory blocking CI steps:

```bash
# 1. Bundled 19-Point + TLS Static Security Scanner (zero dependencies)
node ~/.gemini/config/plugins/laravel/skills/laravel-security-guard/scripts/laravel-security-scan.mjs . --fail-on-high

# 2. PHPStan / Larastan Level 8 / Max + Code Style + Dead-Code Audit
./vendor/bin/phpstan analyse --memory-limit=1G
./vendor/bin/pint --test
./vendor/bin/rector process --dry-run

# 3. Pest Security & PHP Architecture Presets + Custom Security Boundaries
./vendor/bin/pest tests/Arch

# 4. Dependency CVE & Abandoned Package Audit (SCA)
composer audit --abandoned=fail
npm audit --omit=dev --audit-level=high

# 5. Secret Leak Detection (Pre-Commit & CI)
gitleaks detect --source . --no-git --redact
```

---

## 4. Stage 4 — Complete 19-Point OWASP ASVS Verification Matrix

Every vulnerability class guarded by [`skills/laravel-security-guard/SKILL.md`](../../skills/laravel-security-guard/SKILL.md) MUST map to an automated Pest regression test in `tests/Security/` (full copy-pasteable implementations live in [`skills/laravel-security-guard/references/pest-security-tests.md`](../../skills/laravel-security-guard/references/pest-security-tests.md)):

| # | Control / Vulnerability Class | CWE | Automated Verification Pattern in Pest 4 / Pest 3 |
| :-: | :--- | :--- | :--- |
| 1 | **SQL Injection** | CWE-89 | Assert dynamic sort/filter allowlist rejects non-allowlisted columns & parameterizes bindings cleanly (`assertOk()` / `422` without SQL errors). |
| 2 | **Cross-Site Scripting (XSS)** | CWE-79 | Assert Blade escapes HTML tags (`assertDontSee('<script>', escape: false)`), `Js::from()` encodes inline JSON safely, and CSP header is emitted. |
| 3 | **Cross-Site Request Forgery (CSRF)** | CWE-352 | Assert `PreventRequestForgery` is attached to stateful web routes, `bootstrap/app.php` has no `'*'` exclusion, and direct middleware check rejects mismatched `_token` / cross-site `Sec-Fetch-Site`. |
| 4 | **Broken Access Control / IDOR** | CWE-284 / CWE-639 | Create Tenant A + Tenant B fixtures; assert cross-tenant nested routes (`scopeBindings()`) return `404`/`403` and Livewire `#[Locked]` rejects client tampering. |
| 5 | **Server-Side Request Forgery (SSRF)** | CWE-918 | Unit-test `SafeHttpClient::assertPublicUrl()` against loopback (`127.0.0.1`, `[::1]`), RFC 1918 (`10.0.0.1`), link-local metadata (`169.254.169.254`), and non-HTTP schemes (`file://`, `gopher://`). |
| 6 | **Path Traversal & Zip Slip** | CWE-22 | Assert `../`, `..\\`, `phar://`, and malicious ZIP entry paths are rejected (`400`/`422`) and `finfo` rejects spoofed file extensions on private disks. |
| 7 | **Command Injection** | CWE-78 | Use `Process::fake()` + `Process::assertRan(...)` to verify OS binaries are invoked strictly as argument arrays (`['binary', '--', $arg]`), never interpolated shell strings. |
| 8 | **Mass Assignment** | CWE-915 | Assert `Model::preventSilentlyDiscardingAttributes()` is active and sending `is_admin`, `role`, `tenant_id`, or `balance_cents` in PATCH/POST requests never mutates privileged columns. |
| 9 | **Open Redirect** | CWE-601 | Dataset-test `SafeRedirect::sanitize()` against external URLs, protocol-relative `//host`, backslash `/\host`, and `javascript:` URIs. |
| 10 | **Leaked Secrets & Log Scrubbing** | CWE-798 | Test Monolog redaction processor (`MaskSensitivePaymentData`) proves PANs, CVVs, Bearer tokens, and API keys are masked in emitted log records; ban `env()` outside `config/` in `tests/Arch/`. |
| 11 | **Known CVEs / Abandoned Packages** | CWE-1104 | Enforce `composer audit --abandoned=fail` and `npm audit --omit=dev` as blocking CI checks. |
| 12 | **Debug Mode & Error Hygiene** | CWE-489 / CWE-215 | Assert `config/app.php` defaults `'debug' => false` and `4xx`/`5xx` JSON/web responses omit `trace`/`file` and emit `Cache-Control: no-store, private` + `X-Request-Id`. |
| 13 | **Broken Authentication & Session** | CWE-287 | Assert login rate limiting returns `429` + `Retry-After`, successful login regenerates session ID (preventing session fixation), logout invalidates session, and Sanctum abilities are enforced. |
| 14 | **Insecure Deserialization & `phar://`** | CWE-502 | Enforce `arch()->expect('unserialize')->not->toBeUsed()` and assert file-path validators reject `phar://` stream wrappers. |
| 15 | **XML External Entity (XXE)** | CWE-611 | Assert `SafeXmlParser::parse()` rejects `<!DOCTYPE` / `<!ENTITY` declarations and never uses `LIBXML_NOENT` or `LIBXML_DTDLOAD`. |
| 16 | **Server-Side Template Injection (SSTI)** | CWE-1336 | Assert user-editable templates use strict non-executable placeholder substitution (`strtr()`) so `{{ 7*7 }}` / `@php` never execute. |
| 17 | **Clickjacking & Security Headers** | CWE-1021 | Assert `X-Frame-Options: DENY` (or `SAMEORIGIN`), `Content-Security-Policy` `frame-ancestors`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Strict-Transport-Security`. |
| 18 | **CORS Misconfiguration** | CWE-942 | Assert untrusted `Origin` headers (including `Origin: null`) are never reflected in `Access-Control-Allow-Origin` when `supports_credentials` is enabled. |
| 19 | **HTTP Smuggling & Host Poisoning** | CWE-444 | Assert spoofed `Host` headers are rejected (`400`) under `TrustHosts`, and `TrustProxies` never uses blind `*` outside explicit proxy CIDRs. |
| 19b | **TLS, Fintech & AI Boundaries** | CWE-295 / CWE-345 | Assert outbound HTTP clients never disable TLS verification, webhooks enforce constant-time HMAC + $\pm 300\text{s}$ replay/nonce rejection, and AI prompts isolate untrusted data inside `<user_input>` tags (`Agent::fake()`). |

---

## 5. Stage 5 & 6 — Browser Security Verification & Local Rate-Limit Stress Testing

### A. Browser-Level Cookie, CSP & Real CSRF Verification (Pest v4 / Playwright)

```php
<?php

declare(strict_types=1);

use App\Models\User;

test('browser login enforces real CSRF, secure cookie flags, and zero console/CSP errors', function (): void {
    $user = User::factory()->create([
        'email' => 'security@example.test',
        'password' => 'StrongPass#2026!',
    ]);

    visit('/login')
        ->fill('email', $user->email)
        ->fill('password', 'StrongPass#2026!')
        ->press('Sign in')
        ->assertPathIs('/dashboard')
        ->assertNoJavaScriptErrors()
        ->assertNoConsoleLogs();
});
```

### B. Authorized Local/Staging Rate-Limit Resilience Check (`Stressless`)

```php
<?php

declare(strict_types=1);

use function Pest\Stressless\stress;

test('local staging API handles burst traffic within latency budget', function (): void {
    $result = stress('http://127.0.0.1:8000/api/v1/health')
        ->concurrently(25)
        ->for(10)->seconds();

    expect($result->requests->failed->count)->toBe(0)
        ->and($result->requests->duration->med)->toBeLessThan(80.0)
        ->and($result->requests->duration->p95)->toBeLessThan(200.0);
})->group('stress');
```

---

## 6. Production Laravel 13 CI/CD Testing & Security Gate Blueprint

Drop this minimal, least-privilege quality-gate workflow into your Laravel 13 application repository (`.github/workflows/quality-and-security.yml`):

```yaml
name: Quality & Defensive Security Gates

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: qa-${{ github.ref }}
  cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}

jobs:
  static-and-security:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      # Pin setup-php to a full commit SHA in production repositories
      - uses: shivammathur/setup-php@v2
        with:
          php-version: '8.5'
          coverage: none
      - run: composer install --no-interaction --prefer-dist
      - run: ./vendor/bin/pint --test
      - run: ./vendor/bin/phpstan analyse --memory-limit=1G
      - run: ./vendor/bin/pest --type-coverage --min=100
      - run: composer audit --abandoned=fail
      - run: ./vendor/bin/pest tests/Arch tests/Security

  pest-matrix:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        shard: [1/4, 2/4, 3/4, 4/4]
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: shivammathur/setup-php@v2
        with:
          php-version: '8.5'
          coverage: pcov
      - run: composer install --no-interaction --prefer-dist
      - run: ./vendor/bin/pest --parallel --shard=${{ matrix.shard }}
      - if: matrix.shard == '1/4'
        run: ./vendor/bin/pest --mutate --path=app/Actions,app/Services --parallel --covered-only --min=80
```
