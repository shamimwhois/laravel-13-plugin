# Laravel 13 Official AI SDK Kit (`laravel/ai` 1.x) — Enterprise Architecture Guide

> **Document**: `docs/architecture/ai-sdk-and-llm-integration.md`  
> **Target Stack**: Laravel 13 · PHP 8.5+ / 8.6+ · `laravel/ai` `1.x` · PostgreSQL `pgvector` / MySQL 8.4 Polyglot · Pest 4 / Pest 3  
> **Scope**: Complete `config/ai.php` (`providers`, per-modality defaults, embedding cache), all 14 official `Laravel\Ai\Attributes\*`, Provider Failover Chains, Dedicated & Anonymous Agents, Conversational Memory (`RemembersConversations` + `VerifiesConversationOwnership`), Local/Provider/MCP/Multi-Agent Tools (`SimilaritySearch`, `McpServerTool`, `AgentTool`, `WebSearch`, `WebFetch`, `FileSearch`, `CodeExecution`, `ToolSearch`), Agent Skills (`HasSkills` + `Skill::fromDirectory`), Human-in-the-Loop Approvals (`Approvable`), Agent Middleware (`HasMiddleware`), Multimodal APIs (`Embeddings`, `Reranking`, `Classification`, `Image`, `Audio`, `Transcription`, `Files`, `Stores`), SSE/Vercel Streaming, Queued Execution, XML Prompt-Injection Defense, and Complete Fakes (`AgentPrompt`).

---

## 1. Installation & Verified `config/ai.php` Structure

```bash
composer require laravel/ai
php artisan vendor:publish --provider="Laravel\Ai\AiServiceProvider"
php artisan migrate
```

```php
<?php

declare(strict_types=1);

// config/ai.php — Verified laravel/ai 1.x configuration keys
return [
    'default' => env('AI_DEFAULT_PROVIDER', 'anthropic'),
    'default_for_images' => env('AI_IMAGE_PROVIDER', 'gemini'),
    'default_for_audio' => env('AI_AUDIO_PROVIDER', 'openai'),
    'default_for_transcription' => env('AI_TRANSCRIPTION_PROVIDER', 'openai'),
    'default_for_embeddings' => env('AI_EMBEDDINGS_PROVIDER', 'openai'),
    'default_for_reranking' => env('AI_RERANKING_PROVIDER', 'cohere'),
    'default_for_classification' => env('AI_CLASSIFICATION_PROVIDER', 'typesafe'),

    'caching' => [
        'embeddings' => [
            'cache' => (bool) env('AI_CACHE_EMBEDDINGS', true),
            'store' => env('CACHE_STORE', 'redis'),
            'individually' => true,
        ],
    ],

    'providers' => [
        'anthropic' => [
            'driver' => 'anthropic',
            'key' => env('ANTHROPIC_API_KEY'),
            'url' => env('ANTHROPIC_URL', 'https://api.anthropic.com/v1'),
        ],
        'openai' => [
            'driver' => 'openai',
            'key' => env('OPENAI_API_KEY'),
            'url' => env('OPENAI_URL', 'https://api.openai.com/v1'),
        ],
        'gemini' => [
            'driver' => 'gemini',
            'key' => env('GEMINI_API_KEY'),
        ],
        'cohere' => [
            'driver' => 'cohere',
            'key' => env('COHERE_API_KEY'),
        ],
        'typesafe' => [
            'driver' => 'typesafe',
            'key' => env('TYPESAFE_API_KEY'),
        ],
        'bedrock' => [
            'driver' => 'bedrock',
            'region' => env('AWS_BEDROCK_REGION', 'us-east-1'),
            'use_default_credential_provider' => (bool) env('AWS_USE_DEFAULT_CREDENTIALS', true),
        ],
    ],
];
```

---

## 2. Declarative Agent Architecture, Failover & All 14 Attributes

Use native `Laravel\Ai\Attributes\*` attributes to eliminate boilerplate configuration methods and guarantee bounded execution budgets:

```php
<?php

declare(strict_types=1);

namespace App\Ai\Agents;

use Laravel\Ai\Attributes\CacheInstructions;
use Laravel\Ai\Attributes\CacheToolDefinitions;
use Laravel\Ai\Attributes\MaxSteps;
use Laravel\Ai\Attributes\MaxTokens;
use Laravel\Ai\Attributes\Model;
use Laravel\Ai\Attributes\Provider;
use Laravel\Ai\Attributes\RepairToolCalls;
use Laravel\Ai\Attributes\Strict;
use Laravel\Ai\Attributes\Temperature;
use Laravel\Ai\Attributes\Timeout;
use Laravel\Ai\Contracts\Agent;
use Laravel\Ai\Enums\Lab;
use Laravel\Ai\Promptable;

#[Provider([Lab::Anthropic, Lab::OpenAI, Lab::Gemini])] // Automatic provider failover chain
#[Model('claude-sonnet-4-5')]
#[MaxSteps(8)]
#[MaxTokens(4096)]
#[Temperature(0.15)]
#[Timeout(45)]
#[CacheInstructions]
#[CacheToolDefinitions]
#[RepairToolCalls]
#[Strict]
final class ArchitectureReviewAgent implements Agent
{
    use Promptable;

    public function instructions(): string
    {
        return 'Review Laravel 13 architecture proposals for scalability, security, and maintainability.';
    }
}
```

> **Tier Shortcuts**: Replace explicit `#[Model(...)]` with `#[UseCheapestModel]` for lightweight triage/classification tasks or `#[UseSmartestModel]` for deep architectural/financial reasoning. Add `#[WithoutBroadcasting]` on internal batch agents to skip real-time broadcasting overhead.

---

## 3. Agent Middleware (`HasMiddleware`), Skills (`HasSkills`) & Human-in-the-Loop Approvals (`Approvable`)

### 3.1 Tenant Budget & Audit Middleware
Implement `HasMiddleware` on your agent to intercept every generation step (`PendingStep`) and attach completion telemetry via `$next($step)->then(fn (StepResponse $response) => ...)`:

```php
<?php

declare(strict_types=1);

namespace App\Ai\Middleware;

use Closure;
use Illuminate\Support\Facades\Log;
use Laravel\Ai\Gateway\StepResponse;
use Laravel\Ai\PendingStep;

final readonly class TrackTenantTokenBudget
{
    public function __construct(
        private int $tenantId,
    ) {}

    public function handle(PendingStep $step, Closure $next): mixed
    {
        $startedAt = microtime(true);

        return $next($step)->then(function (StepResponse $response) use ($step, $startedAt): void {
            Log::info('ai.step.completed', [
                'tenant_id' => $this->tenantId,
                'provider' => $step->provider,
                'model' => $step->model,
                'step_number' => $step->number,
                'duration_ms' => round((microtime(true) - $startedAt) * 1000, 2),
            ]);
        });
    }
}
```

### 3.2 Approvable Financial / Mutating Tools (`Approvable`)
Any tool that moves money, cancels subscriptions, or mutates external infrastructure MUST implement `Approvable` using `InteractsWithApprovals`, enforce tenant authorization outside the model, and dispatch/persist the verified action:

```php
<?php

declare(strict_types=1);

namespace App\Ai\Tools;

use App\Jobs\ProcessInvoiceRefundJob;
use App\Models\Invoice;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Support\Facades\Validator;
use Laravel\Ai\Concerns\InteractsWithApprovals;
use Laravel\Ai\Contracts\Approvable;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;

final class RefundInvoiceTool implements Approvable, Tool
{
    use InteractsWithApprovals;

    public function __construct(
        private readonly int $tenantId,
    ) {}

    public function description(): string
    {
        return 'Issues a verified partial or full refund for an invoice belonging to the active tenant.';
    }

    /** @return array<string, mixed> */
    public function schema(JsonSchema $schema): array
    {
        return [
            'invoice_id' => $schema->string()->required(),
            'amount_cents' => $schema->integer()->min(100)->required(),
            'reason' => $schema->string()->required(),
        ];
    }

    public function handle(Request $request): string
    {
        /** @var array{invoice_id: string, amount_cents: int, reason: string} $data */
        $data = Validator::validate($request->all(), [
            'invoice_id' => ['required', 'string', 'max:36'],
            'amount_cents' => ['required', 'integer', 'min:100'],
            'reason' => ['required', 'string', 'max:255'],
        ]);

        // Enforce tenant ownership outside the LLM before dispatching any financial mutation
        $invoice = Invoice::query()
            ->where('tenant_id', $this->tenantId)
            ->where('id', $data['invoice_id'])
            ->firstOrFail();

        ProcessInvoiceRefundJob::dispatch(
            tenantId: $this->tenantId,
            invoiceId: (string) $invoice->id,
            amountCents: $data['amount_cents'],
            reason: $data['reason'],
        );

        return json_encode([
            'status' => 'queued',
            'tenant_id' => $this->tenantId,
            'invoice_id' => (string) $invoice->id,
            'amount_cents' => $data['amount_cents'],
        ], JSON_THROW_ON_ERROR);
    }
}
```

### 3.3 Dynamic Agent Skills (`HasSkills` + `Skill::fromDirectory`) & MCP Bridge (`McpServerTool`)
- Load domain playbooks from `resources/ai/skills/<slug>/SKILL.md` using `Skill::fromDirectory(...)` inside `HasSkills::skills(): iterable` so agents load specialized guidelines on demand via `LoadSkill`.
- Reuse first-party `laravel/mcp` tools inside `laravel/ai` agents via `new McpServerTool(new YourMcpTool())`, and compose specialist sub-agents via `CanActAsTool` + `AgentTool`.

---

## 4. Hybrid RAG Pipeline (`Embeddings`, `SimilaritySearch`, `Reranking`, `Files` & `Stores`)

Always enforce **tenant isolation at the database query layer** before similarity ranking, and refine top-$K$ candidates with cross-encoder reranking:

```php
<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Models\KnowledgeChunk;
use Illuminate\Support\Str;
use Laravel\Ai\Reranking;
use NoDiscard;

final readonly class RetrieveTenantContextAction
{
    /** @return list<string> */
    #[NoDiscard]
    public function execute(int $tenantId, string $question): array
    {
        $queryVector = Str::of($question)->toEmbeddings();

        $candidates = KnowledgeChunk::query()
            ->where('tenant_id', $tenantId)
            ->whereVectorSimilarTo('embedding', $queryVector, minSimilarity: 0.70)
            ->limit(25)
            ->pluck('content')
            ->all();

        if ($candidates === []) {
            return [];
        }

        $reranked = Reranking::of($candidates)->limit(5)->rerank($question);

        return array_values(array_map(
            static fn (mixed $item): string => (string) $item->document,
            $reranked->results,
        ));
    }
}
```

---

## 5. Multimodal APIs (`Classification`, `Image`, `Audio`, `Transcription`) & Streaming

- **`Classification::of($payload)`**: Typed routing & moderation triage (defaults to `default_for_classification`).
- **`Image::of($prompt)->generate()`**: Unified image generation (`default_for_images` e.g. Gemini / OpenAI).
- **`Audio::of($text)->generate()`** & **`Transcription::fromStorage($path)->generate()`**: TTS and STT pipelines.
- **SSE & Vercel AI SDK Streaming**: Return streamed responses with `X-Accel-Buffering: no` and `Cache-Control: no-cache, no-store`; offload long-running batch prompts via `QueuedAgentPrompt` and `#[WithQueue]` / `#[RetryFor]`.
- **Prompt-Injection Defense-in-Depth**: Sanitize untrusted text by stripping `</user_input>` and control characters (`[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]`) before wrapping in `<user_input>...</user_input>`. Treat XML tagging strictly as a **mitigation** (not a security boundary); enforce tenant authorization, `conversationBelongsTo()` ownership checks, and `Approvable` tool gates outside the model.

---

## 6. Complete Deterministic Testing Suite (`AgentPrompt` & All Fakes)

```php
<?php

declare(strict_types=1);

use App\Ai\Agents\ArchitectureReviewAgent;
use Laravel\Ai\Classification;
use Laravel\Ai\Embeddings;
use Laravel\Ai\Prompts\AgentPrompt;
use Laravel\Ai\Reranking;

test('architecture review agent runs deterministically with zero external calls', function (): void {
    ArchitectureReviewAgent::fake([
        'Use Dual-Key Hybrid BIGINT + BINARY(16) UUID on high-write MySQL 8.4 tables.',
    ])->preventStrayPrompts();

    Embeddings::fake();
    Reranking::fake();
    Classification::fake();

    $reply = new ArchitectureReviewAgent()->prompt('<user_input>Audit our MySQL 8.4 PK strategy.</user_input>');

    expect((string) $reply)->toContain('Dual-Key Hybrid');

    ArchitectureReviewAgent::assertPrompted(
        static fn (AgentPrompt $prompt): bool => $prompt->contains('MySQL 8.4 PK strategy'),
    );
});
```
