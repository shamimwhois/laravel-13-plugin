# GitHub All-Loop Systems, Autonomous Workflows & 5-Role Engineering Operating Model

> **Document**: `docs/architecture/github-loop-systems-and-workflows.md`  
> **Scope**: Closed-loop GitHub Actions architecture (CI, PR Triage, Release CD, Scheduled Health/Drift Audit, Dependabot), Bounded Ralph Iterative Agent Loops, Multi-Role Engineering Delegation Matrix (5 Specialized Roles), and Supply-Chain Security Guardrails.

---

## 1. Closed-Loop Engineering Operating Model

Modern high-velocity engineering teams pair **specialized autonomous engineering roles** with **deterministic GitHub feedback loops** so defects, drift, and vulnerabilities are caught and repaired continuously with minimal human toil.

```mermaid
flowchart LR
    Plan["Plan & System Design<br/>(polyglot-systems-architect)"] --> Build["Build PHP / Go / Rust / AI<br/>(laravel-architect + ai-ml-platform-engineer)"]
    Build --> Secure["19-Point Security Audit<br/>(laravel-security-auditor)"]
    Secure --> Verify["Pest 4 / Go / Rust / CI Loop<br/>(staff-qa-sre-engineer)"]
    Verify -- "Failing Gate -> Feedback" --> Build
    Verify -- "All Green" --> PR["PR Triage + CodeRabbit Loop"]
    PR -- "Review Findings -> Fix" --> Build
    PR -- "Merged to main" --> CD["Tag-Verified Release CD Loop"]
    CD --> Audit["Weekly Scheduled Audit & OTel Loop"]
    Audit -- "Drift / Incident Issue" --> Plan
```

---

## 2. Five-Role Autonomous Engineering Team Matrix

| Role Subagent | File | Primary Ownership | Blocking Gates Owned |
| :--- | :--- | :--- | :--- |
| **Principal Laravel Architect** | [`agents/laravel-architect.md`](../../agents/laravel-architect.md) | Laravel 13 PHP 8.5/8.6 features, 6-layer scaffolding, Eloquent/DB schemas, Inertia v3, Livewire, error/cache resilience | PHPStan Level 8 / Max, Pint, Rector, Arch tests |
| **Staff AppSec Auditor** | [`agents/laravel-security-auditor.md`](../../agents/laravel-security-auditor.md) | 19-point OWASP/Laravel guardrails, `PreventRequestForgery`, TLS, PCI-DSS fintech security, CVE remediation | `laravel-security-scan.mjs --fail-on-high`, `composer audit`, `tests/Security/` |
| **Principal Polyglot Systems Architect** | [`agents/polyglot-systems-architect.md`](../../agents/polyglot-systems-architect.md) | Laravel Go (`go.laravel.com v0.2` / Go 1.27), Laravel Rust (`laravel-rust 0.2` / Rust 2024), Mindmaps, Distributed DB Mesh, K8s & OTel | `go vet`, `go test -race`, `cargo clippy -D warnings`, `cargo test`, capacity & DR review |
| **Staff AI/ML Platform Engineer** | [`agents/ai-ml-platform-engineer.md`](../../agents/ai-ml-platform-engineer.md) | `laravel/ai` 1.x (14 attributes, failover, multimodal, RAG/Reranking, `Approvable`, `HasSkills`, `HasMiddleware`), `laravel/mcp` | `Agent::fake()->preventStrayPrompts()`, `AgentPrompt` boundary assertions, token budgets |
| **Staff QA, SRE & Loop Engineer** | [`agents/staff-qa-sre-engineer.md`](../../agents/staff-qa-sre-engineer.md) | Pest 4 Playwright Browser, Mutation `--mutate`, Type Coverage, Stressless, Sharded CI & GitHub Loop Workflows | `--coverage --min=85`, `--type-coverage --min=100`, `--mutate --min=80`, SHA-pinned CI/CD |

---

## 3. Bounded Iterative Verification Loop Blueprint (Local / CI Script)

Use a bounded verification script to prevent infinite loops while iterating toward green tests & static checks:

```bash
#!/usr/bin/env bash
set -euo pipefail

MAX_ITERATIONS="${MAX_ITERATIONS:-5}"
ITERATION=1

while [ "$ITERATION" -le "$MAX_ITERATIONS" ]; do
  echo "=== Verification Loop Iteration ${ITERATION}/${MAX_ITERATIONS} ==="
  if ./vendor/bin/pint --test \
    && ./vendor/bin/phpstan analyse --memory-limit=1G \
    && ./vendor/bin/pest --parallel; then
    echo "Loop converged cleanly on iteration ${ITERATION}."
    exit 0
  fi

  if [ "$ITERATION" -eq "$MAX_ITERATIONS" ]; then
    echo "Max iterations (${MAX_ITERATIONS}) reached — halting for human triage." >&2
    exit 1
  fi

  ITERATION=$((ITERATION + 1))
done
```

---

## 4. Self-Healing Scheduled Audit Loop Design

The bundled [`.github/workflows/scheduled-audit-loop.yml`](../../.github/workflows/scheduled-audit-loop.yml) demonstrates the canonical **deduplicated open/update/auto-close** pattern:
1. Runs weekly on a jittered cron schedule (`17 3 * * 1`, avoiding `:00` GitHub load spikes) plus `workflow_dispatch`.
2. Executes `node scripts/validate-plugin.mjs` capturing stdout/stderr into `${RUNNER_TEMP}/audit-report.txt`.
3. Searches open issues for the hidden marker `<!-- scheduled-audit-loop -->`:
   - **On failure**: updates the existing tracking issue (or creates one if none exists) with the trimmed diagnostic output and exact workflow run URL, then fails the workflow job.
   - **On recovery**: posts a green recovery comment with the passing run link and closes the open tracking issue (`state_reason: 'completed'`).

---

## 5. PR Triage Loop & Fork-Safety Pattern

The bundled [`.github/workflows/pr-triage-loop.yml`](../../.github/workflows/pr-triage-loop.yml) demonstrates safe PR automation:
- Runs on `pull_request` (NOT `pull_request_target`) with an explicit same-repo guard (`github.event.pull_request.head.repo.full_name == github.repository`).
- Performs zero untrusted repository checkout (uses GitHub REST API via SHA-pinned `actions/github-script@v9.0.0`).
- Automatically synchronizes `size/XS`–`size/XL` and `area/*` labels and updates a single idempotent `<!-- pr-triage-loop -->` summary comment on every push.
