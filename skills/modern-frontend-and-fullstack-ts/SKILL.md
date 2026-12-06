---
name: modern-frontend-and-fullstack-ts
description: "Master guide to Clean Code, Top-Level Import Hygiene, Typed Frontend Route Management, and Latest 2026 Frontend & Full-Stack TypeScript Frameworks integrating with Laravel 13. Covers React 19.3 + React Compiler 1.0, Next.js 16.4+ (Turbopack, Cache Components `use cache`, `proxy.ts`, `typedRoutes`), Vue 3.5+/3.6 (Vapor Mode) & Nuxt 4 (`app/`), Svelte 5 + SvelteKit, NestJS 12 (native ESM + Standard Schema Zod/Valibot), T3 Stack (Next.js 16 + tRPC v11 + Drizzle ORM + Tailwind CSS v4 + TypeScript 5.9/6.0), TanStack Router/Start, Astro 5+, and Laravel 13 integrations (Inertia.js v3 + Laravel Wayfinder, Sanctum SPA Cookie/CSRF, BFF Proxy, OpenAPI TS Codegen)."
license: MIT
metadata:
  author: shamimwhois
  version: "5.0.0"
  category: frontend-ts
---

# Modern Frontend & Full-Stack TypeScript Clean Code, Route Management & Laravel 13 Integration

This skill enforces strict **top-level import hygiene**, **centralized typed frontend route management**, and up-to-date **2026 architecture patterns** across **React 19.3**, **Next.js 16.4+**, **Vue 3.5+/3.6**, **Nuxt 4**, **Svelte 5**, **NestJS 12**, **T3 Stack**, **TanStack Router/Start**, and **Astro** — whether tightly coupled via **Laravel 13 + Inertia.js v3 + Wayfinder** or decoupled via **Sanctum / BFF APIs**.

> **Master Guide**: See [`docs/architecture/modern-frontend-and-fullstack-ts-frameworks.md`](../../docs/architecture/modern-frontend-and-fullstack-ts-frameworks.md) for the complete 8-framework comparison matrix, strict `tsconfig.json` & ESLint/Biome import-hygiene configs, typed route registries, Next.js 16 `proxy.ts`/`use cache`, Vue/Nuxt 4 Sanctum composables, NestJS 12 ESM + Standard Schema controllers, and T3 Stack (tRPC v11 + Drizzle + Tailwind v4) blueprints.

---

## 1. Strict Top-Level Import Hygiene Standard (All JS/TS/Vue/React/Nest Files)

Mirror the plugin's zero-inline-namespace PHP standard across every TypeScript, TSX, Vue SFC, Svelte, and NestJS module:

1. **All Imports Strictly at the Top of the File**:
   - NEVER declare inline type imports such as `user: import('./types').User` or `ReturnType<typeof import('./store').useAuth>`.
   - NEVER scatter `require()` or ad-hoc `import()` calls inside component bodies or handlers.
   - Reserve dynamic `import()` **exclusively** for intentional route-level or heavy-widget code-splitting declared in top-level router registries or top-level `lazy(() => import(...))` / `defineAsyncComponent(() => import(...))` constants.
2. **Canonical 5-Group Top-Level Import Ordering** (alphabetized within each group, enforced by ESLint / Biome):
   1. **Runtime Built-ins**: `node:crypto`, `node:path`
   2. **External Frameworks & Packages**: `react`, `vue`, `next/*`, `@nestjs/*`, `@inertiajs/*`, `@trpc/*`
   3. **Type-Only Imports (`import type`)**: enforced via `tsconfig.json` `"verbatimModuleSyntax": true`
   4. **Internal Path-Aliased Modules**: `@/routes/*`, `@/actions/*`, `@/components/*`, `@/lib/*`
   5. **Relative Sibling Modules**: `./OrderRow`, `./order.schema`
3. **Zero Unused Imports & Zero Barrel Cycles**: Strip unused imports automatically on save/CI; avoid deep `index.ts` re-export barrels that break tree-shaking and create circular dependencies.

---

## 2. Centralized Typed Frontend Route Management (Zero Hardcoded URL Strings)

NEVER hardcode raw URL strings (`'/api/v1/orders/' + id` or `'/admin/settings'`) inside UI components, hooks, or stores:

| Stack | Authoritative Route Management Pattern |
| :--- | :--- |
| **Laravel 13 + Inertia.js v3** *(Vue / React / Svelte)* | **Laravel Wayfinder** (`@/actions/App/Http/Controllers/...` & `@/routes/...`): compile-time typed TS route functions auto-generated from Laravel `routes/` + controllers. |
| **React 19.3 SPA** | **TanStack Router** (file-based type-safe routes) or centralized `src/routes/registry.ts` with top-level `lazy()` loaders and typed `routes.orders.show(id)` builders. |
| **Vue 3.5+ / 3.6 SPA** | **`unplugin-vue-router`** typed routes or centralized `src/router/routes.ts` (`RouteRecordRaw[]`) with named route constants (`ROUTE_NAMES.ORDERS_SHOW`) and typed navigation guards. |
| **Next.js 16.4+ / T3 Stack** | File-based App Router groups (`(marketing)`, `(auth)`, `(dashboard)`), `typedRoutes: true` in `next.config.ts`, `proxy.ts` auth boundary, and centralized `src/lib/routes.ts` helpers. |
| **Nuxt 4 (`app/`)** | Typed pages (`experimental.typedPages: true`), `app/pages/`, `app/middleware/auth.ts`, and centralized `app/composables/useApiRoutes.ts`. |
| **NestJS 12 (ESM)** | Versioned modular `@Controller({ path: 'orders', version: '1' })` with centralized route constants (`API_ROUTES.ORDERS`) and Standard Schema validation (`Zod` / `Valibot`). |

---

## 3. Verified 2026 Framework Stack Matrix & Laravel 13 Integration

| Framework (Latest 2026) | Key 2026 Capabilities | Best Laravel 13 Integration Pattern |
| :--- | :--- | :--- |
| **React 19.3 + React Compiler 1.0** | `<ViewTransition>`, `<Activity />`, Fragment Refs, `useEffectEvent`, zero-boilerplate automatic build-time memoization | **Inertia.js v3 + Wayfinder** (monolith SPA) or **TanStack Router + OpenAPI TS Client** (decoupled SPA via Sanctum). |
| **Next.js 16.4+ (Active LTS)** | Default Turbopack, Cache Components (`'use cache'`), `proxy.ts` network boundary, `typedRoutes`, React Compiler integration | **BFF / Headless Frontend** calling Laravel 13 REST APIs from Server Components / Server Actions with Sanctum or signed service tokens. |
| **Vue 3.5+ / 3.6 (Vapor Mode)** & **Nuxt 4** | `<script setup lang="ts">`, opt-in `<script setup vapor>` zero-VDOM compilation, `defineModel`, Nuxt 4 `app/` dir & shared payload caching | **Inertia.js v3 + Wayfinder** (Vue 3) or **Nuxt 4 `$fetch` / `useFetch` + Sanctum Cookie Auth** (SSR/Hybrid). |
| **Svelte 5+ & SvelteKit 2+** | Fine-grained Runes (`$state`, `$derived`, `$props`, `$effect`), zero-runtime-overhead reactivity | **Inertia.js v3 (`@inertiajs/svelte`) + Wayfinder** or **SvelteKit `+page.server.ts` BFF**. |
| **NestJS 12 (ESM-First)** | Native ESM packages, native **Standard Schema** (`Zod` / `Valibot` / `ArkType`) in `@Body()`/`@Query()`, Express 5 / Fastify 5, Vitest | **Enterprise TypeScript BFF / Realtime WebSocket Gateway** federating Laravel 13 APIs & shared Redis/Kafka event streams. |
| **T3 Stack (2026)** | Next.js 16 App Router + **tRPC v11** (streaming) + **Drizzle ORM** + **Tailwind CSS v4** (`@theme`) + **TypeScript 5.9 / 6.0** + Zod v4 | Full-stack TS app consuming Laravel 13 domain services (billing, AI SDK, ERP) inside typed tRPC server procedures. |
| **Astro 5+ / TanStack Start** | Zero-JS content islands (Astro) or full-stack type-safe React/Solid SSR (TanStack Start) | High-SEO marketing storefronts & docs consuming Laravel 13 headless CMS/commerce APIs. |

---

## 4. Clean Top-Level Imports + Typed Routes Example (React 19.3 + Laravel Wayfinder)

```tsx
import { Head, Link, usePage } from '@inertiajs/react';
import { Activity, useEffect, useEffectEvent } from 'react';

import type { OrderSummary, PageProps } from '@/types/orders';

import { create as createOrder, show as showOrder } from '@/actions/App/Http/Controllers/OrderController';
import { OrderFilters } from '@/components/app/orders/OrderFilters';
import { OrderTable } from '@/components/app/orders/OrderTable';
import { AppLayout } from '@/layouts/AppLayout';

interface OrdersIndexProps extends PageProps {
    orders: readonly OrderSummary[];
    showFilters: boolean;
}

export default function OrdersIndex() {
    const { orders, showFilters } = usePage<OrdersIndexProps>().props;

    // Effect Events are called strictly inside Effects (React 19.2+ / 19.3 Rules of Hooks)
    const logPageView = useEffectEvent((count: number) => {
        console.debug('Orders page rendered', count);
    });

    useEffect(() => {
        logPageView(orders.length);
    }, []);

    return (
        <AppLayout title="Orders">
            <Head title="Orders" />

            <div className="mb-4 flex items-center justify-between">
                <Link href={createOrder.url()}>New Order</Link>
            </div>

            {/* Activity preserves filter state while hidden without hiding primary actions */}
            <Activity mode={showFilters ? 'visible' : 'hidden'}>
                <OrderFilters />
            </Activity>

            <OrderTable
                orders={orders}
                resolveOrderHref={(orderId) => showOrder.url({ order: orderId })}
            />
        </AppLayout>
    );
}
```
