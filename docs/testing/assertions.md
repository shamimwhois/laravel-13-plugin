# Laravel 13 & Pest 4 / Pest 3 Assertions Master Encyclopedia

> **Document**: `docs/testing/assertions.md`  
> **Framework**: Pest 4 / Pest 3 & Laravel 13 (PHP 8.5+ / 8.6+)  
> **Scope**: Complete reference catalog for Expectations, HTTP/RFC 7807, Fluent `AssertableJson`, Security Headers & Cookies, Inertia.js v3, Livewire v3/v4, Pest v4 Browser (Playwright), Stressless Load Metrics, Database, First-Party Fakes (`Process`, `Agent::fake()`), Auth, and Artisan CLI assertions.

---

## 1. Pest Expectation API (`expect($value)`)

### A. Value, Type & Nullability
```php
expect($value)->toBe(10);                    // Strict equality (===)
expect($value)->toEqual('10');               // Loose equality (==)
expect($value)->toBeTrue();                  // Exactly true
expect($value)->toBeFalse();                 // Exactly false
expect($value)->toBeTruthy();                // Truthy evaluation
expect($value)->toBeFalsy();                 // Falsy evaluation
expect($value)->toBeNull();                  // Exactly null
expect($value)->not->toBeNull();             // Not null
expect($value)->toBeEmpty();                 // Empty array, string, or collection
expect($value)->toBeInstanceOf(Order::class);// Matches class or interface
expect($value)->toBeString();                // String primitive
expect($value)->toBeInt();                   // Integer primitive
expect($value)->toBeArray();                 // Array
```

### B. Numbers, Ranges & Strings
```php
expect($total)->toBeGreaterThan(0);
expect($total)->toBeGreaterThanOrEqual(100);
expect($total)->toBeLessThan(1000);
expect($total)->toBeLessThanOrEqual(500);
expect($discount)->toBeBetween(5, 25);

expect($slug)->toStartWith('article-');
expect($slug)->toEndWith('-v1');
expect($body)->toContain('Laravel 13', 'PHP 8.5');
expect($email)->toMatch('/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i');
expect($content)->toHaveLength(250);
```

### C. Arrays, Collections, Objects, Exceptions & Snapshots
```php
expect($items)->toHaveCount(3);
expect($user)->toHaveProperty('status', 'active');
expect($user)->toHaveProperties(['name', 'email']);
expect($array)->toHaveKey('total_cents', 5000);
expect($array)->toHaveKeys(['id', 'title', 'slug']);
expect($collection)->toContain($specificModel);
expect($payload)->toMatchArray(['status' => 'pending', 'currency' => 'USD']);
expect($report->toArray())->toMatchSnapshot();

expect(fn () => $action->execute())
    ->toThrow(DomainException::class, 'Insufficient funds.');

expect($order)
    ->toBeInstanceOf(Order::class)
    ->status->value->toBe('processing')
    ->and($order->items)
        ->toHaveCount(2)
        ->not->toBeEmpty();
```

---

## 2. HTTP, REST API, RFC 7807 & Security Header Assertions

### A. HTTP Status Codes
| Assertion | Status Code | HTTP Meaning |
| :--- | :--- | :--- |
| `assertOk()` | 200 | OK |
| `assertCreated()` | 201 | Resource Created |
| `assertAccepted()` | 202 | Accepted for Background Processing |
| `assertNoContent()` | 204 | No Content (e.g. `DELETE`) |
| `assertBadRequest()` | 400 | Bad Request |
| `assertUnauthorized()` | 401 | Unauthenticated / Invalid Token |
| `assertForbidden()` | 403 | Authenticated, but Unauthorized (Policy/Gate denied) |
| `assertNotFound()` | 404 | Resource Missing (or Tenant-Scoped Concealment) |
| `assertMethodNotAllowed()` | 405 | Wrong HTTP Verb |
| `assertUnprocessable()` | 422 | Form Request Validation Failed |
| `assertTooManyRequests()` | 429 | Rate Limit Throttled |
| `assertServerError()` | 500 | Unhandled Exception |
| `assertStatus(int $code)` | Any | Exact custom status (e.g. `419`, `426`, `503`) |
| `assertSuccessful()` | 2xx | Any `200`–`299` success code |

### B. Fluent `AssertableJson`, Paths & RFC 7807 Problem Details
```php
use Illuminate\Testing\Fluent\AssertableJson;

$response->assertJson(fn (AssertableJson $json): AssertableJson => $json
    ->has('data', fn (AssertableJson $data): AssertableJson => $data
        ->where('status', 'pending')
        ->whereType('total_cents', 'integer')
        ->missing('password')
        ->missing('secret_token')
        ->etc()
    )
);

$response->assertJsonPath('data.items.0.sku', 'PROD-100');
$response->assertJsonPath('data.total_cents', fn (int $val): bool => $val >= 2500);
$response->assertJsonCount(5, 'data.items');
$response->assertJsonValidationErrors(['email', 'password']);
$response->assertJsonMissingValidationErrors(['username']);

// RFC 7807 Problem Details & Zero Stack-Trace Exposure
$errorResponse->assertHeader('Content-Type', 'application/problem+json')
    ->assertHeader('X-Request-Id')
    ->assertHeader('Cache-Control', 'no-store, private')
    ->assertJsonStructure(['type', 'title', 'status', 'detail', 'trace_id'])
    ->assertJsonMissingPath('trace')
    ->assertJsonMissingPath('file');
```

### C. Security Headers, Cookies, Redirects & Session
```php
$response->assertHeader('X-Frame-Options', 'DENY')
    ->assertHeader('X-Content-Type-Options', 'nosniff')
    ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    ->assertHeaderMissing('X-Powered-By')
    ->assertHeaderMissing('X-Debug-Token');

expect((string) $response->headers->get('Content-Security-Policy'))
    ->toContain("frame-ancestors 'none'");

$response->assertCookie('laravel_session');
$response->assertCookieExpired('remember_token');

$response->assertRedirect('/login');
$response->assertRedirectToRoute('admin.dashboard.index');
$response->assertSessionHas('status', 'Profile updated!');
$response->assertSessionHasErrors(['email']);
$response->assertSessionMissing('otp_secret');
```

---

## 3. Inertia.js v3, Livewire v3/v4 & Blade Assertions

### A. Inertia.js v3 (`v3.11.0` / `inertia-laravel v3.8.0`)
```php
use Inertia\Testing\AssertableInertia as Assert;

$response->assertInertia(fn (Assert $page): Assert => $page
    ->component('Orders/Index')
    ->has('orders.data', 10)
    ->where('filters.status', 'paid')
    ->missing('heavyAnalytics') // Deferred prop excluded from initial payload
    ->loadDeferredProps(fn (Assert $reload): Assert => $reload
        ->has('heavyAnalytics')
    )
    ->hasFlash('toast.type', 'success')
);

$redirectResponse->assertInertiaFlash('toast.message', 'Order archived.');
```

### B. Livewire v3/v4 & Blade Components
```php
use App\Livewire\Settings\ProfileForm;
use Livewire\Livewire;

Livewire::actingAs($user)
    ->test(ProfileForm::class)
    ->set('name', 'Nadia Karim')
    ->call('save')
    ->assertHasNoErrors()
    ->assertSet('saved', true)
    ->assertDispatched('profile-updated');

$this->blade('<x-ui.badge :label="$label" />', ['label' => 'Verified'])
    ->assertSee('Verified')
    ->assertDontSee('<script>', escape: false);
```

---

## 4. Native Browser (Pest v4 / Playwright) & Stressless Assertions

### A. Pest v4 Browser Testing
```php
visit('/dashboard')
    ->on()->mobile()
    ->inDarkMode()
    ->assertPathIs('/dashboard')
    ->assertSee('Overview')
    ->assertDontSee('Fatal error')
    ->assertNoSmoke()
    ->assertNoJavaScriptErrors()
    ->assertNoConsoleLogs()
    ->assertScreenshotMatches();
```

### B. Stressless Load & Latency Assertions (`pestphp/pest-plugin-stressless`)
```php
use function Pest\Stressless\stress;

$result = stress('http://127.0.0.1:8000/api/v1/health')
    ->concurrently(20)
    ->for(10)->seconds();

expect($result->requests->failed->count)->toBe(0)
    ->and($result->requests->duration->med)->toBeLessThan(100.0)
    ->and($result->requests->duration->p95)->toBeLessThan(250.0);
```

---

## 5. Database Assertions & Query Budget

```php
use function Pest\Laravel\assertDatabaseCount;
use function Pest\Laravel\assertDatabaseEmpty;
use function Pest\Laravel\assertDatabaseHas;
use function Pest\Laravel\assertDatabaseMissing;
use function Pest\Laravel\assertModelExists;
use function Pest\Laravel\assertModelMissing;
use function Pest\Laravel\assertNotSoftDeleted;
use function Pest\Laravel\assertSoftDeleted;

$this->expectsDatabaseQueryCount(2);

assertDatabaseHas('orders', ['id' => $order->id, 'status' => 'completed']);
assertDatabaseMissing('users', ['email' => 'deleted@example.com']);
assertDatabaseCount('articles', 10);
assertDatabaseEmpty('audit_logs');
assertSoftDeleted($article);
assertNotSoftDeleted($user);
assertModelExists($order);
assertModelMissing($temporaryModel);
```

---

## 6. First-Party Fakes (`Event`, `Queue`, `Mail`, `Notification`, `Storage`, `Http`, `Process`, `Agent`)

```php
use App\Ai\Agents\SupportTriageAgent;
use App\Events\OrderPlaced;
use App\Jobs\SendEmailJob;
use App\Mail\OrderInvoiceMail;
use App\Notifications\InvoicePaidNotification;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Process\PendingProcess;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Laravel\Ai\Prompts\AgentPrompt;

// Events
Event::fake([OrderPlaced::class]);
Event::assertDispatched(OrderPlaced::class, fn (OrderPlaced $e): bool => $e->order->id === $order->id);
Event::assertDispatchedTimes(OrderPlaced::class, 1);

// Queues (fake every job class asserted positively or negatively)
Queue::fake([SendEmailJob::class, DeleteAccountJob::class]);
Queue::assertPushedOn('high-priority', SendEmailJob::class);
Queue::assertNotPushed(DeleteAccountJob::class);

// Mail & Notifications
Mail::fake();
Mail::assertQueued(OrderInvoiceMail::class);
Notification::fake();
Notification::assertSentTo($user, InvoicePaidNotification::class);

// Storage
Storage::fake('private_s3');
Storage::disk('private_s3')->assertExists("tenants/{$tenantId}/a4/f9/{$hash}.pdf");
Storage::disk('private_s3')->assertMissing('public/secret.env');

// Outbound HTTP
Http::fake(['api.stripe.com/*' => Http::response(['id' => 'ch_123'], 200)]);
Http::assertSent(fn (HttpClientRequest $req): bool => $req->hasHeader('Authorization'));
Http::assertSentCount(1);

// OS Subprocesses (Command Injection Guard: verify array invocation)
Process::fake();
Process::assertRan(fn (PendingProcess $proc): bool => is_array($proc->command) && $proc->command[0] === 'gs');

// First-Party Laravel AI SDK (`laravel/ai`)
SupportTriageAgent::fake([['priority' => 'high']])->preventStrayPrompts();
SupportTriageAgent::assertPrompted(fn (AgentPrompt $prompt): bool => $prompt->contains('refund'));
```

---

## 7. Authentication & Artisan CLI Assertions

```php
use function Pest\Laravel\artisan;
use function Pest\Laravel\assertAuthenticated;
use function Pest\Laravel\assertAuthenticatedAs;
use function Pest\Laravel\assertGuest;

assertAuthenticated();
assertAuthenticatedAs($user);
assertAuthenticatedAs($user, 'sanctum');
assertGuest();

artisan('cache:clear')
    ->expectsOutput('Application cache cleared successfully.')
    ->doesntExpectOutput('Error:')
    ->assertSuccessful();

artisan('migrate:status')
    ->expectsTable(['Ran?', 'Migration'], [
        ['Yes', '2026_01_01_000000_create_users_table'],
    ])
    ->assertExitCode(0);
```
