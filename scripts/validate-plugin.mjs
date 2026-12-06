#!/usr/bin/env node
/**
 * Laravel 13 & Polyglot PHP · Go · Rust · TS Universal Cross-IDE Package Validator & Smoke Suite
 * Zero-dependency Node.js ESM validator run locally and in GitHub Actions CI/CD.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const errors = [];

function assert(condition, message) {
  if (!condition) {
    errors.push(message);
  }
}

function readUtf8(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

// 1. Validate plugin.json & hooks.json
let pluginJson;
try {
  pluginJson = JSON.parse(readUtf8('plugin.json'));
} catch (err) {
  errors.push(`Invalid plugin.json: ${err.message}`);
}

if (pluginJson) {
  assert(typeof pluginJson.name === 'string' && pluginJson.name.length > 0, 'plugin.json missing name');
  assert(typeof pluginJson.displayName === 'string' && pluginJson.displayName.length > 0, 'plugin.json missing displayName');
  assert(/^\d+\.\d+\.\d+$/.test(String(pluginJson.version ?? '')), `plugin.json version must be SemVer, got: ${pluginJson.version}`);
  assert(typeof pluginJson.description === 'string' && pluginJson.description.length > 0, 'plugin.json missing description');
  assert(Array.isArray(pluginJson.suggestedPrompts) && pluginJson.suggestedPrompts.length > 0, 'plugin.json missing suggestedPrompts');
  if (pluginJson.logo) {
    assert(fs.existsSync(path.join(ROOT, pluginJson.logo)), `plugin.json logo missing: ${pluginJson.logo}`);
  }
}

let hooksJson;
try {
  hooksJson = JSON.parse(readUtf8('hooks.json'));
} catch (err) {
  errors.push(`Invalid hooks.json: ${err.message}`);
}

if (hooksJson) {
  const hookJsonStr = JSON.stringify(hooksJson);
  assert(hookJsonStr.includes('pre-write-guard.mjs'), 'hooks.json must reference scripts/pre-write-guard.mjs');
}

// 1b. Validate universal cross-IDE manifests & SemVer version parity
const crossIdeManifests = [
  'package.json',
  'skills-catalog.json',
  '.claude-plugin/plugin.json',
  '.claude-plugin/marketplace.json',
  '.cursor-plugin/plugin.json',
  '.codex-plugin/plugin.json',
  'gemini-extension.json',
];

const parsedManifests = {};
for (const relManifest of crossIdeManifests) {
  const abs = path.join(ROOT, relManifest);
  assert(fs.existsSync(abs), `Missing cross-IDE manifest: ${relManifest}`);
  if (!fs.existsSync(abs)) continue;
  try {
    const obj = JSON.parse(fs.readFileSync(abs, 'utf8'));
    parsedManifests[relManifest] = obj;
    if (relManifest === '.claude-plugin/marketplace.json') {
      const entry = obj.plugins?.[0];
      assert(entry?.version === pluginJson?.version, `${relManifest} plugin[0].version (${entry?.version}) != plugin.json (${pluginJson?.version})`);
    } else {
      assert(obj.version === pluginJson?.version, `${relManifest} version (${obj.version}) != plugin.json (${pluginJson?.version})`);
    }
  } catch (err) {
    errors.push(`Invalid JSON in ${relManifest}: ${err.message}`);
  }
}

for (const requiredFile of [
  'LICENSE',
  'AGENTS.md',
  'GEMINI.md',
  'index.js',
  'bin/cli.mjs',
  '.cursor/rules/laravel-13-polyglot.mdc',
  '.opencode/plugins/laravel-13-plugin.js',
  '.github/copilot-instructions.md',
]) {
  assert(fs.existsSync(path.join(ROOT, requiredFile)), `Missing universal package file: ${requiredFile}`);
}

// 2. Validate assets
const bannerPath = path.join(ROOT, 'assets', 'banner.png');
assert(fs.existsSync(bannerPath), 'Missing assets/banner.png');
if (fs.existsSync(bannerPath)) {
  const buf = fs.readFileSync(bannerPath);
  const isPng = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  assert(isPng, 'assets/banner.png does not have valid PNG magic bytes');
}
assert(fs.existsSync(path.join(ROOT, 'assets', 'logo.svg')), 'Missing assets/logo.svg');

// 3. Validate skills YAML frontmatter & directory parity
const skillsDir = path.join(ROOT, 'skills');
const skillDirs = fs
  .readdirSync(skillsDir)
  .filter((d) => fs.statSync(path.join(skillsDir, d)).isDirectory())
  .sort();

for (const dir of skillDirs) {
  const mdPath = path.join(skillsDir, dir, 'SKILL.md');
  if (!fs.existsSync(mdPath)) {
    errors.push(`Missing SKILL.md in skills/${dir}`);
    continue;
  }
  const txt = fs.readFileSync(mdPath, 'utf8');
  const fm = txt.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm) {
    errors.push(`Missing YAML frontmatter in skills/${dir}/SKILL.md`);
    continue;
  }
  const nameMatch = fm[1].match(/^name:\s*([a-z0-9]+(?:-[a-z0-9]+)*)$/m);
  const descMatch = fm[1].match(/^description:\s*(".*")$/m);
  const licenseMatch = fm[1].match(/^license:\s*MIT$/m);
  const metaVersionMatch = fm[1].match(/^\s*version:\s*"([^"]+)"$/m);
  assert(Boolean(nameMatch), `Invalid or non-spec frontmatter name in skills/${dir}/SKILL.md (expected lowercase slug matching folder)`);
  assert(Boolean(descMatch), `Frontmatter description must be a valid double-quoted YAML scalar in skills/${dir}/SKILL.md (prevents unquoted ':' and '#' parser errors in npx skills add)`);
  assert(Boolean(licenseMatch), `Missing license: MIT in skills/${dir}/SKILL.md frontmatter`);
  if (pluginJson?.version) {
    assert(
      metaVersionMatch && metaVersionMatch[1] === pluginJson.version,
      `metadata.version (${metaVersionMatch?.[1] ?? 'none'}) in skills/${dir}/SKILL.md != plugin.json (${pluginJson.version})`
    );
  }
  if (nameMatch && (nameMatch[1].trim() !== dir || nameMatch[1].length > 64)) {
    errors.push(`Frontmatter name "${nameMatch[1].trim()}" must match folder "skills/${dir}" and be <= 64 chars`);
  }
  if (descMatch) {
    try {
      const parsedDesc = JSON.parse(descMatch[1]);
      assert(
        typeof parsedDesc === 'string' && parsedDesc.length > 0 && parsedDesc.length <= 1024,
        `Frontmatter description length (${parsedDesc?.length}) out of 1..1024 bounds in skills/${dir}/SKILL.md`
      );
    } catch (err) {
      errors.push(`Invalid quoted description in skills/${dir}/SKILL.md: ${err.message}`);
    }
  }
}

// 3b. Validate skills-catalog.json 1:1 parity with skills/ directory and preset bundles
const catalogJson = parsedManifests['skills-catalog.json'];
if (catalogJson) {
  const catalogSlugs = (catalogJson.skills || []).map((s) => s.slug).sort();
  assert(
    JSON.stringify(catalogSlugs) === JSON.stringify(skillDirs),
    `skills-catalog.json skills (${catalogSlugs.length}) do not match skills/ directories (${skillDirs.length})`
  );
  const bundleCovered = (catalogJson.bundles || []).flatMap((b) => b.skills || []).sort();
  assert(
    JSON.stringify(bundleCovered) === JSON.stringify(skillDirs),
    `skills-catalog.json bundles must cover every skill exactly once (covered ${bundleCovered.length} vs ${skillDirs.length})`
  );
  assert(Array.isArray(catalogJson.agents) && catalogJson.agents.length >= 15, 'skills-catalog.json must declare at least 15 supported IDE/agent targets');
}

// 4. Validate agents exist & are linked in README.md
const agentsDir = path.join(ROOT, 'agents');
const agentFiles = fs.readdirSync(agentsDir).filter((f) => f.endsWith('.md')).sort();
assert(agentFiles.length >= 5, `Expected at least 5 engineering role agents, found ${agentFiles.length}`);

// 5. Walk all markdown files and verify fences, links, PHP inline-backslash hygiene, and Mermaid ERDs
const mdFiles = [];
function walkMarkdown(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMarkdown(full);
    else if (entry.name.endsWith('.md')) mdFiles.push(full);
  }
}
walkMarkdown(ROOT);

let relativeLinksChecked = 0;
let mermaidErDiagrams = 0;

// Inline TS import() type detector: matches direct annotations, compound generic types,
// type aliases, and `typeof import(...)` while permitting runtime code-splitting `import('./Page')`.
const INLINE_TS_IMPORT_TYPE_RE =
  /(?:\btypeof\s+import\s*\(\s*['"][^'"]+['"]\s*\)|\bimport\s*\(\s*['"][^'"]+['"]\s*\)\s*\.\s*[A-Za-z_$])/;

function hasInlineTsImportType(line) {
  if (/^\s*(\/\/|\/\*|\*)/.test(line)) return false;
  return INLINE_TS_IMPORT_TYPE_RE.test(line);
}

// Self-test inline TS import type detector (catches inline types, allows runtime lazy imports)
assert(hasInlineTsImportType("const u: import('./types').User = x;"), 'TS detector missed direct annotation');
assert(hasInlineTsImportType("function load(): Promise<import('./types').User>"), 'TS detector missed nested generic type');
assert(hasInlineTsImportType("type User = import('./types').User;"), 'TS detector missed type alias');
assert(hasInlineTsImportType("type Store = ReturnType<typeof import('./store').useAuth>;"), 'TS detector missed typeof import()');
assert(
  !hasInlineTsImportType("const Page = lazy(() => compact ? import('./Compact') : import('./Full'));"),
  'TS detector falsely rejected runtime conditional dynamic import()'
);

for (const file of mdFiles) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  const txt = fs.readFileSync(file, 'utf8');
  const lines = txt.split(/\r?\n/);

  let inFence = false;
  let fenceLang = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^```([a-zA-Z0-9_-]*)/);
    if (fenceMatch) {
      if (!inFence) {
        inFence = true;
        fenceLang = fenceMatch[1].toLowerCase();
      } else {
        inFence = false;
        fenceLang = '';
      }
      continue;
    }

    if (inFence && fenceLang === 'php') {
      if (/#\[\\(Override|NoDiscard|Deprecated|DelayedTargetValidation)\b/.test(line)) {
        errors.push(`Inline backslash attribute in ${rel}:${i + 1}: ${line.trim()}`);
      }
      if (!/^\s*(\/\/|\/\*|\*)/.test(line) && /\bnew\s+\\[A-Z]/.test(line)) {
        errors.push(`Inline backslash new FQCN in ${rel}:${i + 1}: ${line.trim()}`);
      }
    }

    if (inFence && ['ts', 'tsx', 'js', 'jsx', 'vue', 'svelte'].includes(fenceLang)) {
      if (hasInlineTsImportType(line)) {
        errors.push(`Inline TypeScript import() type annotation in ${rel}:${i + 1}: ${line.trim()}`);
      }
    }

    if (inFence && fenceLang === 'mermaid' && /^\s*erDiagram\b/.test(line)) {
      mermaidErDiagrams++;
    }
  }

  if (inFence) {
    errors.push(`Unbalanced markdown code fence in ${rel}`);
  }

  const stripped = txt.replace(/```[\s\S]*?```/g, '').replace(/`[^`\r\n]+`/g, '');
  const linkRe = /!?\[[^\]]*\]\(([^)]+)\)/g;
  let match;
  while ((match = linkRe.exec(stripped)) !== null) {
    const href = match[1].trim();
    if (!href || /^(https?:|mailto:|#|file:|customization:)/.test(href)) continue;
    const clean = href.split('#')[0];
    const target = path.resolve(path.dirname(file), clean);
    relativeLinksChecked++;
    if (!fs.existsSync(target)) {
      errors.push(`Broken relative link in ${rel} -> ${href}`);
    }
  }
}

assert(mermaidErDiagrams >= 2, `Expected at least 2 Mermaid erDiagram blocks, found ${mermaidErDiagrams}`);

// 6. Validate README anchors, guide coverage, and version parity with plugin.json & CHANGELOG.md
const readme = readUtf8('README.md');
const changelog = readUtf8('CHANGELOG.md');

if (pluginJson?.version) {
  assert(
    readme.includes(`version-${pluginJson.version}-`),
    `README.md version badge does not match plugin.json version (${pluginJson.version})`
  );
  const changelogTop = changelog.match(/^## \[(\d+\.\d+\.\d+)\]/m);
  assert(
    changelogTop && changelogTop[1] === pluginJson.version,
    `CHANGELOG.md top release (${changelogTop?.[1] ?? 'none'}) does not match plugin.json version (${pluginJson.version})`
  );
}

const headings = new Set();
for (const line of readme.split(/\r?\n/)) {
  const hm = line.match(/^#{1,6}\s+(.+)$/);
  if (hm) {
    const slug = hm[1]
      .trim()
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/ /g, '-');
    headings.add(slug);
  }
}

let readmeAnchorsChecked = 0;
const anchorRe = /href="#([^"]+)"/g;
let am;
while ((am = anchorRe.exec(readme)) !== null) {
  readmeAnchorsChecked++;
  if (!headings.has(am[1])) {
    errors.push(`Broken README anchor #${am[1]}`);
  }
}

const archGuides = fs
  .readdirSync(path.join(ROOT, 'docs', 'architecture'))
  .filter((f) => f.endsWith('.md'))
  .sort();

for (const guide of archGuides) {
  assert(readme.includes(`docs/architecture/${guide}`), `Architecture guide not linked in README.md: ${guide}`);
}

const testingGuides = fs
  .readdirSync(path.join(ROOT, 'docs', 'testing'))
  .filter((f) => f.endsWith('.md'))
  .sort();

for (const guide of testingGuides) {
  assert(readme.includes(`docs/testing/${guide}`), `Testing guide not linked in README.md: ${guide}`);
}

for (const dir of skillDirs) {
  assert(readme.includes(`skills/${dir}/SKILL.md`), `Skill not linked in README.md: skills/${dir}/SKILL.md`);
}

for (const agentFile of agentFiles) {
  assert(readme.includes(`agents/${agentFile}`), `Agent not linked in README.md: agents/${agentFile}`);
}

// 6b. Validate GitHub Actions workflows enforce full 40-char SHA pinning & top-level permissions
const workflowsDir = path.join(ROOT, '.github', 'workflows');
const workflowFiles = fs.existsSync(workflowsDir)
  ? fs.readdirSync(workflowsDir).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml')).sort()
  : [];
assert(workflowFiles.length >= 4, `Expected at least 4 GitHub loop workflows, found ${workflowFiles.length}`);

for (const wf of workflowFiles) {
  const wfText = fs.readFileSync(path.join(workflowsDir, wf), 'utf8');
  assert(/^permissions:\s*$/m.test(wfText), `Workflow .github/workflows/${wf} must declare explicit top-level permissions`);
  const usesRe = /^\s*-?\s*uses:\s*([^\s#]+)/gm;
  let um;
  while ((um = usesRe.exec(wfText)) !== null) {
    const ref = um[1].trim();
    if (ref.startsWith('./')) continue;
    assert(
      /^[^@]+@[0-9a-f]{40}$/i.test(ref),
      `Workflow .github/workflows/${wf} must SHA-pin action (40-hex SHA), got: ${ref}`
    );
  }
}

// 7. Syntax-check all bundled JS/MJS scripts and entrypoints
const mjsScripts = [
  'bin/cli.mjs',
  'index.js',
  '.opencode/plugins/laravel-13-plugin.js',
  'scripts/pre-write-guard.mjs',
  'scripts/validate-plugin.mjs',
  'skills/laravel-security-guard/scripts/laravel-security-scan.mjs',
];

for (const relScript of mjsScripts) {
  const absScript = path.join(ROOT, relScript);
  assert(fs.existsSync(absScript), `Missing script: ${relScript}`);
  if (fs.existsSync(absScript)) {
    const check = spawnSync(process.execPath, ['--check', absScript], { encoding: 'utf8' });
    if (check.status !== 0) {
      errors.push(`Node syntax check failed for ${relScript}: ${check.stderr || check.stdout}`);
    }
  }
}

// 8. Functional smoke tests for PreToolUse guard & 19-point static scanner
const smokeStartErrors = errors.length;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'laravel-plugin-ci-'));
try {
  const guardScript = path.join(ROOT, 'scripts', 'pre-write-guard.mjs');
  const scannerScript = path.join(ROOT, 'skills', 'laravel-security-guard', 'scripts', 'laravel-security-scan.mjs');

  const runGuard = (targetRelPath, content) => {
    const payload = JSON.stringify({
      cwd: tmpDir,
      workspacePaths: [tmpDir],
      toolCall: {
        args: {
          Path: path.join(tmpDir, targetRelPath),
          Content: content,
        },
      },
    });
    const res = spawnSync(process.execPath, [guardScript], { input: payload, encoding: 'utf8' });
    assert(res.status === 0, `pre-write-guard exited ${res.status}: ${res.stderr}`);
    try {
      return JSON.parse((res.stdout || '').trim());
    } catch {
      errors.push(`pre-write-guard emitted non-JSON stdout: ${res.stdout}`);
      return null;
    }
  };

  // 8a. Must flag SQLi + disabled TLS
  const unsafeRes = runGuard(
    'app/Http/Controllers/ReportController.php',
    '<?php\nDB::raw("SELECT * FROM users WHERE id = $id");\nHttp::withoutVerifying()->get($url);\n'
  );
  assert(
    unsafeRes?.decision === 'ask' &&
      String(unsafeRes.reason).includes('#1 SQL Injection') &&
      String(unsafeRes.reason).includes('#19b HTTPS / TLS Verification Disabled'),
    `pre-write-guard failed to flag SQLi + TLS bypass: ${JSON.stringify(unsafeRes)}`
  );

  // 8b. Must block tests/../app traversal bypass
  const traversalRes = runGuard(
    'tests/../app/Http/Controllers/BypassController.php',
    '<?php\nDB::raw("SELECT * FROM orders WHERE id = $id");\n'
  );
  assert(
    traversalRes?.decision === 'ask',
    `pre-write-guard allowed tests/../app traversal bypass: ${JSON.stringify(traversalRes)}`
  );

  // 8b-2. Must flag Laravel 13 preventRequestForgery(except: ['*']) wildcard CSRF bypass
  const csrfL13Res = runGuard(
    'bootstrap/app.php',
    "<?php\n\$middleware->preventRequestForgery(except: ['*']);\n"
  );
  assert(
    csrfL13Res?.decision === 'ask' && String(csrfL13Res.reason).includes('#3 CSRF Bypass'),
    `pre-write-guard failed to flag Laravel 13 preventRequestForgery wildcard: ${JSON.stringify(csrfL13Res)}`
  );

  // 8c. Must allow clean parameterized PHP
  const safeRes = runGuard(
    'app/Http/Controllers/SafeController.php',
    "<?php\ndeclare(strict_types=1);\nDB::select('SELECT id FROM orders WHERE tenant_id = ? AND id = ?', [$tenantId, $id]);\n"
  );
  assert(safeRes?.decision === 'allow', `pre-write-guard false-positived on clean PHP: ${JSON.stringify(safeRes)}`);

  // 8d. Static scanner smoke test (vulnerable fixture: SQLi + Laravel 13 wildcard CSRF bypass)
  const vulnDir = path.join(tmpDir, 'vuln-app', 'app', 'Http', 'Controllers');
  const vulnBootstrapDir = path.join(tmpDir, 'vuln-app', 'bootstrap');
  fs.mkdirSync(vulnDir, { recursive: true });
  fs.mkdirSync(vulnBootstrapDir, { recursive: true });
  fs.writeFileSync(
    path.join(vulnDir, 'UnsafeController.php'),
    '<?php\nDB::raw("SELECT * FROM users WHERE email = $email");\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(vulnBootstrapDir, 'app.php'),
    "<?php\n\$middleware->preventRequestForgery(except: ['*']);\n",
    'utf8'
  );
  const vulnScan = spawnSync(process.execPath, [scannerScript, path.join(tmpDir, 'vuln-app'), '--json'], {
    encoding: 'utf8',
  });
  assert(vulnScan.status === 0, `laravel-security-scan failed on vuln fixture: ${vulnScan.stderr}`);
  try {
    const parsed = JSON.parse(vulnScan.stdout);
    const ruleIds = Array.isArray(parsed.findings) ? parsed.findings.map((f) => f.ruleId) : [];
    assert(
      Array.isArray(parsed.findings) &&
        parsed.findings.length >= 2 &&
        ruleIds.includes('SQLI-001') &&
        ruleIds.includes('CSRF-001'),
      `laravel-security-scan expected SQLI-001 + CSRF-001 findings on vulnerable fixture, got: ${JSON.stringify(ruleIds)}`
    );
  } catch (err) {
    errors.push(`laravel-security-scan returned invalid JSON on vuln fixture: ${err.message}`);
  }

  // 8e. Static scanner smoke test (clean fixture with --fail-on-high)
  const cleanDir = path.join(tmpDir, 'clean-app', 'app', 'Http', 'Controllers');
  fs.mkdirSync(cleanDir, { recursive: true });
  fs.writeFileSync(
    path.join(cleanDir, 'HealthController.php'),
    "<?php\ndeclare(strict_types=1);\nfinal class HealthController { public function __invoke(): array { return ['ok' => true]; } }\n",
    'utf8'
  );
  const cleanScan = spawnSync(
    process.execPath,
    [scannerScript, path.join(tmpDir, 'clean-app'), '--json', '--fail-on-high'],
    { encoding: 'utf8' }
  );
  assert(cleanScan.status === 0, `laravel-security-scan exited ${cleanScan.status} on clean fixture: ${cleanScan.stderr}`);

  // 8f. Universal CLI installer smoke tests (--list, --all one-click, selective bundle/skill, non-destructive rules & --uninstall)
  const cliScript = path.join(ROOT, 'bin', 'cli.mjs');
  const listRun = spawnSync(process.execPath, [cliScript, '--list', '--json'], { encoding: 'utf8' });
  assert(listRun.status === 0, `bin/cli.mjs --list --json failed: ${listRun.stderr}`);
  try {
    const listed = JSON.parse(listRun.stdout);
    assert(listed.skills?.length === skillDirs.length, `CLI --list skill count mismatch: ${listed.skills?.length}`);
    assert(listed.bundles?.length === 6, `CLI --list expected 6 bundles, got ${listed.bundles?.length}`);
  } catch (err) {
    errors.push(`CLI --list returned invalid JSON: ${err.message}`);
  }

  const cliWorkspace = path.join(tmpDir, 'cli-full-workspace');
  fs.mkdirSync(cliWorkspace, { recursive: true });
  fs.writeFileSync(path.join(cliWorkspace, 'AGENTS.md'), '# Existing User Rules\nKeep my custom note.\n', 'utf8');

  const fullInstall = spawnSync(
    process.execPath,
    [
      cliScript,
      '--all',
      '-a',
      'cursor,opencode,claude-code',
      '--with-rules',
      '--with-agents',
      '--with-hooks',
      '--target',
      cliWorkspace,
      '--yes',
      '--json',
    ],
    { encoding: 'utf8' }
  );
  assert(fullInstall.status === 0, `CLI one-click full install failed: ${fullInstall.stderr}`);
  assert(
    fs.existsSync(path.join(cliWorkspace, '.agents', 'skills', 'laravel-best-practices', 'SKILL.md')),
    'CLI full install missing .agents/skills/laravel-best-practices/SKILL.md'
  );
  assert(
    fs.existsSync(path.join(cliWorkspace, '.claude', 'skills', 'pest-testing', 'SKILL.md')),
    'CLI full install missing .claude/skills/pest-testing/SKILL.md'
  );
  assert(
    fs.existsSync(path.join(cliWorkspace, '.cursor', 'rules', 'laravel-13-polyglot.mdc')),
    'CLI full install missing .cursor/rules/laravel-13-polyglot.mdc'
  );
  assert(
    fs.existsSync(path.join(cliWorkspace, '.claude', 'agents', 'laravel-architect.md')),
    'CLI full install missing .claude/agents/laravel-architect.md'
  );
  const installedHooks = fs.readFileSync(path.join(cliWorkspace, '.agents', 'hooks', 'hooks.json'), 'utf8');
  assert(
    installedHooks.includes('./.agents/hooks/pre-write-guard.mjs'),
    'CLI full install did not rewrite hooks.json command path to ./.agents/hooks/pre-write-guard.mjs'
  );
  const syncedAgentsMd = fs.readFileSync(path.join(cliWorkspace, 'AGENTS.md'), 'utf8');
  assert(
    fs.existsSync(path.join(cliWorkspace, '.agents', 'rules', 'laravel-13-rules.md')),
    'CLI full install missing .agents/rules/laravel-13-rules.md'
  );
  assert(
    syncedAgentsMd.includes('Keep my custom note.') &&
      syncedAgentsMd.includes('<!-- BEGIN LARAVEL-13-PLUGIN -->') &&
      syncedAgentsMd.includes('.agents/rules/laravel-13-rules.md'),
    'CLI full install did not non-destructively preserve existing AGENTS.md user rules with lean bootstrap block'
  );

  // Selective bundle + individual skill install
  const selectiveWorkspace = path.join(tmpDir, 'cli-selective-workspace');
  fs.mkdirSync(selectiveWorkspace, { recursive: true });
  const selectiveInstall = spawnSync(
    process.execPath,
    [
      cliScript,
      '--bundle',
      'ai-mcp',
      '--skill',
      'pest-testing',
      '-a',
      'windsurf',
      '--no-rules',
      '--no-agents',
      '--target',
      selectiveWorkspace,
      '--yes',
      '--json',
    ],
    { encoding: 'utf8' }
  );
  assert(selectiveInstall.status === 0, `CLI selective install failed: ${selectiveInstall.stderr}`);
  const windsurfInstalled = fs.readdirSync(path.join(selectiveWorkspace, '.windsurf', 'skills')).sort();
  assert(
    JSON.stringify(windsurfInstalled) === JSON.stringify(['laravel-ai-sdk', 'laravel-mcp', 'pest-testing']),
    `CLI selective install mismatch: ${JSON.stringify(windsurfInstalled)}`
  );

  // Clean uninstall must remove skills + plugin rule block while preserving user AGENTS.md content
  const uninstallRun = spawnSync(
    process.execPath,
    [
      cliScript,
      '--uninstall',
      '--all',
      '-a',
      'cursor,opencode,claude-code',
      '--with-rules',
      '--with-agents',
      '--with-hooks',
      '--target',
      cliWorkspace,
      '--yes',
      '--json',
    ],
    { encoding: 'utf8' }
  );
  assert(uninstallRun.status === 0, `CLI uninstall failed: ${uninstallRun.stderr}`);
  assert(
    !fs.existsSync(path.join(cliWorkspace, '.agents', 'skills', 'laravel-best-practices')),
    'CLI uninstall did not remove .agents/skills/laravel-best-practices'
  );
  const postUninstallAgentsMd = fs.readFileSync(path.join(cliWorkspace, 'AGENTS.md'), 'utf8');
  assert(
    !fs.existsSync(path.join(cliWorkspace, '.agents', 'rules', 'laravel-13-rules.md')),
    'CLI uninstall did not remove .agents/rules/laravel-13-rules.md'
  );
  assert(
    postUninstallAgentsMd.includes('Keep my custom note.') && !postUninstallAgentsMd.includes('<!-- BEGIN LARAVEL-13-PLUGIN -->'),
    'CLI uninstall failed to preserve custom AGENTS.md text or strip plugin marker block'
  );

  // 8g. OpenCode V1 & V2 plugin smoke test
  const openCodeMod = await import(pathToFileURL(path.join(ROOT, 'index.js')).href);
  assert(openCodeMod.default?.id === 'laravel-13-plugin', 'OpenCode default export missing id: laravel-13-plugin');
  const v1Plugin = await openCodeMod.Laravel13Plugin();
  const mockV1Config = {};
  await v1Plugin.config(mockV1Config);
  assert(
    Array.isArray(mockV1Config.skills?.paths) && mockV1Config.skills.paths.length === 1,
    'OpenCode V1 config hook did not register skills directory'
  );
  const registeredV2 = [];
  await openCodeMod.setup({
    skill: {
      transform: async (fn) => {
        fn({ add: (skill) => registeredV2.push(skill.id) });
      },
    },
  });
  assert(
    registeredV2.length === skillDirs.length,
    `OpenCode V2 setup registered ${registeredV2.length} skills, expected ${skillDirs.length}`
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

const summary = {
  version: pluginJson?.version ?? null,
  skills: skillDirs.length,
  agents: agentFiles.length,
  archGuides: archGuides.length,
  testingGuides: testingGuides.length,
  crossIdeManifestsChecked: crossIdeManifests.length,
  mdFiles: mdFiles.length,
  relativeLinksChecked,
  readmeAnchorsChecked,
  mermaidErDiagrams,
  mjsScriptsChecked: mjsScripts.length,
  workflowsChecked: workflowFiles.length,
  securitySmokeTests:
    errors.length === smokeStartErrors ? 'passed (PreToolUse + Scanner + CLI Installer + OpenCode V1/V2)' : 'failed',
  errors,
};

console.log(JSON.stringify(summary, null, 2));

if (errors.length > 0) {
  process.exit(1);
}
