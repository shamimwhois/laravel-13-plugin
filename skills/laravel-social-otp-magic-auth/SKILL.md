---
name: laravel-social-otp-magic-auth
description: "Zero-trust multi-method authentication blueprint for Laravel 13 (PHP 8.5/8.6 + Socialite) and Official Laravel for Rust (laravel-rust 0.4+): Google OIDC & GitHub OAuth 2.0 with dynamic AES-256-GCM Admin credentials, Pre-Account-Takeover (Pre-ATO) verified-email password rotation, unbiased CSPRNG 6-digit Gmail/Email OTP with constant-time HMAC lockout, scanner-safe two-step Magic Links (GET read-only + POST atomic consumption with Referrer-Policy: no-referrer), and React/Inertia v3 Login + Modal UX."
license: MIT
metadata:
  author: shamimwhois
  version: "5.1.0"
  category: security-testing
---

# Laravel Social Login (Google & GitHub), Gmail/Email OTP & Scanner-Safe Magic Link

Complete production blueprint for multi-method authentication across **Laravel 13 (PHP 8.5 / 8.6)**, **Official Laravel for Rust (`laravel-rust 0.4+`)**, and **Inertia.js v3 + React 19 / Vue 3** frontends. See the companion master guide: [`docs/architecture/social-oauth-otp-and-magic-link-auth.md`](../../docs/architecture/social-oauth-otp-and-magic-link-auth.md).

---

## 1. Non-Negotiable Zero-Trust Auth Invariants

1. **Multi-Provider Social Linkage (`user_social_accounts`)**: Never cram OAuth into a single `users.provider` column when users need BOTH Google and GitHub linked to one account. Enforce `UNIQUE(provider, provider_user_id)` and `UNIQUE(user_id, provider)`.
2. **Pre-Account-Takeover (Pre-ATO) Defense**:
   - Look up `(provider, provider_user_id)` FIRST (survives email changes at Google/GitHub).
   - ONLY match an existing user by email when the provider explicitly confirms email verification (`email_verified === true` on Google OIDC; verified primary email on GitHub `/user/emails`).
   - If the matched local `users` row has `email_verified_at === null`, immediately **rotate `password` to a fresh 48-byte CSPRNG hash**, clear `remember_token`, and set `email_verified_at = now()` so an attacker who pre-registered that email cannot log in afterward.
3. **Unbiased CSPRNG 6-Digit Gmail/Email OTP**:
   - Generate codes using `random_int(0, 999_999)` (PHP) or rejection-sampled `getrandom` (Rust) — zero modulo bias.
   - Store ONLY a domain-separated peppered `HMAC-SHA256(APP_KEY, "otp_v1:" . $challengeId . "|" . $email . "|" . $code)` — NEVER store plaintext OTPs in the database.
   - Verify with `hash_equals()` / `subtle::ConstantTimeEq`, enforce `max_attempts <= 5` lockout, invalidate prior unconsumed OTPs on resend, and consume atomically via conditional `UPDATE ... SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL AND expires_at > ?`.
4. **Scanner-Safe Two-Step Magic Links**:
   - Corporate email scanners (SafeLinks, Proofpoint, Gmail URL pre-fetchers) fire automated `HEAD`/`GET` requests at emailed links.
   - Generate Split **Selector (16B hex) + Verifier (32B base64url, 256-bit entropy)**; store ONLY `selector` + `HMAC-SHA256(verifier)`.
   - `GET /auth/magic/verify?s={selector}&t={verifier}` MUST be **strictly read-only** (never consumes!), emit `Referrer-Policy: no-referrer` and `Cache-Control: private, no-store`, and render a 1-click confirmation screen posting to `POST /auth/magic/consume` (with CSRF + `Sec-Fetch-Site: same-origin`) that atomically burns the link.
5. **Dynamic Admin-Encrypted OAuth Vault**:
   - Encrypt `google_client_secret` and `github_client_secret` at rest (Laravel `Crypt::encryptString` or AES-256-GCM), expose only masked hints (`GOCS••••2026`) in Admin APIs, redact secret keys from activity logs, and support transparent `.env` fallback.

---

## 2. Database Schema (Laravel 13 Anonymous Migration)

```php
<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('auth_provider_settings', function (Blueprint $table): void {
            $table->id();
            $table->string('singleton_key', 24)->unique();
            $table->boolean('google_enabled')->default(false);
            $table->string('google_client_id', 240)->default('');
            $table->text('google_client_secret_enc')->nullable();
            $table->string('google_client_secret_hint', 32)->nullable();
            $table->string('google_allowed_domain', 120)->nullable();
            $table->boolean('github_enabled')->default(false);
            $table->string('github_client_id', 240)->default('');
            $table->text('github_client_secret_enc')->nullable();
            $table->string('github_client_secret_hint', 32)->nullable();
            $table->boolean('email_otp_enabled')->default(true);
            $table->boolean('magic_link_enabled')->default(true);
            $table->boolean('gmail_only_otp')->default(false);
            $table->boolean('allow_social_signup')->default(true);
            $table->unsignedTinyInteger('otp_ttl_minutes')->default(10);
            $table->unsignedTinyInteger('magic_link_ttl_minutes')->default(15);
            $table->unsignedTinyInteger('otp_max_attempts')->default(5);
            $table->timestamps();
        });

        Schema::create('user_social_accounts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('provider', 24);
            $table->string('provider_user_id', 191);
            $table->string('provider_email', 191)->nullable();
            $table->string('provider_name', 160)->nullable();
            $table->string('avatar_url', 500)->nullable();
            $table->boolean('email_verified')->default(false);
            $table->timestamp('last_used_at')->nullable();
            $table->timestamps();

            $table->unique(['provider', 'provider_user_id']);
            $table->unique(['user_id', 'provider']);
        });

        Schema::create('auth_passwordless_challenges', function (Blueprint $table): void {
            $table->id();
            $table->ulid('challenge_id')->unique();
            $table->string('email', 191);
            $table->string('kind', 16); // otp | magic
            $table->string('otp_hash', 128)->nullable();
            $table->string('magic_selector', 64)->nullable()->unique();
            $table->string('magic_verifier_hash', 128)->nullable();
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->unsignedTinyInteger('max_attempts')->default(5);
            $table->string('request_ip', 64)->default('');
            $table->timestamp('expires_at');
            $table->timestamp('consumed_at')->nullable();
            $table->timestamps();

            $table->index(['email', 'kind', 'consumed_at']);
            $table->index('expires_at');
        });
    }
};
```

---

## 3. Laravel 13 (PHP 8.6+) Implementation Pattern

### Pre-ATO Safe OAuth Resolution Action

```php
<?php

declare(strict_types=1);

namespace App\Actions\Auth;

use App\Models\User;
use App\Models\UserSocialAccount;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Socialite\Contracts\User as SocialiteUser;
use RuntimeException;

final readonly class ResolveSocialUserAction
{
    public function execute(string $provider, SocialiteUser $profile, ?string $allowedGoogleDomain = null): User
    {
        $providerId = (string) $profile->getId();
        $raw = method_exists($profile, 'getRaw') ? (array) $profile->getRaw() : [];
        $emailVerified = match ($provider) {
            'google' => (bool) ($raw['email_verified'] ?? false),
            'github' => (bool) ($raw['verified_primary_email'] ?? false),
            default => false,
        };

        if ($provider === 'google' && $allowedGoogleDomain !== null && $allowedGoogleDomain !== '') {
            $hd = strtolower((string) ($raw['hd'] ?? ''));
            if ($hd !== strtolower($allowedGoogleDomain)) {
                throw new RuntimeException("Google sign-in is restricted to @{$allowedGoogleDomain}.");
            }
        }

        return DB::transaction(function () use ($provider, $providerId, $profile, $emailVerified): User {
            $linked = UserSocialAccount::query()
                ->where('provider', $provider)
                ->where('provider_user_id', $providerId)
                ->first();

            if ($linked !== null) {
                $linked->forceFill(['last_used_at' => now()])->save();

                return $linked->user()->firstOrFail();
            }

            $email = strtolower(trim((string) $profile->getEmail()));
            if (! $emailVerified || $email === '') {
                throw new RuntimeException('Provider did not return a verified email address.');
            }

            $user = User::query()->where('email', $email)->lockForUpdate()->first();
            if ($user !== null) {
                if ($user->email_verified_at === null) {
                    // Pre-ATO Defense: rotate unverified squatted password before linking
                    $user->forceFill([
                        'password' => Hash::make(Str::random(48)),
                        'remember_token' => null,
                        'email_verified_at' => now(),
                    ])->save();
                }
            } else {
                $user = User::query()->create([
                    'name' => trim((string) ($profile->getName() ?: Str::before($email, '@'))),
                    'email' => $email,
                    'password' => Hash::make(Str::random(48)),
                ]);
                $user->forceFill(['email_verified_at' => now()])->save();
            }

            UserSocialAccount::query()->firstOrCreate(
                ['user_id' => $user->id, 'provider' => $provider],
                [
                    'provider_user_id' => $providerId,
                    'provider_email' => $email,
                    'provider_name' => $profile->getName(),
                    'email_verified' => true,
                    'last_used_at' => now(),
                ],
            );

            return $user;
        }, attempts: 3);
    }
}
```

### Unbiased CSPRNG OTP & Atomic Single-Use Verification

```php
<?php

declare(strict_types=1);

namespace App\Actions\Auth;

use App\Models\AuthPasswordlessChallenge;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

final readonly class VerifyEmailOtpAction
{
    public function hashOtp(string $challengeId, string $email, string $code): string
    {
        $pepper = (string) config('app.key');

        return hash_hmac('sha256', "otp_v1:{$challengeId}|{$email}|{$code}", $pepper);
    }

    public function generateCode(): string
    {
        return str_pad((string) random_int(0, 999_999), 6, '0', STR_PAD_LEFT);
    }

    public function verifyAndConsume(string $challengeId, string $email, string $code): AuthPasswordlessChallenge
    {
        $email = strtolower(trim($email));
        $challenge = AuthPasswordlessChallenge::query()
            ->where('challenge_id', $challengeId)
            ->where('email', $email)
            ->where('kind', 'otp')
            ->first();

        if ($challenge === null || $challenge->consumed_at !== null || $challenge->expires_at->isPast()) {
            throw new RuntimeException('Verification code is invalid or expired.');
        }

        if ($challenge->attempts >= $challenge->max_attempts) {
            throw new RuntimeException('Maximum verification attempts exceeded.');
        }

        $candidate = $this->hashOtp($challenge->challenge_id, $email, $code);
        if (! hash_equals((string) $challenge->otp_hash, $candidate)) {
            $next = $challenge->attempts + 1;
            $payload = ['attempts' => $next, 'updated_at' => now()];
            if ($next >= $challenge->max_attempts) {
                $payload['consumed_at'] = now();
            }
            AuthPasswordlessChallenge::query()->whereKey($challenge->id)->update($payload);
            throw new RuntimeException('Incorrect 6-digit code.');
        }

        // Atomic single-use lock (blocks HTTP/2 single-packet race replay)
        $affected = DB::table('auth_passwordless_challenges')
            ->where('id', $challenge->id)
            ->whereNull('consumed_at')
            ->where('expires_at', '>', now())
            ->update(['consumed_at' => now(), 'updated_at' => now()]);

        if ($affected !== 1) {
            throw new RuntimeException('This verification code was already used.');
        }

        return $challenge;
    }

    public function createMagicTokens(): array
    {
        $selector = bin2hex(random_bytes(16));
        $verifier = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');

        return ['selector' => $selector, 'verifier' => $verifier, 'id' => (string) Str::ulid()];
    }
}
```

---

## 4. Official Laravel for Rust (`laravel-rust 0.4+`) Pattern

Use `laravel::auth::social` with dynamic `laravel::config::social::Credentials` (from AES-256-GCM encrypted Admin settings) and preserve stricter `Referrer-Policy: no-referrer` in security headers middleware:

```rust
use laravel::auth::social::{self, Provider};
use laravel::config::social::Credentials;
use laravel::prelude::*;

pub async fn social_redirect(Params(provider): Params<Provider>) -> laravel::Result<Redirect> {
    let creds = Credentials {
        client_id: resolved_client_id,
        client_secret: decrypted_client_secret,
        redirect: None, // defaults to /auth/{provider}/callback
    };
    social::provider(provider).client(creds).with([("hd", allowed_domain)]).redirect()
}
```

- Always share `auth_methods` globally inside `HandleInertiaRequests` so BOTH standalone `/login` + `/register` pages AND inline navbar `AuthModal` components display Google, GitHub, Gmail 6-Digit OTP, and Magic Link identically.
- Test with `laravel::auth::social::fake()` and `laravel::mail::fake()` — zero outbound network dependencies.

---

## 5. Verification Checklist

- [ ] `GET /auth/magic/verify?s=...&t=...` returns `Referrer-Policy: no-referrer`, `Cache-Control: private, no-store`, and does NOT consume the token on repeated GET/HEAD scanner hits.
- [ ] `POST /auth/magic/consume` enforces CSRF + `Sec-Fetch-Site: same-origin` and atomically burns `consumed_at` (`affected === 1`).
- [ ] Pre-ATO test proves an attacker's unverified pre-registered password stops working once the real owner signs in via Google/GitHub/OTP.
- [ ] Brute-force test proves 5 wrong OTP guesses lock the challenge even if the real code is supplied on guess #6.
- [ ] Admin OAuth Client Secrets are encrypted at rest, masked on read, and redacted from activity logs and Inertia props.
