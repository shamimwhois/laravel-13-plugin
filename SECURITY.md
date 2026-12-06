# Security Policy

## Supported Versions

Security fixes are applied to the latest release series on `main`:

| Version | Supported |
| :--- | :-: |
| `5.x` | Yes |
| `4.x` | Security fixes via `5.x` |
| `< 4.0` | No |

## Reporting a Vulnerability

If you discover a security vulnerability in the bundled tooling (`bin/cli.mjs`, `scripts/pre-write-guard.mjs`, `skills/laravel-security-guard/scripts/laravel-security-scan.mjs`, `.opencode/plugins/laravel-13-plugin.js`, or `.github/workflows/*.yml`), please report it privately via **[GitHub Security Advisories](https://github.com/shamimwhois/laravel-13-plugin/security/advisories/new)** rather than opening a public issue.

Please include:
- A concise description of the issue and affected file(s).
- Minimal reproduction steps or proof-of-concept input.
- Suggested remediation if available.

## Security Design & Bundled Defenses

- **Zero External Runtime Dependencies**: `bin/cli.mjs`, `index.js`, `.opencode/plugins/laravel-13-plugin.js`, `scripts/pre-write-guard.mjs`, `scripts/validate-plugin.mjs`, and `skills/laravel-security-guard/scripts/laravel-security-scan.mjs` run strictly on Node.js 22+ built-ins with no third-party npm supply chain.
- **Path-Containment Guards**: `bin/cli.mjs` enforces strict slug allowlists (`skills-catalog.json`) and canonical directory boundary assertions before any filesystem write or `--uninstall` removal, and updates shared rule files (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`) exclusively inside `<!-- BEGIN LARAVEL-13-PLUGIN --> ... <!-- END LARAVEL-13-PLUGIN -->` markers.
- **SHA-Pinned CI/CD Workflows**: Every GitHub Action in `.github/workflows/` is pinned to a full 40-character commit SHA with minimal top-level `permissions: contents: read` and fork-safe PR gating.
- **19-Point Laravel Static Security Scanner**: Run against any Laravel application locally or in CI:
  ```bash
  node skills/laravel-security-guard/scripts/laravel-security-scan.mjs /path/to/laravel-app --fail-on-high
  ```
