# Contributing to Laravel 13 & Polyglot Universal Multi-IDE Package

Thank you for helping improve [`laravel-13-plugin`](https://github.com/shamimwhois/laravel-13-plugin)!

## Prerequisites

- **Node.js 22+** (zero external npm dependencies required)
- **Git**

## Authoring Standards

1. **Strict Agent Skills Frontmatter (`skills/<slug>/SKILL.md`)**:
   - `name` must be a lowercase hyphenated slug matching its parent directory (`^[a-z0-9]+(-[a-z0-9]+)*$`, `<= 64` chars).
   - `description` must be a valid **double-quoted YAML scalar** (`<= 1024` chars) so colons (`: `) and hashes (`#[Attribute]`) never break strict YAML parsers such as `npx skills add`.
   - Include `license: MIT` and `metadata` (`author`, `version`, `category`) matching [`skills-catalog.json`](skills-catalog.json) and [`plugin.json`](plugin.json).
2. **Code Hygiene Inside Guides & Skills**:
   - **PHP**: Every PHP example must use `declare(strict_types=1);` and sorted explicit top-level `use` imports (zero inline leading backslashes like `\DateTime`).
   - **TypeScript / JavaScript / Vue / Svelte**: Place all imports strictly at the top of the file (`verbatimModuleSyntax: true`, zero inline `import('...').Type` annotations) and use typed route helpers.
   - **GitHub Actions**: Pin every external action in `.github/workflows/*.yml` to a full 40-character commit SHA and declare explicit minimal top-level `permissions:`.
3. **Cross-IDE Manifest SemVer Parity**:
   - Any release bump must keep versions synchronized across `plugin.json`, `package.json`, `skills-catalog.json`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `.cursor-plugin/plugin.json`, `.codex-plugin/plugin.json`, `gemini-extension.json`, all `skills/*/SKILL.md` `metadata.version` fields, `README.md`, and `CHANGELOG.md`.

## Local Verification Before Opening a Pull Request

Run the full zero-dependency validator and verify live `npx skills add` discovery:

```bash
# 1. Full manifest, frontmatter, link, anchor, TS/PHP hygiene, CLI & OpenCode smoke suite
node scripts/validate-plugin.mjs

# 2. Confirm npx skills add discovers every skill cleanly with zero warnings
npx skills add . --list

# 3. Verify npm package contents
npm pack --dry-run
```

## Pull Request Workflow

1. Create a focused feature or fix branch from `main`.
2. Fill out [`.github/pull_request_template.md`](.github/pull_request_template.md) completely.
3. Ensure both automated checks pass (`CI` and `PR Triage Loop`).
