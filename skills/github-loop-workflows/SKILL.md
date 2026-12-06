---
name: github-loop-workflows
description: "Master guide to GitHub All-Loop Systems & Autonomous Engineering Feedback Workflows. Covers the 6 Core Engineering Loops (Inner Dev Verification Loop, Bounded Ralph Iterative Agent Loop, PR Triage & Review Loop, Tag-Verified Release CD Loop, Scheduled Health/Drift/Security Audit Loop with deduplicated issue auto-open/auto-close, and Telemetry-to-Regression Incident Loop), SHA-pinned least-privilege GitHub Actions security, fork-safe triggers, concurrency controls, and multi-role engineering delegation."
license: MIT
metadata:
  author: shamimwhois
  version: "5.0.0"
  category: polyglot-devops
---

# GitHub All-Loop Systems & Autonomous Engineering Feedback Workflows

This skill defines production-grade **closed-loop engineering automation** on GitHub Actions and local agent workflows — ensuring every commit, PR, release, dependency bump, and scheduled audit feeds verified signals back into the codebase safely and deterministically.

> **Master Guide**: See [`docs/architecture/github-loop-systems-and-workflows.md`](../../docs/architecture/github-loop-systems-and-workflows.md) for complete workflow blueprints, the **6 Core Engineering Loops** architecture diagram, bounded Ralph iterative loop contracts, fork-safe PR triage patterns, and multi-role handoff protocols.

---

## 1. The 6 Closed Engineering Feedback Loops

```mermaid
flowchart TD
    L1["1. Inner Dev Loop<br/>Edit -> Lint/Type -> Test -> Security Scan"] --> L2["2. Bounded Agent Loop (Ralph)<br/>Plan -> Execute -> Verify Predicate -> Cap Max Iterations"]
    L2 --> L3["3. PR Triage & Review Loop<br/>Auto-Label Size/Area -> Sharded CI -> CodeRabbit Review -> Fix"]
    L3 --> L4["4. Release CD Loop<br/>SemVer Tag -> Full Validate -> Extract CHANGELOG -> Publish Release"]
    L4 --> L5["5. Scheduled Audit & Drift Loop<br/>Weekly Cron -> Health/CVE/Link Scan -> Deduplicated Issue -> Auto-Close on Fix"]
    L5 --> L6["6. Telemetry & Incident Loop<br/>OTel Error Budget Alert -> Failing Regression Test -> Patch -> Postmortem"]
    L6 -.-> L1
```

---

## 2. Live Loop Workflows Bundled in This Repository (`.github/workflows/`)

| Workflow | Trigger | Loop Purpose & Safety Controls |
| :--- | :--- | :--- |
| [`ci.yml`](../../.github/workflows/ci.yml) | `push` (`main`), `pull_request` (`main`), `workflow_dispatch` | Continuous Validation Loop (`node scripts/validate-plugin.mjs`: manifests, SemVer parity, 35 skills, 32+ guides, links, fences, PHP hygiene, `PreToolUse` & 19-point scanner smoke tests). Cancels stale PR runs cleanly. |
| [`pr-triage-loop.yml`](../../.github/workflows/pr-triage-loop.yml) | `pull_request` (`opened`, `synchronize`, `reopened`) | Automated PR Size (`size/XS`–`XL`) & Area (`area/ai-sdk`, `area/go`, `area/rust`, `area/database`, `area/security`, `area/testing`, `area/ci-cd`) labeling + idempotent triage comment (`<!-- pr-triage-loop -->`). Fork-safe permission guard (`head.repo.full_name == github.repository`). |
| [`release.yml`](../../.github/workflows/release.yml) | `push` tags (`v*.*.*`), `workflow_dispatch` | Tag-Verified Continuous Delivery Loop: validates SemVer tag format, runs full validator, verifies tag matches `plugin.json`, extracts notes from `CHANGELOG.md`, and creates/updates the GitHub Release idempotently. |
| [`scheduled-audit-loop.yml`](../../.github/workflows/scheduled-audit-loop.yml) | `schedule` (`17 3 * * 1`), `workflow_dispatch` | Weekly Self-Healing Health & Drift Audit Loop: runs full validation suite; opens or updates ONE deduplicated tracking issue (`<!-- scheduled-audit-loop -->`) on failure and auto-closes it when green again. |
| [`dependabot.yml`](../../.github/dependabot.yml) | Monthly schedule | Dependency Freshness Loop keeping SHA-pinned `github-actions` automatically up to date. |

---

## 3. Bounded Iterative Agent Loop Contract (Ralph / Self-Healing Dev Loop)

Whenever running an autonomous multi-iteration coding or test-fixing loop (locally or in CI), enforce these **6 non-negotiable safety invariants**:

1. **Explicit Machine-Verifiable Completion Predicate**: Define an exact exit-code-0 command (`./vendor/bin/pest && ./vendor/bin/phpstan analyse && node scripts/validate-plugin.mjs`) before starting iteration 1.
2. **Hard Iteration & Time Budget**: Always cap iterations (`MAX_ITERATIONS=5`–`10`) and job timeouts (`timeout-minutes: 10`–`20`) — never allow unbounded `while true` loops.
3. **Deterministic Failure-Feedback Injection**: Feed only the concrete failing test/lint/review output from iteration $N$ into iteration $N+1$, never blind retries.
4. **Git Checkpoint Per Green Step**: Commit or stash clean milestones so any broken iteration reverts cleanly with zero lost work.
5. **Stagnation Circuit Breaker**: Stop and escalate to a human reviewer if the same error signature repeats across 2 consecutive iterations.
6. **Human Approval Gate for High-Impact Actions**: Never allow autonomous loops to force-push `main`, bypass branch protection, disable security checks, or deploy to production without explicit human approval.

---

## 4. Non-Negotiable GitHub Actions Security Rules

- **Pin EVERY Action to a Full 40-Character Commit SHA** with a version comment (e.g., `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1`) — never mutable `@main` or unpinned major tags in production workflows.
- **Minimal Top-Level Permissions**: Always set top-level `permissions: { contents: read }` and grant write scopes (`issues: write`, `pull-requests: write`, `contents: write`) strictly at the individual job level.
- **Zero Expression Injection**: NEVER interpolate `${{ github.event.* }}` or `${{ inputs.* }}` directly inside `run:` bash scripts; ALWAYS pass them through `env:` variables and quote `"$VAR"`.
- **No `pull_request_target` with Untrusted Checkout**: Keep PR automation on `pull_request` with an explicit same-repo guard (`github.event.pull_request.head.repo.full_name == github.repository`) so fork PRs never execute with write credentials.
- **Idempotent Bot Comments & Issues**: Always embed a hidden HTML marker (`<!-- workflow-marker -->`) and update the existing comment/issue in place instead of spamming duplicate entries.
