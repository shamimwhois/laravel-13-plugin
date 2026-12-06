# Modern Frontend & Full-Stack TypeScript Frameworks (2026) — Clean Code, Top-Level Imports, Routing & Laravel 13 Integration

> **Document**: `docs/architecture/modern-frontend-and-fullstack-ts-frameworks.md`  
> **Target Ecosystem (Verified Dec 2026)**: TypeScript `5.9 / 6.0` · Node `24` · Vite `7 / 8` · Tailwind CSS `v4` · **React `19.3` + React Compiler `1.0`** · **Next.js `16.4+`** · **Vue `3.5+ / 3.6` (Vapor Mode) + Nuxt `4`** · **Svelte `5` + SvelteKit** · **NestJS `12` (ESM + Standard Schema)** · **T3 Stack (`tRPC v11` + `Drizzle`)** · **TanStack Router/Start** · **Astro `5+`** · **Laravel 13 + Inertia.js v3 + Wayfinder**.

---

## 1. Non-Negotiable Clean Code & Top-Level Import Configuration

Enforce top-level imports, zero inline `import(...)` type annotations, and strict TypeScript safety automatically in every frontend or full-stack TS repository:

### 1.1 Strict `tsconfig.json` Baseline
```json
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "verbatimModuleSyntax": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "paths": {
      "@/*": ["./src/*"]
    }
  }
}
```

### 1.2 Automated ESLint Enforcement (Zero Inline Imports + Canonical Ordering)
```ts
// eslint.config.mjs
import tseslint from 'typescript-eslint';

export default tseslint.config(
    ...tseslint.configs.recommended,
    {
        files: ['**/*.{ts,tsx,mts,cts}'],
        rules: {
            // Bans inline `import('./types').User` type annotations and mandates `import type`
            '@typescript-eslint/consistent-type-imports': [
                'error',
                { prefer: 'type-imports', disallowTypeAnnotations: true, fixStyle: 'separate-type-imports' },
            ],
            '@typescript-eslint/no-import-type-side-effects': 'error',
        },
    },
);
```

---

## 2. Typed Frontend Route Management Blueprints

### 2.1 Vue 3.5+ / 3.6 Centralized Typed Router (`src/router/routes.ts`)
Keep all route definitions, auth meta, and lazy chunk imports in one dedicated router module — never scatter inline URL paths across `.vue` components:

```ts
import type { RouteRecordRaw } from 'vue-router';

export const ROUTE_NAMES = {
    DASHBOARD: 'dashboard.index',
    ORDERS_INDEX: 'orders.index',
    ORDERS_SHOW: 'orders.show',
    LOGIN: 'auth.login',
} as const;

export const routes: readonly RouteRecordRaw[] = [
    {
        path: '/dashboard',
        name: ROUTE_NAMES.DASHBOARD,
        meta: { requiresAuth: true, layout: 'app' },
        component: () => import('@/pages/dashboard/IndexPage.vue'),
    },
    {
        path: '/orders',
        name: ROUTE_NAMES.ORDERS_INDEX,
        meta: { requiresAuth: true, layout: 'app' },
        component: () => import('@/pages/orders/IndexPage.vue'),
    },
    {
        path: '/orders/:orderId',
        name: ROUTE_NAMES.ORDERS_SHOW,
        props: true,
        meta: { requiresAuth: true, layout: 'app' },
        component: () => import('@/pages/orders/ShowPage.vue'),
    },
];
```

### 2.2 Next.js 16.4+ (`proxy.ts` + `'use cache'` + Laravel 13 API Integration)
Next.js 16 replaces `middleware.ts` with `proxy.ts` for explicit network boundaries, enables `typedRoutes` + Turbopack + React Compiler natively, and promotes declarative `'use cache'` Cache Components:

```ts
// src/proxy.ts (Next.js 16 optimistic UX redirect boundary — NOT an authorization gate!)
import { NextResponse } from 'next/server';

import type { NextRequest } from 'next/server';

const PROTECTED_PREFIXES = ['/dashboard', '/billing', '/admin'] as const;

export function proxy(request: NextRequest): NextResponse {
    const { pathname } = request.nextUrl;
    const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
    const hasSessionCookie = request.cookies.has('laravel_session');

    // Optimistic redirect only: every Server Component, Server Action & Route Handler
    // MUST cryptographically verify the session against Laravel's `/api/v1/auth/me` before reading private data.
    if (isProtected && !hasSessionCookie) {
        const loginUrl = new URL('/login', request.url);
        loginUrl.searchParams.set('next', pathname);
        return NextResponse.redirect(loginUrl);
    }

    return NextResponse.next();
}
```

```ts
// src/lib/laravel-auth.ts — Authoritative server-side session verification at the data boundary
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import type { AuthenticatedUser } from '@/types/auth';

const LARAVEL_API_URL = process.env.LARAVEL_INTERNAL_API_URL ?? '';

export async function requireAuthenticatedUser(): Promise<AuthenticatedUser> {
    const cookieStore = await cookies();
    const response = await fetch(`${LARAVEL_API_URL}/api/v1/auth/me`, {
        headers: {
            Accept: 'application/json',
            Cookie: cookieStore.toString(),
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) {
        redirect('/login');
    }

    const payload = (await response.json()) as { data: AuthenticatedUser };
    return payload.data;
}
```

```ts
// src/lib/laravel-api.ts — Typed server-side Laravel 13 client with Cache Components
import { cacheLife, cacheTag } from 'next/cache';

import type { ProductCatalogItem } from '@/types/catalog';

const LARAVEL_API_URL = process.env.LARAVEL_INTERNAL_API_URL ?? '';

export async function fetchPublicCatalog(): Promise<readonly ProductCatalogItem[]> {
    'use cache';
    cacheLife('minutes');
    cacheTag('catalog:public');

    if (!LARAVEL_API_URL) {
        throw new Error('LARAVEL_INTERNAL_API_URL is not configured.');
    }

    const response = await fetch(`${LARAVEL_API_URL}/api/v1/catalog`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
        throw new Error(`Laravel catalog request failed with HTTP ${response.status}.`);
    }

    const payload = (await response.json()) as { data: ProductCatalogItem[] };
    return payload.data;
}
```

---

## 3. NestJS 12 (Native ESM + Standard Schema) BFF / Microservice Blueprint

NestJS 12 (released August 2026) ships native ESM across all official packages and first-class **Standard Schema** validation (Zod v4 / Valibot / ArkType) without `class-validator` boilerplate:

```ts
// src/orders/order.schema.ts
import { z } from 'zod';

export const createOrderSchema = z.object({
    customerId: z.string().ulid(),
    idempotencyKey: z.string().min(16).max(128),
    items: z
        .array(
            z.object({
                productId: z.string().ulid(),
                quantity: z.number().int().positive().max(100),
            }),
        )
        .min(1),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
```

```ts
// src/orders/orders.controller.ts — Top-level imports, versioned routes, clean delegation
import { Body, Controller, Get, Headers, Param, Post, UseGuards } from '@nestjs/common';

import type { CreateOrderInput } from './order.schema.js';
import type { OrderResponseDto } from './order.types.js';

import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { StandardSchemaPipe } from '../common/pipes/standard-schema.pipe.js';
import { createOrderSchema } from './order.schema.js';
import { OrdersService } from './orders.service.js';

@Controller({ path: 'orders', version: '1' })
@UseGuards(JwtAuthGuard)
export class OrdersController {
    public constructor(private readonly ordersService: OrdersService) {}

    @Get(':id')
    public findOne(@Param('id') id: string): Promise<OrderResponseDto> {
        return this.ordersService.findById(id);
    }

    @Post()
    public create(
        @Headers('x-request-id') requestId: string | undefined,
        @Body(new StandardSchemaPipe(createOrderSchema)) input: CreateOrderInput,
    ): Promise<OrderResponseDto> {
        return this.ordersService.createInLaravel(input, requestId);
    }
}
```

---

## 4. T3 Stack (2026: Next.js 16 + tRPC v11 + Drizzle + Tailwind CSS v4)

```ts
// src/server/api/routers/orders.ts — End-to-end typed tRPC v11 router with strict tenant/owner scope
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc';
import { orders } from '@/server/db/schema';

export const ordersRouter = createTRPCRouter({
    byId: protectedProcedure
        .input(z.object({ id: z.string().ulid() }))
        .query(async ({ ctx, input }) => {
            return ctx.db.query.orders.findFirst({
                where: and(
                    eq(orders.id, input.id),
                    eq(orders.tenantId, ctx.session.user.tenantId),
                ),
            });
        }),
});
```

---

## 5. Laravel 13 ↔ Frontend Integration Decision Matrix

| Architecture Pattern | Auth Mechanism | Route Typing | Recommended Frontend Stack |
| :--- | :--- | :--- | :--- |
| **Unified Monolith SPA** | Laravel Session + `PreventRequestForgery` (`Sec-Fetch-Site`) | **Laravel Wayfinder** (100% auto-generated TS) | **Inertia.js v3** with **Vue 3.5+/3.6**, **React 19.3**, or **Svelte 5** |
| **Same-Site Decoupled SPA** | Laravel Sanctum Cookie + CSRF (`withCredentials: true`) | OpenAPI TS Client (`openapi-typescript`) + Centralized Route Registry | **React 19.3 + TanStack Router**, **Vue 3 + Vue Router**, or **Nuxt 4** |
| **Server-Rendered BFF** | Server-side HttpOnly Cookie / OAuth2 / Internal mTLS Token | Next.js `typedRoutes` / tRPC v11 / NestJS Versioned Controllers | **Next.js 16.4+**, **T3 Stack**, **Nuxt 4**, **SvelteKit**, or **NestJS 12 BFF** |
| **Content / Marketing Islands** | Public Read + Signed Webhook Revalidation (`cacheTag`) | Astro File Routes / Next.js Cache Components | **Astro 5+** or **Next.js 16.4+ (`'use cache'`)** |
