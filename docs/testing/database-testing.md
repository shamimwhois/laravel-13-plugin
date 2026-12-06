# Laravel 13 & Pest 4 / Pest 3 Database Testing Master Guide

> **Document**: `docs/testing/database-testing.md`  
> **Framework**: Pest 4 / Pest 3 & Laravel 13 (PHP 8.5+ / 8.6+)  
> **Scope**: `LazilyRefreshDatabase`, Factory Optimization (`recycle()`), N+1 Prevention (`Model::preventLazyLoading()` & `expectsDatabaseQueryCount()`), Transaction Rollback & `DB::afterCommit()`, Pessimistic Locks, MySQL 8.4 Unique & Tenant Isolation Verification, Keyset Cursor Pagination Determinism, `MassPrunable` Testing, and Migration Reversibility.

---

## 1. Test Database Configuration & Refresh Strategies

### A. Environment Configuration (`phpunit.xml`)
Match your production database engine (MySQL 8.4 LTS or PostgreSQL) in CI whenever testing engine-specific features (MySQL `ALGORITHM=INSTANT`/`INPLACE`, virtual generated columns, `RANGE COLUMNS` partitions, `pgvector` HNSW, or partial unique indexes):

```xml
<php>
    <env name="APP_ENV" value="testing"/>
    <env name="APP_DEBUG" value="false"/>
    <env name="BCRYPT_ROUNDS" value="4"/>
    <env name="CACHE_STORE" value="array"/>
    <env name="QUEUE_CONNECTION" value="sync"/>
    <env name="SESSION_DRIVER" value="array"/>

    <!-- Fast in-memory SQLite for unit-heavy local runs -->
    <env name="DB_CONNECTION" value="sqlite"/>
    <env name="DB_DATABASE" value=":memory:"/>

    <!-- Dedicated MySQL 8.4 LTS or PostgreSQL test DB in CI for engine parity -->
    <!-- <env name="DB_CONNECTION" value="mysql"/> -->
    <!-- <env name="DB_DATABASE" value="laravel_testing"/> -->
</php>
```

### B. Choosing the Right Refresh Strategy

| Trait | How It Works | Performance | Recommended Fit |
| :--- | :--- | :--- | :--- |
| **`LazilyRefreshDatabase`** | Migrates on first SQL query in a file, then wraps each test in a transaction. | **Fastest (Default)** | **Standard default** for 95% of Pest Feature/Security suites. |
| `RefreshDatabase` | Migrates before test class execution, rolls back per test. | Moderate | When schema must exist before non-Eloquent DB checks. |
| `DatabaseTransactions` | Wraps each test in `BEGIN ... ROLLBACK` without running migrations. | Fast | Pre-migrated persistent test databases. |
| `DatabaseMigrations` | Drops and runs every migration fresh per test. | Slowest | Dedicated migration `up()` / `down()` reversibility tests and DDL tests that implicitly commit in MySQL. |

> **MySQL DDL Caveat**: In MySQL 8.4, `ALTER TABLE` / `CREATE TABLE` causes an implicit commit, which breaks transaction-wrapped `LazilyRefreshDatabase`. Place tests that run DDL migrations directly in a separate file using `DatabaseMigrations`.

---

## 2. Model Factories & Relationship Optimization (`recycle()`)

```php
<?php

declare(strict_types=1);

use App\Models\Article;
use App\Models\Order;
use App\Models\Tag;
use App\Models\Tenant;
use App\Models\User;

// create() persists; make() stays in-memory; raw() returns attribute array
$persisted = User::factory()->admin()->verified()->create();
$inMemory = User::factory()->make();
$attributes = User::factory()->raw();

// recycle() reuses ONE tenant & user across 10 orders instead of inserting 20 extra parent rows
$tenant = Tenant::factory()->create();
$customer = User::factory()->for($tenant)->create();
$orders = Order::factory()->count(10)->recycle([$tenant, $customer])->create();

// Sequences & pivot attachments
$articles = Article::factory()
    ->count(2)
    ->sequence(['status' => 'draft'], ['status' => 'published'])
    ->hasAttached(Tag::factory()->count(2), ['created_by' => $customer->id])
    ->create();
```

---

## 3. N+1 Prevention & Exact Query Budgets (`expectsDatabaseQueryCount`)

Enable `Model::preventLazyLoading()` globally in `tests/Pest.php`, and freeze critical endpoints with Laravel's built-in `expectsDatabaseQueryCount()` (from `InteractsWithDatabase`):

```php
<?php

declare(strict_types=1);

use App\Models\Order;
use App\Models\OrderItem;
use App\Models\User;
use Illuminate\Database\LazyLoadingViolationException;

test('orders index runs in a strict 2-query eager-loaded budget', function (): void {
    $user = User::factory()->create();
    Order::factory()
        ->count(5)
        ->for($user)
        ->has(OrderItem::factory()->count(3), 'items')
        ->create();

    $this->expectsDatabaseQueryCount(2);

    $orders = Order::query()->with('items')->get();

    expect($orders->sum(fn (Order $o): int => $o->items->count()))->toBe(15);
});

test('un-eager-loaded relationship throws LazyLoadingViolationException in tests', function (): void {
    Order::preventLazyLoading(true);
    Order::factory()->count(2)->create();

    // Hydrate a multi-record collection so Eloquent sets preventsLazyLoading on persisted models
    $order = Order::query()->get()->firstOrFail();

    expect(fn () => $order->items)->toThrow(LazyLoadingViolationException::class);
});
```

---

## 4. Transaction Rollback, `DB::afterCommit()` & Pessimistic Locks

Verify that failed transactions roll back completely AND that `DB::afterCommit()` callbacks never fire when a transaction aborts:

```php
<?php

declare(strict_types=1);

use App\Actions\Orders\CreateOrderAction;
use App\Data\CreateOrderData;
use App\Events\OrderPlaced;
use App\Models\Account;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Throwable;

use function Pest\Laravel\assertDatabaseEmpty;

test('CreateOrderAction rolls back all rows and skips afterCommit events on failure', function (): void {
    Event::fake([OrderPlaced::class]);
    $user = User::factory()->create();

    $dto = new CreateOrderData(
        items: [
            ['product_id' => '01JBCDEFGHJKMNPQRSTVWXYZ12', 'quantity' => 1, 'unit_price_cents' => 1000],
            ['product_id' => 'INVALID_PRODUCT', 'quantity' => 0, 'unit_price_cents' => -500],
        ],
    );

    expect(fn () => app(CreateOrderAction::class)->execute($user, $dto))
        ->toThrow(Throwable::class);

    assertDatabaseEmpty('orders');
    assertDatabaseEmpty('order_items');
    Event::assertNotDispatched(OrderPlaced::class);
});

test('pessimistic row lock updates account balance atomically', function (): void {
    $account = Account::factory()->create(['balance_cents' => 100_000]);

    DB::transaction(attempts: 3, callback: static function () use ($account): void {
        $locked = Account::query()
            ->where('id', $account->id)
            ->lockForUpdate()
            ->firstOrFail();

        $locked->balance_cents -= 80_000;
        $locked->save();
    });

    expect($account->fresh()?->balance_cents)->toBe(20_000);
});
```

---

## 5. Multi-Tenant Isolation, Soft-Delete Uniqueness & Keyset Pagination Tests

Verify database invariants from `docs/architecture/database-schema-design-and-indexing.md`:

```php
<?php

declare(strict_types=1);

use App\Models\Order;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

test('tenant-scoped soft-delete unique constraint blocks active duplicates but allows re-registration after soft delete', function (): void {
    $tenant = Tenant::factory()->create();
    $first = User::factory()->for($tenant)->create(['email' => 'ops@acme.test']);

    // Wrap in a nested savepoint transaction so PostgreSQL rolls back the aborted statement cleanly under LazilyRefreshDatabase
    expect(fn () => DB::transaction(static fn () => User::factory()->for($tenant)->create(['email' => 'ops@acme.test'])))
        ->toThrow(UniqueConstraintViolationException::class);

    // Soft-deleting frees the unique active slot (PostgreSQL partial index or MySQL virtual active_flag)
    $first->delete();

    $recreated = User::factory()->for($tenant)->create(['email' => 'ops@acme.test']);
    expect($recreated->id)->not->toBe($first->id);
});

test('keyset cursor pagination walks deterministic ordered pages without drift or duplicates', function (): void {
    $tenant = Tenant::factory()->create();
    Order::factory()->count(25)->for($tenant)->create();

    $page1 = Order::query()->where('tenant_id', $tenant->id)->orderByDesc('id')->cursorPaginate(10);
    $page2 = Order::query()->where('tenant_id', $tenant->id)->orderByDesc('id')->cursorPaginate(10, cursor: $page1->nextCursor());

    expect($page1->items())->toHaveCount(10)
        ->and($page2->items())->toHaveCount(10)
        ->and(array_intersect($page1->pluck('id')->all(), $page2->pluck('id')->all()))->toBeEmpty();
});
```

---

## 6. `MassPrunable` Cleanup & Migration Reversibility Testing

```php
<?php

declare(strict_types=1);

use App\Models\OutboxEvent;

use function Pest\Laravel\artisan;
use function Pest\Laravel\assertDatabaseHas;
use function Pest\Laravel\assertDatabaseMissing;

test('model:prune removes only old published outbox events while preserving unpublished rows', function (): void {
    $oldPublished = OutboxEvent::factory()->create([
        'published_at' => now()->subDays(5),
        'created_at' => now()->subDays(5),
    ]);
    $oldUnpublished = OutboxEvent::factory()->create([
        'published_at' => null,
        'created_at' => now()->subDays(5),
    ]);
    $recentPublished = OutboxEvent::factory()->create([
        'published_at' => now()->subHours(6),
        'created_at' => now()->subHours(6),
    ]);

    artisan('model:prune', ['--model' => [OutboxEvent::class]])->assertSuccessful();

    assertDatabaseMissing('outbox_events', ['id' => $oldPublished->id]);
    assertDatabaseHas('outbox_events', ['id' => $oldUnpublished->id]);
    assertDatabaseHas('outbox_events', ['id' => $recentPublished->id]);
});

test('latest migration batch rolls back and re-applies cleanly', function (): void {
    artisan('migrate:rollback --step=1')->assertSuccessful();
    artisan('migrate')->assertSuccessful();
});
```
