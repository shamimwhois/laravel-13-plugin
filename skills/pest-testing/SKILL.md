---
name: pest-testing
description: "Comprehensive master guide to testing Laravel 13 & PHP 8.5+ / 8.6+ applications with Pest 4 / Pest 3. Covers Unit & Domain Action tests, Feature/HTTP/RFC 7807 API tests, Architectural boundary presets (`arch()->preset()->php()/security()/laravel()/strict()`), Inertia.js v3 & Livewire v3/v4 UI tests, native Pest v4 Browser/Playwright E2E tests (`visit()`, `assertNoSmoke()`, `assertScreenshotMatches()`), First-Party Fakes (`Http`, `Queue`, `Event`, `Process`, `Agent::fake()`, MCP), Database/Concurrency/N+1 (`expectsDatabaseQueryCount()`, `lockForUpdate()`, `DB::afterCommit()`), Built-in Mutation Testing (`--mutate`, `covers()`, `mutates()`), Stress Testing (`stress()`), Type Coverage (`--type-coverage`), 19-Point Defensive Security Regression Testing (OWASP ASVS), and Sharded CI Quality Gates (`--parallel`, `--shard`)."
license: MIT
metadata:
  author: shamimwhois
  version: "5.0.0"
  category: security-testing
---

# Pest 4 / Pest 3 Complete Testing & Defensive Security Verification Suite (Laravel 13 & PHP 8.5+ / 8.6+)

This skill establishes end-to-end testing standards across **Unit**, **Feature/API**, **Architecture**, **Database/Concurrency**, **Inertia.js v3**, **Blade & Livewire v3/v4**, **Native Browser (Playwright)**, **AI/MCP**, **Mutation**, **Stress/Load**, and **19-Point Defensive Security Verification** in **Laravel 13** and **PHP 8.5+ / 8.6+**.

> **Master Testing References**:
> - **Assertions Encyclopedia**: [`docs/testing/assertions.md`](../../docs/testing/assertions.md) — Expectations, HTTP/RFC 7807, `AssertableJson`, Inertia v3, Livewire, Pest v4 Browser, Stressless, Security Headers & Fakes.
> - **Database Testing Guide**: [`docs/testing/database-testing.md`](../../docs/testing/database-testing.md) — `LazilyRefreshDatabase`, `expectsDatabaseQueryCount()`, `Model::preventLazyLoading()`, `recycle()`, Transactions, `DB::afterCommit()`, Locks, MySQL 8.4 Constraints & `MassPrunable`.
> - **Defensive Security Testing & OWASP ASVS Verification Runbook**: [`docs/testing/security-testing-and-verification.md`](../../docs/testing/security-testing-and-verification.md) & [`skills/laravel-security-guard/references/pest-security-tests.md`](../laravel-security-guard/references/pest-security-tests.md) — Complete 19-point defensive security test matrix, attack-surface route audit, SAST/SCA CI gates, and Browser/Stress security verification.

---

## 1. Global Test Suite Configuration (`tests/Pest.php`)

Configure suite-scoped test cases, `LazilyRefreshDatabase`, strict N+1 prevention, stray outbound HTTP blocking, and typed helpers centrally in `tests/Pest.php`:

```php
<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

pest()->extend(TestCase::class)
    ->use(LazilyRefreshDatabase::class)
    ->beforeEach(function (): void {
        Model::preventLazyLoading();
        Model::preventSilentlyDiscardingAttributes();
        Http::preventStrayRequests();
    })
    ->in('Feature', 'Browser', 'Security');

pest()->extend(TestCase::class)
    ->beforeEach(function (): void {
        Http::preventStrayRequests();
    })
    ->in('Unit');

function asAdmin(?User $user = null): TestCase
{
    $admin = $user ?? User::factory()->admin()->create();

    return test()->actingAs($admin);
}
```

> **Performance & Safety Defaults**: `LazilyRefreshDatabase` only migrates/resets when a test actually executes a SQL statement; `Model::preventLazyLoading()` fails tests immediately on N+1 queries; `Http::preventStrayRequests()` guarantees tests never leak traffic to live external APIs.

---

## 2. Unit & Domain Action Testing (PHP 8.5+ / 8.6+)

Test pure domain logic, immutable DTOs (`clone($obj, [...])`), PHP 8.4+ property hooks, enums, and `#[NoDiscard]` Actions in isolation:

```php
<?php
// tests/Feature/Orders/CreateOrderActionTest.php (uses LazilyRefreshDatabase via tests/Pest.php)

declare(strict_types=1);

use App\Actions\Orders\CreateOrderAction;
use App\Data\CreateOrderData;
use App\Enums\OrderStatus;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;

covers(CreateOrderAction::class);

test('CreateOrderAction calculates integer cents total and persists order items', function (): void {
    $user = User::factory()->create();
    $productA = Product::factory()->create(['unit_price_cents' => 2500]);
    $productB = Product::factory()->create(['unit_price_cents' => 1500]);

    $dto = new CreateOrderData(
        items: [
            ['product_id' => $productA->id, 'quantity' => 2, 'unit_price_cents' => 2500],
            ['product_id' => $productB->id, 'quantity' => 1, 'unit_price_cents' => 1500],
        ],
    );

    $order = app(CreateOrderAction::class)->execute($user, $dto);

    expect($order)
        ->toBeInstanceOf(Order::class)
        ->status->toBe(OrderStatus::Pending)
        ->total_amount_cents->toBe(6500)
        ->items->toHaveCount(2);
});
```

```php
<?php
// tests/Unit/Models/ArticleReadingMinutesTest.php (pure in-memory Unit test, zero DB touch)

declare(strict_types=1);

use App\Models\Article;

test('readingMinutes property hook computes ceiling minute estimate', function (): void {
    $shortArticle = new Article();
    $shortArticle->body = 'Short Laravel 13 article with ten words.';
    expect($shortArticle->readingMinutes)->toBe(1);

    $longArticle = new Article();
    $longArticle->body = str_repeat('word ', 650);
    expect($longArticle->readingMinutes)->toBe(4);
});
```

---

## 3. Feature, REST API, RFC 7807 & Resilience Testing

Verify HTTP status codes, typed `AssertableJson` shapes, RFC 7807 `application/problem+json` errors, `X-Request-Id` trace headers, `Idempotency-Key` replay safety, and `429` throttling:

```php
<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Testing\Fluent\AssertableJson;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;
use function Pest\Laravel\postJson;
use function Pest\Laravel\assertDatabaseHas;

test('authenticated user creates an article with strict JSON resource contract', function (): void {
    $author = User::factory()->create();

    actingAs($author)
        ->postJson('/api/v1/articles', [
            'title' => 'Building with Laravel 13',
            'body' => 'Comprehensive guide to Pest 4 and PHP 8.5+ testing.',
            'category_id' => '01JBCDEFGHJKMNPQRSTVWXYZ12',
        ])
        ->assertCreated()
        ->assertHeader('X-Request-Id')
        ->assertJson(fn (AssertableJson $json): AssertableJson => $json
            ->has('data', fn (AssertableJson $data): AssertableJson => $data
                ->where('title', 'Building with Laravel 13')
                ->whereType('id', 'string')
                ->whereType('reading_minutes', 'integer')
                ->missing('internal_notes')
                ->etc()
            )
        );

    assertDatabaseHas('articles', [
        'title' => 'Building with Laravel 13',
        'user_id' => $author->id,
    ]);
});

test('missing resource returns RFC 7807 problem details without stack traces', function (): void {
    config()->set('app.debug', false);

    getJson('/api/v1/articles/01JBCDEFGHJKMNPQRSTVWXYZ99')
        ->assertNotFound()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertHeader('Cache-Control', 'no-store, private')
        ->assertHeader('X-Request-Id')
        ->assertJsonStructure(['type', 'title', 'status', 'detail', 'trace_id'])
        ->assertJsonMissingPath('trace')
        ->assertJsonMissingPath('file');
});

test('Idempotency-Key replays cached 201 response without creating duplicate orders', function (): void {
    $user = User::factory()->create();
    $key = 'idem-order-2026-0001';
    $payload = ['items' => [['product_id' => '01JBCDEFGHJKMNPQRSTVWXYZ12', 'quantity' => 1]]];

    $first = actingAs($user)->withHeader('Idempotency-Key', $key)->postJson('/api/v1/orders', $payload);
    $second = actingAs($user)->withHeader('Idempotency-Key', $key)->postJson('/api/v1/orders', $payload);

    $first->assertCreated();
    $second->assertCreated();
    expect($second->json('data.id'))->toBe($first->json('data.id'));
});
```

---

## 4. Architectural Boundary Enforcement & Presets (`tests/Arch/`)

Combine **Pest's built-in presets** (`php()`, `security()`, `laravel()`, `strict()`) with custom Laravel 13 domain architecture rules so regressions fail CI immediately:

```php
<?php

declare(strict_types=1);

use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\UseEloquentBuilder;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

// 1. Official Pest Presets (PHP hygiene, Security sink bans, Laravel conventions, Strict typing)
arch()->preset()->php();
arch()->preset()->security();
arch()->preset()->laravel();

// 2. Application-Wide Strict Typing
arch('strict types are declared across entire application')
    ->expect('App')
    ->toUseStrictTypes();

// 3. Single-Action Thin Invokable Controllers
arch('controllers are invokable single-action classes')
    ->expect('App\Http\Controllers')
    ->toHaveSuffix('Controller')
    ->toBeInvokable()
    ->not->toUse(['Illuminate\Support\Facades\DB', Builder::class]);

// 4. Domain Actions & Immutable DTOs
arch('actions are final and readonly')
    ->expect('App\Actions')
    ->toBeFinal()
    ->toBeReadonly();

arch('DTOs are final and readonly')
    ->expect('App\Data')
    ->toBeFinal()
    ->toBeReadonly();

// 5. Eloquent Models & Custom Query Builders
arch('models extend Eloquent Model and declare PHP 8 attributes')
    ->expect('App\Models')
    ->toExtend(Model::class)
    ->toHaveAttribute(Table::class)
    ->toHaveAttribute(UseEloquentBuilder::class);

arch('env() is only read inside config files')
    ->expect('env')
    ->not->toBeUsed()
    ->ignoring('config');
```

---

## 5. First-Party Fakes, `Process::fake()`, AI SDK (`Agent::fake()`), MCP & Time Travel

Fake all external I/O, OS subprocesses, AI model invocations, and wall-clock time deterministically:

```php
<?php

declare(strict_types=1);

use App\Ai\Agents\SupportTriageAgent;
use App\Events\OrderPlaced;
use App\Jobs\ProcessOrderPayment;
use App\Models\Subscription;
use App\Models\User;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Queue;
use Laravel\Ai\Prompts\AgentPrompt;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\postJson;

test('order checkout fakes external HTTP, events, queues, and OS processes cleanly', function (): void {
    Event::fake([OrderPlaced::class]);
    Queue::fake([ProcessOrderPayment::class]);
    Mail::fake();
    Process::fake([
        'wkhtmltopdf *' => Process::result(output: 'PDF-OK', exitCode: 0),
    ]);
    Http::fake([
        'api.stripe.com/*' => Http::response(['id' => 'ch_123', 'status' => 'succeeded'], 200),
    ]);

    $user = User::factory()->create();

    actingAs($user)
        ->postJson('/api/v1/orders', [
            'payment_method_id' => 'pm_card_visa',
            'items' => [['product_id' => '01JBCDEFGHJKMNPQRSTVWXYZ12', 'quantity' => 1]],
        ])
        ->assertCreated();

    Event::assertDispatched(OrderPlaced::class);
    Queue::assertPushed(ProcessOrderPayment::class);
    Mail::assertNothingSent();
});

test('AI agent uses Agent::fake() with deterministic structured output', function (): void {
    SupportTriageAgent::fake([
        ['category' => 'billing', 'priority' => 'high', 'summary' => 'Duplicate invoice charge'],
    ])->preventStrayPrompts();

    $response = new SupportTriageAgent()->prompt('I was charged twice for invoice #402.');

    expect($response['category'])->toBe('billing')
        ->and($response['priority'])->toBe('high');

    SupportTriageAgent::assertPrompted(fn (AgentPrompt $prompt): bool => $prompt->contains('invoice #402'));
});

test('subscription expires deterministically after 30 days using time travel', function (): void {
    $this->freezeTime();
    $subscription = Subscription::factory()->active()->create();

    expect($subscription->isExpired())->toBeFalse();

    $this->travel(31)->days();

    expect($subscription->isExpired())->toBeTrue();
});
```

---

## 6. Datasets & Shared Parameterized Test Matrices

Test boundary inputs, pricing tiers, and validation matrices cleanly with inline `with()` or reusable `tests/Datasets/*.php` files:

```php
<?php

declare(strict_types=1);

use App\Services\DiscountCalculator;

use function Pest\Laravel\postJson;

test('invalid email formats fail validation', function (string $invalidEmail): void {
    postJson('/api/v1/auth/register', [
        'name' => 'Test User',
        'email' => $invalidEmail,
        'password' => 'StrongPass#2026!',
    ])->assertUnprocessable()->assertJsonValidationErrors('email');
})->with([
    'missing @' => 'invalid-email.com',
    'missing domain' => 'user@',
    'multiple @' => 'user@@domain.com',
    'spaces' => 'user name@domain.com',
]);

test('order discounts calculate exact integer cents per promo tier', function (string $code, int $subtotalCents, int $expectedCents): void {
    expect(app(DiscountCalculator::class)->apply($code, $subtotalCents))->toBe($expectedCents);
})->with([
    'TIER10 (10% off $100)' => ['TIER10', 10000, 9000],
    'TIER25 (25% off $100)' => ['TIER25', 10000, 7500],
    'TIER50 (50% off $200)' => ['TIER50', 20000, 10000],
]);
```

---

## 7. Full-Stack Frontend Testing: Inertia.js v3, Livewire v3/v4 & Blade

### 7.1 Inertia.js v3 (`v3.11.0` / `inertia-laravel v3.8.0`)
Verify component names, deferred props (`loadDeferredProps()`), one-time flash payloads (`hasFlash()` / `assertInertiaFlash()`), and Precognition headers:

```php
<?php

declare(strict_types=1);

use App\Models\RevenueMetric;
use App\Models\Team;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

use function Pest\Laravel\actingAs;

test('dashboard loads Inertia v3 component and resolves deferred metrics', function (): void {
    $team = Team::factory()->create();
    $user = User::factory()->for($team)->create(['name' => 'Amina Rahman']);
    RevenueMetric::factory()->for($team)->create(['total_cents' => 125_000]);

    actingAs($user)
        ->get('/dashboard')
        ->assertOk()
        ->assertInertia(fn (Assert $page): Assert => $page
            ->component('Dashboard/Index')
            ->where('user.name', 'Amina Rahman')
            ->missing('revenueMetrics')
            ->loadDeferredProps(fn (Assert $reload): Assert => $reload
                ->has('revenueMetrics', 1)
                ->where('revenueMetrics.0.total_cents', 125_000)
            )
        );
});

test('storing a record attaches Inertia v3 flash state', function (): void {
    $user = User::factory()->create();

    actingAs($user)
        ->post('/projects', ['name' => 'Atlas'])
        ->assertRedirect('/projects')
        ->assertInertiaFlash('toast.type', 'success');
});
```

### 7.2 Livewire v3/v4 (`#[Locked]` Security) & Atomic Blade Components

```php
<?php

declare(strict_types=1);

use App\Livewire\Billing\CheckoutForm;
use App\Models\Invoice;
use App\Models\User;
use Livewire\Features\SupportLockedProperties\CannotUpdateLockedPropertyException;
use Livewire\Livewire;

test('Livewire #[Locked] invoiceId cannot be tampered with from the client', function (): void {
    $user = User::factory()->create();
    $invoice = Invoice::factory()->for($user)->create();

    expect(fn () => Livewire::actingAs($user)
        ->test(CheckoutForm::class, ['invoiceId' => $invoice->id])
        ->set('invoiceId', '01JBCDEFGHJKMNPQRSTVWXYZ99')
    )->toThrow(CannotUpdateLockedPropertyException::class);
});

test('Blade alert component renders escaped title without raw HTML injection', function (): void {
    $view = $this->blade(
        '<x-ui.alert :title="$title" />',
        ['title' => '<script>alert(1)</script>'],
    );

    $view->assertDontSee('<script>alert(1)</script>', escape: false)
        ->assertSee('&lt;script&gt;alert(1)&lt;/script&gt;', escape: false);
});
```

---

## 8. Native Browser & End-to-End Testing (Pest v4 / Playwright)

Pest v4 ships first-class Playwright browser testing directly inside PHP tests — covering interactive user journeys, mobile emulation, dark mode, smoke checks (`assertNoSmoke()`), console/JS error guards, and visual regression snapshots:

```php
<?php

declare(strict_types=1);

use App\Models\User;

test('critical public pages pass browser smoke checks without JS or console errors', function (): void {
    visit(['/', '/pricing', '/login'])
        ->assertNoSmoke()
        ->assertNoJavaScriptErrors()
        ->assertNoConsoleLogs();
});

test('authenticated dashboard renders cleanly in mobile dark mode and matches visual baseline', function (): void {
    $user = User::factory()->create();
    $this->actingAs($user);

    visit('/dashboard')
        ->on()->mobile()
        ->inDarkMode()
        ->assertSee('Dashboard')
        ->assertNoJavaScriptErrors()
        ->assertNoConsoleLogs()
        ->assertScreenshotMatches();
});

test('user can sign in via the browser form with real CSRF & session cookies', function (): void {
    $user = User::factory()->create([
        'email' => 'engineer@example.test',
        'password' => 'StrongPass#2026!',
    ]);

    visit('/login')
        ->fill('email', $user->email)
        ->fill('password', 'StrongPass#2026!')
        ->press('Sign in')
        ->assertPathIs('/dashboard')
        ->assertNoSmoke();
});
```

---

## 9. File Upload (`finfo` Magic Bytes) & Cloud Storage Testing

Verify binary magic-byte validation (`finfo`), tenant-scoped SHA-256 deduplication, private disk isolation, and spoofed-extension rejection:

```php
<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\postJson;

test('authenticated user uploads valid PNG into private sharded storage', function (): void {
    Storage::fake('private_s3');

    $user = User::factory()->create();
    $avatar = UploadedFile::fake()->image('avatar.png', width: 400, height: 400)->size(250);

    $response = actingAs($user)
        ->postJson('/api/v1/media', ['file' => $avatar])
        ->assertCreated();

    Storage::disk('private_s3')->assertExists((string) $response->json('data.storage_path'));
});

test('upload rejects executable scripts and spoofed extensions', function (): void {
    Storage::fake('private_s3');

    $user = User::factory()->create();
    $spoofed = UploadedFile::fake()->createWithContent('invoice.pdf', "<?php echo 'not a pdf';");

    actingAs($user)
        ->postJson('/api/v1/media', ['file' => $spoofed])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('file');

    Storage::disk('private_s3')->assertDirectoryEmpty('tenants');
});
```

---

## 10. Console & Artisan CLI Command Testing

Verify interactive prompts, output assertions, `Isolatable` overlap guards, and exit codes:

```php
<?php

declare(strict_types=1);

use App\Models\User;

use function Pest\Laravel\artisan;

test('users:prune prompts for confirmation and deletes only stale inactive records', function (): void {
    User::factory()->count(3)->inactive()->create();
    User::factory()->create();

    artisan('users:prune --days=90')
        ->expectsConfirmation('Are you sure you want to delete 3 inactive users?', 'yes')
        ->expectsOutput('Pruned 3 inactive users successfully.')
        ->assertExitCode(0);

    expect(User::query()->count())->toBe(1);
});
```

---

## 11. Isolated Policy, Gate & Middleware Testing (Including Laravel 13 `PreventRequestForgery`)

Test Policies and middleware directly in isolation, including Laravel 13's `PreventRequestForgery` (`Sec-Fetch-Site` + CSRF token):

```php
<?php

declare(strict_types=1);

use App\Http\Middleware\EnsureEmailIsVerified;
use App\Models\Article;
use App\Models\User;
use App\Policies\ArticlePolicy;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Symfony\Component\HttpKernel\Exception\HttpException;

test('authors can update their own articles but strangers are denied', function (): void {
    $author = User::factory()->create();
    $stranger = User::factory()->create();
    $article = Article::factory()->for($author, 'author')->create();

    $policy = new ArticlePolicy();

    expect($policy->update($author, $article))->toBeTrue()
        ->and($policy->update($stranger, $article))->toBeFalse();
});

test('EnsureEmailIsVerified aborts 403 for unverified users', function (): void {
    $unverifiedUser = User::factory()->unverified()->make();
    $request = Request::create('/api/dashboard', 'GET');
    $request->setUserResolver(static fn (): User => $unverifiedUser);

    expect(fn () => new EnsureEmailIsVerified()->handle($request, static fn () => response('OK')))
        ->toThrow(HttpException::class);
});

test('stateful web routes retain Laravel 13 PreventRequestForgery middleware', function (): void {
    $route = Route::getRoutes()->getByName('profile.update');
    expect($route)->not->toBeNull();

    // Expand route groups (e.g. `web`) and exclusions via the router
    $resolvedMiddleware = app('router')->gatherRouteMiddleware($route);

    expect($resolvedMiddleware)->toContain(PreventRequestForgery::class);
});
```

---

## 12. Deep Queue Job, Query Budget (`expectsDatabaseQueryCount`) & Concurrency Lock Testing

Freeze SQL query counts against N+1 regressions, test job failure callbacks, and verify atomic locks:

```php
<?php

declare(strict_types=1);

use App\Jobs\ProcessOrderPayment;
use App\Models\Inventory;
use App\Models\Order;
use App\Models\Post;
use App\Models\User;
use App\Services\InventoryReservationService;
use Illuminate\Support\Facades\Cache;
use RuntimeException;

test('posts index stays within a strict 2-query eager-loaded budget', function (): void {
    Post::factory()->count(10)->for(User::factory())->create();

    $this->expectsDatabaseQueryCount(2);

    $posts = Post::query()->with('user')->get();
    expect($posts->pluck('user.name'))->toHaveCount(10);
});

test('ProcessOrderPayment records failure state in failed() callback', function (): void {
    $order = Order::factory()->pending()->create();
    $job = new ProcessOrderPayment($order);

    $job->failed(new RuntimeException('Gateway timeout'));

    expect($order->fresh())
        ->status->value->toBe('payment_failed')
        ->failure_reason->toBe('Gateway timeout');
});

test('atomic cache lock prevents concurrent inventory double-booking', function (): void {
    $inventory = Inventory::factory()->create(['stock' => 1]);
    $service = app(InventoryReservationService::class);

    $lock = Cache::lock("inventory:reserve:{$inventory->id}", 10);
    expect($lock->get())->toBeTrue();

    expect($service->reserve($inventory->id, quantity: 1))->toBeFalse();

    $lock->release();

    expect($service->reserve($inventory->id, quantity: 1))->toBeTrue();
});
```

---

## 13. Snapshot Testing & Tenant-Filtered Vector Similarity Testing

```php
<?php

declare(strict_types=1);

use App\Actions\Reporting\GenerateTaxReportAction;
use App\Models\Document;
use App\Models\Order;
use App\Models\Tenant;

test('annual tax report matches verified snapshot', function (): void {
    Order::factory()->count(5)->create(['created_at' => '2026-05-15']);

    $report = app(GenerateTaxReportAction::class)->execute(year: 2026);

    expect($report->toArray())->toMatchSnapshot();
});

test('whereVectorSimilarTo always isolates results by tenant_id pre-filter', function (): void {
    $tenantA = Tenant::factory()->create();
    $tenantB = Tenant::factory()->create();

    $docA = Document::factory()->for($tenantA)->create(['embedding' => [0.92, 0.88, 0.12, 0.05]]);
    Document::factory()->for($tenantB)->create(['embedding' => [0.99, 0.99, 0.01, 0.01]]);

    $results = Document::query()
        ->where('tenant_id', $tenantA->id)
        ->whereVectorSimilarTo('embedding', [0.90, 0.85, 0.10, 0.02], minSimilarity: 0.80)
        ->get();

    expect($results)->toHaveCount(1)
        ->and($results->first()?->id)->toBe($docA->id);
});
```

---

## 14. Native Pest Mutation Testing (`--mutate`, `covers()`, `mutates()`)

Line coverage proves code *executed*; **Pest's built-in Mutation Testing** mutates operators, conditions, and return values to prove your assertions actually *catch defects*:

```php
<?php

declare(strict_types=1);

use App\Services\Pricing\InvoiceTaxCalculator;

covers(InvoiceTaxCalculator::class); // or mutates(InvoiceTaxCalculator::class)

test('calculates rounded tax cents accurately at zero and positive boundaries', function (): void {
    $calculator = new InvoiceTaxCalculator();

    expect($calculator->taxCents(subtotalCents: 10000, rateBps: 750))->toBe(750)
        ->and($calculator->taxCents(subtotalCents: 0, rateBps: 750))->toBe(0);
});
```

```bash
# Run built-in Pest Mutation Testing in parallel on covered domain logic
./vendor/bin/pest --mutate --parallel --covered-only --min=80

# Target specific domain folders cleanly
./vendor/bin/pest --mutate --path=app/Actions,app/Services --parallel --min=85
```

---

## 15. Performance & Stress Testing (`pestphp/pest-plugin-stressless`)

Run k6-powered load & latency SLA regression checks against **authorized local or staging environments only** (never third-party hosts):

```php
<?php

declare(strict_types=1);

use function Pest\Stressless\stress;

test('local health endpoint sustains 20 concurrent clients under 100ms median latency', function (): void {
    $result = stress('http://127.0.0.1:8000/api/v1/health')
        ->concurrently(20)
        ->for(10)->seconds();

    $requests = $result->requests;

    expect($requests->failed->count)->toBe(0)
        ->and($requests->duration->med)->toBeLessThan(100.0)
        ->and($requests->duration->p95)->toBeLessThan(250.0);
})->group('stress');
```

---

## 16. Defensive Security Regression Testing & Sharded CI Quality Gates

Pair Pest's full suite with the bundled **19-Point Defensive Security Regression Suite** (`docs/testing/security-testing-and-verification.md` & `skills/laravel-security-guard/references/pest-security-tests.md`), static security scanning, and sharded CI gates:

```bash
# 1. Parallel test suite + exact code coverage minimum
./vendor/bin/pest --parallel --coverage --min=85

# 2. Enforce 100% strict PHP type coverage
./vendor/bin/pest --type-coverage --min=100

# 3. Run dedicated Architecture & 19-Point Defensive Security Regression suites
./vendor/bin/pest tests/Arch tests/Security

# 4. Native Mutation Testing on critical business/security classes
./vendor/bin/pest --mutate --parallel --covered-only --min=80

# 5. Distributed CI matrix sharding (4 parallel runners)
./vendor/bin/pest --parallel --shard=1/4

# 6. Re-run only previously failed tests & profile slowest tests
./vendor/bin/pest --retry
./vendor/bin/pest --profile

# 7. Bundled 19-Point Static Security Scanner + Supply-Chain CVE Gate
node ~/.gemini/config/plugins/laravel/skills/laravel-security-guard/scripts/laravel-security-scan.mjs . --fail-on-high
composer audit --abandoned=fail
```
