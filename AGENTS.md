# Laravel 13 & Polyglot PHP · Go · Rust · TS — Universal Agent Instructions

This repository is a universal multi-IDE, multi-agent engineering package (`v5.0.0`) compatible with **Antigravity**, **`npx skills add` (`skills.sh`)**, **Cursor**, **OpenCode**, **Claude Code**, **OpenAI Codex**, **Google Gemini CLI**, **GitHub Copilot**, **Windsurf**, **Cline**, **Roo Code**, **Kiro CLI**, **Trae**, and 79+ Agent Skills-compatible agents.

## Mandatory Operating Contract

1. **Always-On Rules (30 Rules)**: Follow [`rules/AGENTS.md`](rules/AGENTS.md) as the canonical engineering rulebook across PHP 8.5/8.6, Laravel 13, Official Laravel Go (`go.laravel.com v0.2` / Go 1.27), Official Laravel Rust (`laravel-rust 0.2` / Rust 2024), Modern Frontend & Full-Stack TypeScript (strict top-level imports, zero inline `import(...)` types, centralized typed routes & Laravel Wayfinder), `laravel/ai` `1.x`, `laravel/mcp`, Pest 4, MySQL 8.4 LTS / PostgreSQL ERDs, Fintech Payments, System Design Mindmaps, 19-Point Security Guard, and SHA-pinned GitHub Loop workflows.
2. **Progressive-Disclosure Skills (`skills/*/SKILL.md`)**: Load the matching skill from `skills/` (indexed in [`skills-catalog.json`](skills-catalog.json)) before implementing or auditing any specialized domain task.
3. **Engineering Role Subagents (`agents/*.md`)**: Delegate complex domain work across the 5 specialized roles (`laravel-architect`, `laravel-security-auditor`, `polyglot-systems-architect`, `ai-ml-platform-engineer`, `staff-qa-sre-engineer`).
4. **Master Guides (`docs/`)**: Reference the 33 architectural guides in `docs/architecture/` and 3 testing/security verification guides in `docs/testing/` when deeper blueprints, ERDs, or runbooks are needed.
5. **Automated Validation & Security Scanning**:
   - Validate this package: `node scripts/validate-plugin.mjs`
   - Run the 19-point static security scanner on any Laravel repository: `node skills/laravel-security-guard/scripts/laravel-security-scan.mjs <path> --fail-on-high`
   - Install or select skills interactively across editors: `npx skills add https://github.com/shamimwhois/laravel-13-plugin` or `node bin/cli.mjs`
