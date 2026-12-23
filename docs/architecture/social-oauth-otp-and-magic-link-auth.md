# Zero-Trust Multi-Method Authentication: Social Login (Google & GitHub), Gmail/Email OTP & Scanner-Safe Magic Links

Master architecture, system design, database ERD, threat-mitigation matrix, and polyglot implementation blueprint for **Laravel 13 (PHP 8.5/8.6)**, **Official Laravel for Rust (`laravel-rust 0.4+`)**, and **Inertia.js v3 + React 19 / Vue 3** workspaces.

---

## 1. System Architecture Overview

```mermaid
flowchart TD
    Client["Browser / Mobile Web / AuthModal & Login Page"] -->|"OAuth / OTP / Magic / Password"| Edge["Security Headers & Fetch-Metadata Barrier<br/>CSP + Sec-Fetch-Site + Referrer-Policy: no-referrer (/auth/*)"]
    Edge --> Router["Web Auth Router<br/>/auth/{provider}/{redirect,callback}<br/>/auth/otp/{request,verify}<br/>/auth/magic/{request,verify,consume}"]

    Router --> SocialEngine["Social OAuth / OIDC Engine<br/>Dynamic Encrypted Credentials + .env Fallback"]
    Router --> PwlEngine["Passwordless Challenge Engine<br/>Unbiased CSPRNG OTP + Split-Token Magic Link"]
    Router --> AdminPanel["Admin Auth Console (/admin?tab=auth)<br/>AES-256-GCM Secret Vault + Callback Copy"]

    SocialEngine -->|"OIDC + PKCE S256 + hd check"| Google["Google OAuth 2.0 / OIDC"]
    SocialEngine -->|"OAuth 2.0 + /user/emails"| GitHub["GitHub OAuth 2.0"]

    PwlEngine --> Mailer["Transactional Auth Mailer<br/>Resend HTTPS API / Laravel Mail"]
    Mailer --> Inbox["User Gmail / Email Inbox"]

    SocialEngine --> PreATO["Pre-ATO Account Resolver<br/>1. Lookup (provider, provider_user_id)<br/>2. Require verified_email()<br/>3. Rotate unverified squatted password"]
    PwlEngine --> PreATO

    PreATO --> DB[("MySQL 8.4 / MariaDB / PostgreSQL")]
    PreATO --> Session["Session Guard (Regenerated Session ID + HttpOnly Cookie)"]
```

---

## 2. Physical Data Model (ERD)

```mermaid
erDiagram
    USERS ||--o{ USER_SOCIAL_ACCOUNTS : "links 0..2 providers"
    USERS {
        bigint id PK
        string name
        string email UK
        timestamp email_verified_at
        string password
        string role
        timestamp suspended_at
    }
    USER_SOCIAL_ACCOUNTS {
        bigint id PK
        bigint user_id FK
        string provider "google | github"
        string provider_user_id "UNIQUE with provider"
        string provider_email
        string provider_name
        string avatar_url
        boolean email_verified
        timestamp last_used_at
    }
    AUTH_PROVIDER_SETTINGS {
        bigint id PK
        string singleton_key UK
        boolean google_enabled
        string google_client_id
        text google_client_secret_enc "AES-256-GCM encrypted"
        string google_allowed_domain
        boolean github_enabled
        string github_client_id
        text github_client_secret_enc "AES-256-GCM encrypted"
        boolean email_otp_enabled
        boolean magic_link_enabled
        boolean gmail_only_otp
        int otp_ttl_minutes
        int magic_link_ttl_minutes
        int otp_max_attempts
    }
    AUTH_PASSWORDLESS_CHALLENGES {
        bigint id PK
        string challenge_id UK
        string email
        string kind "otp | magic"
        string otp_hash "HMAC-SHA256 only"
        string magic_selector UK "16B CSPRNG hex"
        string magic_verifier_hash "HMAC-SHA256 of 32B verifier"
        int attempts
        int max_attempts
        timestamp expires_at
        timestamp consumed_at "Atomic single-use lock"
    }
```

---

## 3. End-to-End Security Sequence Flows

### 3.1 Pre-ATO Hardened Social Login Flow

```mermaid
sequenceDiagram
    participant U as User Browser
    participant App as Laravel / Laravel-Rust
    participant IdP as Google / GitHub
    participant DB as Database

    U->>App: GET /auth/google/redirect
    App->>DB: Load auth_provider_settings (decrypt secret or .env fallback)
    App-->>U: 302 Redirect (state + PKCE S256 + optional hd)
    U->>IdP: Authenticate & Consent
    IdP-->>U: 302 /auth/google/callback?code=...&state=...
    U->>App: GET /auth/google/callback
    App->>IdP: Verify state/PKCE & exchange code server-to-server
    App->>DB: Lookup user_social_accounts(provider, provider_user_id)
    alt First time seeing this provider ID
        App->>App: Require verified_email() == true
        App->>DB: Find user by lower(email)
        alt Local user exists with email_verified_at == NULL
            App->>DB: Rotate password to 48B CSPRNG + set email_verified_at = NOW()
        end
        App->>DB: Insert user_social_accounts (or create User)
    end
    App->>App: Enforce ban + maintenance policy + regenerate session ID
    App-->>U: 302 /app (or /admin)
```

### 3.2 Scanner-Safe Magic Link & 6-Digit OTP Flow

```mermaid
sequenceDiagram
    participant U as User
    participant App as Server
    participant Mail as Resend / Mailer
    participant Bot as SafeLinks / Gmail Scanner

    U->>App: POST /auth/magic/request { email }
    App->>App: Generate 16B selector + 32B verifier; persist HMAC(verifier) only
    App->>Mail: Email /auth/magic/verify?s={selector}&t={verifier}
    Bot->>App: Automated GET/HEAD /auth/magic/verify?s=...&t=...
    App-->>Bot: 200 OK (Referrer-Policy: no-referrer — read-only, NOT consumed)
    U->>App: Click "Complete Sign-In" -> POST /auth/magic/consume (CSRF + same-origin)
    App->>App: Constant-time HMAC check + atomic UPDATE consumed_at WHERE consumed_at IS NULL
    App-->>U: 302 /app (regenerated session)
```

---

## 4. Threat Model & Cryptographic Mitigations

| Attack Class | Risk | Mandatory Mitigation |
| :--- | :--- | :--- |
| **Pre-Registration Account Takeover (Pre-ATO)** | Attacker registers `victim@gmail.com` with their own password before victim signs in with Google. | Never link unverified emails. If matching user has `email_verified_at IS NULL`, rotate `password` to 48-byte CSPRNG hash, clear `remember_token`, and mark verified before linking. |
| **Corporate Email Scanner Pre-Fetch** | SafeLinks / Proofpoint / Gmail scanners `GET` magic links and burn single-use tokens before user clicks. | Keep `GET /auth/magic/verify` strictly read-only; require user-triggered CSRF-protected `POST /auth/magic/consume` to burn the token. |
| **Referer Token Leakage** | Query params `?s=...&t=...` leak to third-party scripts/links via `Referer` header. | Security middleware MUST preserve stricter handler headers and enforce `Referrer-Policy: no-referrer` + `Cache-Control: private, no-store` on all `/auth/*` routes. |
| **OTP Brute-Force & Timing Leaks** | 6-digit space ($10^6$) cracked online or via non-constant-time comparison. | Unbiased CSPRNG generation, HMAC-SHA256 storage, `hash_equals()` / `ConstantTimeEq`, per-IP + per-email rate limits (`3 req/min`), hard challenge lockout at `max_attempts = 5`. |
| **HTTP/2 Single-Packet Race Replay** | Concurrent requests reuse one OTP or Magic Link to mint multiple sessions. | Atomic conditional `UPDATE auth_passwordless_challenges SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL AND expires_at > ?` checking `rows_affected === 1`. |
| **Account Enumeration** | Attackers probe `/auth/otp/request` or `/auth/magic/request` to discover registered emails. | Always return identical generic success payloads regardless of account existence. |
| **Host-Header Poisoning in Magic URLs** | Attacker sends `Host: evil.com` to steal magic link token via email. | Validate `Host` strictly against trusted hosts or fall back to canonical `APP_URL`. |
| **OAuth Secret Exposure** | Client secrets leak via DB dumps, activity logs, or Inertia props. | Encrypt secrets at rest (AES-256-GCM / `Crypt::encryptString`), return masked hints (`GOCS••••2026`), exclude from activity logs, and share only boolean `google_enabled` / `github_enabled` publicly. |

---

## 5. Frontend Inertia.js v3 + React 19 UX Contract

Share `auth_methods` globally inside `HandleInertiaRequests` so BOTH standalone `/login` + `/register` pages AND inline navbar `AuthModal` dialogs stay 100% synchronized:

```ts
export interface PublicAuthMethodsView {
    google_enabled: boolean;
    github_enabled: boolean;
    email_otp_enabled: boolean;
    magic_link_enabled: boolean;
    gmail_only_otp: boolean;
    allow_social_signup: boolean;
    otp_ttl_minutes: number;
    magic_link_ttl_minutes: number;
    google_redirect_path: string;
    github_redirect_path: string;
}
```

### Key UX Standards
1. **Top-Level OAuth Navigation**: Use plain `<a href="/auth/google/redirect">` (never XHR/Inertia AJAX) so OAuth 302 redirects cleanly to Google/GitHub consent screens without CORS failures.
2. **6-Digit Segmented OTP Input**: Auto-advance focus across 6 `inputMode="numeric"` boxes, support pasting a full 6-digit code, Backspace focus-back, live `MM:SS` expiry timer, 30s resend cooldown, and an **Open Gmail** shortcut (`https://mail.google.com`) when the entered email is `@gmail.com`.
3. **Connected Social Accounts in Settings**: Allow signed-in users to connect a second provider (e.g. add GitHub after signing up with Google) or disconnect a linked provider via a semantic confirmation modal (never `window.confirm()`).
4. **Admin Control Plane (`/admin?tab=auth`)**: Provide 1-click copy buttons for `{origin}/auth/google/callback` and `{origin}/auth/github/callback`, write-only encrypted secret fields with masked hints + clear checkboxes, optional Google Workspace `hd` domain filter, optional `@gmail.com`-only OTP restriction, and configurable TTL / attempt caps.

---

## 6. Automated Security Verification Matrix

Always test every auth path deterministically using framework fakes (`Socialite::fake()` / `laravel::auth::social::fake()` and `Mail::fake()` / `laravel::mail::fake()`):

1. **Admin RBAC & Encryption**: Non-admin receives `403`; saved OAuth secrets are encrypted in DB and absent from API JSON responses.
2. **Google & GitHub OAuth + Unlink**: First-time login provisions verified `User` + `UserSocialAccount`; authenticated user links second provider and unlinks cleanly.
3. **Pre-ATO Verification**: Unverified account with attacker password cannot log in with that password after verified Google/GitHub login.
4. **Unverified OAuth Rejection**: Provider returning `email_verified = false` neither links nor creates an account.
5. **OTP Brute-Force Lockout & Replay**: 5 bad guesses return `403` and permanently burn the challenge; valid code succeeds once and fails on replay (`422`).
6. **Scanner-Safe Magic Link**: 3 consecutive `GET /auth/magic/verify` requests return `200`, `Referrer-Policy: no-referrer`, and `valid: true`; `POST /auth/magic/consume` logs in and burns token so subsequent `GET` renders `valid: false`.
