## Summary

<!-- Concise summary of what this PR introduces or fixes. -->

## Key Changes

- [ ] Skills (`skills/*/SKILL.md`)
- [ ] Architectural & Testing Guides (`docs/architecture/*.md`, `docs/testing/*.md`)
- [ ] Always-On Rules (`rules/AGENTS.md`)
- [ ] Engineering Role Subagents (`agents/*.md`)
- [ ] Hooks, Validator & Static Scanner (`hooks.json`, `scripts/`)
- [ ] GitHub All-Loop Workflows (`.github/workflows/*.yml`, `.github/dependabot.yml`)
- [ ] Manifest, Banner & Docs (`plugin.json`, `assets/banner.png`, `README.md`, `CHANGELOG.md`)

## Security & Quality Checklist

- [ ] All PHP examples include `declare(strict_types=1);` and explicit sorted top-level imports (zero inline leading backslashes).
- [ ] All TypeScript/JS/Vue/React/Nest examples keep imports strictly at the top of the file (zero inline `import(...)` type annotations) and use typed routes.
- [ ] All GitHub Actions in `.github/workflows/*.yml` are pinned to full 40-character commit SHAs with explicit top-level `permissions:`.
- [ ] `node scripts/validate-plugin.mjs` passes with **0 errors** (including `plugin.json`/`README.md`/`CHANGELOG.md` SemVer parity, links, fences, TS inline-import self-tests, and `PreToolUse` + 19-point scanner smoke tests).
- [ ] Authenticated CodeRabbit CLI review completed and all actionable findings resolved.
