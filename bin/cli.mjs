#!/usr/bin/env node
/**
 * Laravel 13 & Polyglot PHP · Go · Rust · TS — Universal Cross-IDE Installer CLI
 *
 * Zero-dependency Node 22+ interactive & one-click installer for:
 * - Cursor, OpenCode, Claude Code, OpenAI Codex, Antigravity, GitHub Copilot,
 *   Gemini CLI, Windsurf, Cline, Roo Code, Kiro CLI, Trae, Amp, Goose, Zed & Universal.
 *
 * Supports:
 * - One-click full installation (`--all`)
 * - Curated preset bundle installation (`--bundle core,security-testing`)
 * - Granular individual skill selection (`--skill laravel-best-practices,pest-testing`)
 * - Interactive multi-select wizard when run in a terminal without selection flags
 * - Non-destructive marker-delimited rule syncing, 5 engineering role subagents & security scanner
 * - Clean uninstall (`--uninstall`)
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const CATALOG_PATH = path.join(REPO_ROOT, 'skills-catalog.json');
const RULES_SOURCE = path.join(REPO_ROOT, 'rules', 'AGENTS.md');
const CURSOR_RULE_SOURCE = path.join(REPO_ROOT, '.cursor', 'rules', 'laravel-13-polyglot.mdc');
const AGENTS_SOURCE_DIR = path.join(REPO_ROOT, 'agents');
const HOOKS_SOURCE = path.join(REPO_ROOT, 'hooks.json');
const GUARD_SCRIPT_SOURCE = path.join(REPO_ROOT, 'scripts', 'pre-write-guard.mjs');

const MARKER_START = '<!-- BEGIN LARAVEL-13-PLUGIN -->';
const MARKER_END = '<!-- END LARAVEL-13-PLUGIN -->';
const SAFE_SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Load and parse skills-catalog.json.
 */
function loadCatalog() {
  if (!fs.existsSync(CATALOG_PATH)) {
    throw new Error(`Missing catalog file: ${CATALOG_PATH}`);
  }
  return JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
}

/**
 * Expand leading ~/ into home directory cleanly.
 *
 * @param {string} rawPath
 * @param {string} homeDir
 * @returns {string}
 */
function expandHome(rawPath, homeDir) {
  if (rawPath === '~') {
    return homeDir;
  }
  if (rawPath.startsWith('~/') || rawPath.startsWith('~\\')) {
    return path.join(homeDir, rawPath.slice(2));
  }
  return rawPath;
}

/**
 * Assert that targetPath stays strictly inside baseDir (path traversal defense).
 *
 * @param {string} baseDir
 * @param {string} targetPath
 * @returns {string}
 */
function assertWithinBase(baseDir, targetPath) {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  const rel = path.relative(resolvedBase, resolvedTarget);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Refusing path outside allowed base (${resolvedBase}): ${resolvedTarget}`);
  }
  return resolvedTarget;
}

/**
 * Safe wildcard matching (* only) without regex catastrophic backtracking.
 *
 * @param {string} pattern
 * @param {string} candidate
 * @returns {boolean}
 */
function wildcardMatches(pattern, candidate) {
  if (!pattern.includes('*')) {
    return pattern === candidate;
  }
  const parts = pattern.split('*').filter((segment, idx, arr) => segment.length > 0 || idx === 0 || idx === arr.length - 1);
  let cursor = 0;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part === '') {
      continue;
    }
    if (i === 0 && !pattern.startsWith('*')) {
      if (!candidate.startsWith(part)) {
        return false;
      }
      cursor = part.length;
      continue;
    }
    if (i === parts.length - 1 && !pattern.endsWith('*')) {
      return candidate.endsWith(part) && candidate.length - part.length >= cursor;
    }
    const found = candidate.indexOf(part, cursor);
    if (found === -1) {
      return false;
    }
    cursor = found + part.length;
  }
  return true;
}

/**
 * Parse CLI flags cleanly with zero external dependencies.
 *
 * @param {string[]} argv
 */
function parseArgs(argv) {
  const opts = {
    command: 'install',
    all: false,
    bundles: [],
    skills: [],
    agents: [],
    scope: 'project',
    targetDir: process.cwd(),
    withRules: null,
    withAgents: null,
    withHooks: null,
    dryRun: false,
    yes: false,
    list: false,
    uninstall: false,
    json: false,
    help: false,
    version: false,
  };

  const splitValues = (raw) =>
    raw
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === 'list' && i === 0) {
      opts.list = true;
      continue;
    }
    if ((arg === 'uninstall' || arg === 'remove') && i === 0) {
      opts.uninstall = true;
      continue;
    }
    if ((arg === 'install' || arg === 'add') && i === 0) {
      opts.command = 'install';
      continue;
    }

    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '-v' || arg === '--version') {
      opts.version = true;
    } else if (arg === '-l' || arg === '--list') {
      opts.list = true;
    } else if (arg === '--all') {
      opts.all = true;
    } else if (arg === '-g' || arg === '--global') {
      opts.scope = 'global';
    } else if (arg === '-p' || arg === '--project') {
      opts.scope = 'project';
    } else if (arg === '--with-rules') {
      opts.withRules = true;
    } else if (arg === '--no-rules') {
      opts.withRules = false;
    } else if (arg === '--with-agents') {
      opts.withAgents = true;
    } else if (arg === '--no-agents') {
      opts.withAgents = false;
    } else if (arg === '--with-hooks') {
      opts.withHooks = true;
    } else if (arg === '--no-hooks') {
      opts.withHooks = false;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '-y' || arg === '--yes') {
      opts.yes = true;
    } else if (arg === '--uninstall' || arg === '--remove') {
      opts.uninstall = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '-b' || arg === '--bundle' || arg === '--bundles') {
      const next = argv[++i];
      if (!next) {
        throw new Error(`Missing value after ${arg}`);
      }
      opts.bundles.push(...splitValues(next));
    } else if (arg.startsWith('--bundle=')) {
      opts.bundles.push(...splitValues(arg.slice('--bundle='.length)));
    } else if (arg.startsWith('--bundles=')) {
      opts.bundles.push(...splitValues(arg.slice('--bundles='.length)));
    } else if (arg === '-s' || arg === '--skill' || arg === '--skills') {
      const next = argv[++i];
      if (!next) {
        throw new Error(`Missing value after ${arg}`);
      }
      opts.skills.push(...splitValues(next));
    } else if (arg.startsWith('--skill=')) {
      opts.skills.push(...splitValues(arg.slice('--skill='.length)));
    } else if (arg.startsWith('--skills=')) {
      opts.skills.push(...splitValues(arg.slice('--skills='.length)));
    } else if (arg === '-a' || arg === '--agent' || arg === '--agents' || arg === '--ide') {
      const next = argv[++i];
      if (!next) {
        throw new Error(`Missing value after ${arg}`);
      }
      opts.agents.push(...splitValues(next));
    } else if (arg.startsWith('--agent=')) {
      opts.agents.push(...splitValues(arg.slice('--agent='.length)));
    } else if (arg.startsWith('--agents=')) {
      opts.agents.push(...splitValues(arg.slice('--agents='.length)));
    } else if (arg.startsWith('--ide=')) {
      opts.agents.push(...splitValues(arg.slice('--ide='.length)));
    } else if (arg === '-t' || arg === '--target') {
      const next = argv[++i];
      if (!next) {
        throw new Error(`Missing value after ${arg}`);
      }
      opts.targetDir = path.resolve(next);
    } else if (arg.startsWith('--target=')) {
      opts.targetDir = path.resolve(arg.slice('--target='.length));
    } else {
      throw new Error(`Unknown option: ${arg}. Run with --help to see supported options.`);
    }
  }

  return opts;
}

/**
 * Print concise CLI help.
 */
function printHelp(catalog) {
  console.log(`
Laravel 13 & Polyglot PHP · Go · Rust · TS — Universal Cross-IDE Installer (v${catalog.version})

USAGE:
  npx github:shamimwhois/laravel-13-plugin [options]
  node bin/cli.mjs [options]

  Or install via Vercel Agent Skills CLI (79+ editors/agents):
  npx skills add https://github.com/shamimwhois/laravel-13-plugin

ONE-CLICK & SELECTIVE EXAMPLES:
  # Interactive wizard (choose All, Preset Bundles, or Specific Skills + Target IDEs)
  npx github:shamimwhois/laravel-13-plugin

  # One-click full install (all 36 skills + rules + 5 agents) for Cursor, OpenCode & Claude Code
  npx github:shamimwhois/laravel-13-plugin --all -a cursor,opencode,claude-code -y

  # Install specific preset bundles
  npx github:shamimwhois/laravel-13-plugin --bundle core,security-testing -a cursor,antigravity

  # Install specific individual skills (supports wildcards like 'laravel-*-guard')
  npx github:shamimwhois/laravel-13-plugin --skill laravel-best-practices,pest-testing,'laravel-*-guard' -a opencode

  # Global install across all workspaces on this machine
  npx github:shamimwhois/laravel-13-plugin --all -g -a cursor,opencode,claude-code,codex

  # List all 36 skills, 6 preset bundles, and 16 supported editors/agents
  npx github:shamimwhois/laravel-13-plugin --list

  # Cleanly uninstall previously installed skills & marker-wrapped rules
  npx github:shamimwhois/laravel-13-plugin --uninstall --all -a cursor,opencode

OPTIONS:
  -l, --list                 List all preset bundles, skills, and supported IDEs/agents
  --all                      Select all ${catalog.skills.length} skills (one-click full suite)
  -b, --bundle <ids>         Comma-separated preset bundles (${catalog.bundles.map((b) => b.id).join(', ')})
  -s, --skill <slugs>        Comma-separated skill slugs or '*' wildcards (repeatable)
  -a, --agent <ids>          Target IDE/agent IDs, 'detected', or 'all' (repeatable)
  -p, --project              Install into the project directory (default)
  -g, --global               Install into global user home directories (~/)
  -t, --target <dir>         Explicit project root directory (default: cwd)
  --with-rules / --no-rules  Sync 30 Always-On Rules into target IDE rule files
  --with-agents / --no-agents Copy the 5 Staff/Principal Engineering Role Subagents
  --with-hooks / --no-hooks  Copy PreToolUse security write-guard hook & script (project scope)
  --uninstall                Remove selected skills and plugin rule blocks
  --dry-run                  Preview planned changes without writing files
  -y, --yes                  Skip interactive prompts
  --json                     Output machine-readable JSON
  -v, --version              Print package version
  -h, --help                 Show this help message
`);
}

/**
 * Print full catalog listing.
 */
function printList(catalog, asJson) {
  if (asJson) {
    console.log(JSON.stringify(catalog, null, 2));
    return;
  }

  console.log(`\nLaravel 13 & Polyglot Universal Package v${catalog.version}`);
  console.log(`Repository: ${catalog.repository}`);
  console.log(`npx skills: ${catalog.npxSkillsCommand}\n`);

  console.log(`PRESET BUNDLES (${catalog.bundles.length}):`);
  for (const bundle of catalog.bundles) {
    console.log(`  - ${bundle.id.padEnd(18)} (${String(bundle.skills.length).padStart(2)} skills)  ${bundle.name}`);
  }

  console.log(`\nSKILLS (${catalog.skills.length}):`);
  catalog.skills.forEach((skill, idx) => {
    const num = String(idx + 1).padStart(2);
    console.log(`  ${num}. ${skill.slug.padEnd(44)} [${skill.bundle}]`);
  });

  console.log(`\nSUPPORTED AI EDITORS & AGENTS (${catalog.agents.length} built-in; 79+ via npx skills add):`);
  for (const agent of catalog.agents) {
    console.log(`  - ${agent.id.padEnd(16)} ${agent.name.padEnd(26)} project: ${agent.projectSkillsDir.padEnd(20)} global: ${agent.globalSkillsDir}`);
  }
  console.log('');
}

/**
 * Detect installed editors/agents on the user's machine or workspace.
 */
function detectAgents(catalog, projectRoot, homeDir) {
  const detected = [];
  for (const agent of catalog.agents) {
    if (agent.id === 'universal') {
      continue;
    }
    const found = (agent.detectPaths || []).some((probe) => {
      const resolved = probe.startsWith('~') ? expandHome(probe, homeDir) : path.join(projectRoot, probe);
      return fs.existsSync(resolved);
    });
    if (found) {
      detected.push(agent.id);
    }
  }
  return detected;
}

/**
 * Resolve selected skills from --all, --bundle, and --skill arguments.
 */
function resolveSelectedSkills(catalog, opts) {
  const bySlug = new Map(catalog.skills.map((s) => [s.slug, s]));
  const byBundle = new Map(catalog.bundles.map((b) => [b.id, b]));
  const selected = new Set();

  if (opts.all) {
    for (const s of catalog.skills) {
      selected.add(s.slug);
    }
  }

  for (const bundleId of opts.bundles) {
    const bundle = byBundle.get(bundleId);
    if (!bundle) {
      throw new Error(`Unknown bundle "${bundleId}". Valid bundles: ${catalog.bundles.map((b) => b.id).join(', ')}`);
    }
    for (const slug of bundle.skills) {
      selected.add(slug);
    }
  }

  for (const token of opts.skills) {
    if (token === '*') {
      for (const s of catalog.skills) {
        selected.add(s.slug);
      }
      continue;
    }
    if (token.includes('*')) {
      const matches = catalog.skills.filter((s) => wildcardMatches(token, s.slug));
      if (matches.length === 0) {
        throw new Error(`No skills matched wildcard pattern "${token}".`);
      }
      for (const m of matches) {
        selected.add(m.slug);
      }
      continue;
    }
    if (!SAFE_SLUG_RE.test(token) || !bySlug.has(token)) {
      throw new Error(`Unknown skill "${token}". Run with --list to view all ${catalog.skills.length} skill slugs.`);
    }
    selected.add(token);
  }

  return [...selected].sort().map((slug) => bySlug.get(slug));
}

/**
 * Resolve target agents from --agent flags or auto-detection.
 */
function resolveTargetAgents(catalog, opts, projectRoot, homeDir) {
  const byId = new Map(catalog.agents.map((a) => [a.id, a]));
  const chosen = new Set();

  if (opts.agents.length === 0 || opts.agents.includes('detected')) {
    const found = detectAgents(catalog, projectRoot, homeDir);
    if (found.length > 0) {
      for (const id of found) {
        chosen.add(id);
      }
    } else {
      chosen.add('universal');
    }
  }

  for (const token of opts.agents) {
    if (token === 'detected') {
      continue;
    }
    if (token === 'all' || token === '*') {
      for (const a of catalog.agents) {
        if (a.id !== 'universal') {
          chosen.add(a.id);
        }
      }
      continue;
    }
    if (!byId.has(token)) {
      throw new Error(`Unknown agent "${token}". Valid agents: ${catalog.agents.map((a) => a.id).join(', ')}`);
    }
    chosen.add(token);
  }

  return [...chosen].map((id) => byId.get(id));
}

/**
 * Parse interactive number/range/slug selection strings like "1-5,14,pest-testing".
 *
 * @param {string} raw
 * @param {Array<{ slug?: string, id?: string }>} items
 */
function parseSelectionTokens(raw, items) {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'all' || trimmed === '*') {
    return items.map((item) => item.slug || item.id);
  }

  const picked = new Set();
  const validIds = new Set(items.map((item) => item.slug || item.id));

  for (const token of trimmed.split(',').map((t) => t.trim()).filter(Boolean)) {
    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (start < 1 || end > items.length || start > end) {
        throw new Error(`Invalid range "${token}" (valid: 1-${items.length}).`);
      }
      for (let idx = start; idx <= end; idx++) {
        picked.add(items[idx - 1].slug || items[idx - 1].id);
      }
      continue;
    }
    if (/^\d+$/.test(token)) {
      const num = Number(token);
      if (num < 1 || num > items.length) {
        throw new Error(`Invalid item number "${token}" (valid: 1-${items.length}).`);
      }
      picked.add(items[num - 1].slug || items[num - 1].id);
      continue;
    }
    if (validIds.has(token)) {
      picked.add(token);
      continue;
    }
    throw new Error(`Unrecognized selection "${token}".`);
  }

  return [...picked];
}

/**
 * Run interactive TTY wizard for one-click OR bundle OR individual skill selection.
 */
async function runInteractiveWizard(catalog, opts, projectRoot, homeDir) {
  const rl = readline.createInterface({ input, output });
  try {
    console.log(`\n=====================================================================`);
    console.log(`  Laravel 13 & Polyglot PHP · Go · Rust · TS — Universal Installer`);
    console.log(`  Version v${catalog.version} · ${catalog.skills.length} Skills · ${catalog.bundles.length} Preset Bundles · ${catalog.agents.length} IDEs/Agents`);
    console.log(`=====================================================================\n`);

    console.log('Select installation mode:');
    console.log(`  1) One-Click Full Suite (All ${catalog.skills.length} skills + 30 Always-On Rules + 5 Agents)`);
    console.log(`  2) Choose Curated Preset Bundles (${catalog.bundles.length} domain packs)`);
    console.log(`  3) Pick Specific Individual Skills (choose exact skills by number/range/slug)\n`);

    const modeAnswer = (await rl.question('Choose mode [1-3] (default: 1): ')).trim() || '1';

    if (modeAnswer === '1') {
      opts.all = true;
    } else if (modeAnswer === '2') {
      console.log('\nAvailable Preset Bundles:');
      catalog.bundles.forEach((b, idx) => {
        console.log(`  ${idx + 1}) ${b.id.padEnd(18)} (${String(b.skills.length).padStart(2)} skills) — ${b.name}`);
      });
      const bundleAns = await rl.question('\nSelect bundles (e.g. 1,3 or core,ai-mcp, or all): ');
      opts.bundles = parseSelectionTokens(bundleAns, catalog.bundles);
    } else if (modeAnswer === '3') {
      console.log('\nAvailable Skills:');
      catalog.skills.forEach((s, idx) => {
        console.log(`  ${String(idx + 1).padStart(2)}) ${s.slug.padEnd(44)} [${s.bundle}]`);
      });
      const skillAns = await rl.question('\nSelect skills (e.g. 1-5,14,pest-testing, or all): ');
      opts.skills = parseSelectionTokens(skillAns, catalog.skills);
    } else {
      throw new Error(`Invalid mode "${modeAnswer}". Expected 1, 2, or 3.`);
    }

    const detected = detectAgents(catalog, projectRoot, homeDir);
    console.log('\nSupported AI Editors & Agents:');
    catalog.agents.forEach((a, idx) => {
      const tag = detected.includes(a.id) ? ' [detected]' : '';
      console.log(`  ${String(idx + 1).padStart(2)}) ${a.id.padEnd(16)} — ${a.name}${tag}`);
    });
    const defaultAgentsHint = detected.length > 0 ? detected.join(',') : 'universal';
    const agentAns = (await rl.question(`\nTarget editors/agents (e.g. 2,3,4 or cursor,opencode or all; default: ${defaultAgentsHint}): `)).trim();
    if (agentAns) {
      opts.agents = parseSelectionTokens(agentAns, catalog.agents);
    } else {
      opts.agents = detected.length > 0 ? detected : ['universal'];
    }

    const scopeAns = (await rl.question('\nInstall scope — [1] Project (workspace-local) or [2] Global (~/) (default: 1): ')).trim() || '1';
    opts.scope = scopeAns === '2' || scopeAns.toLowerCase() === 'global' ? 'global' : 'project';

    if (opts.scope === 'project') {
      const rulesAns = (await rl.question('Sync 30 Always-On Rules into IDE rule file(s)? [Y/n]: ')).trim().toLowerCase();
      opts.withRules = rulesAns !== 'n' && rulesAns !== 'no';

      const agentsAns = (await rl.question('Install 5 Engineering Role Subagents? [Y/n]: ')).trim().toLowerCase();
      opts.withAgents = agentsAns !== 'n' && agentsAns !== 'no';

      const hooksAns = (await rl.question('Install active PreToolUse security write-guard hook & script? [y/N]: ')).trim().toLowerCase();
      opts.withHooks = hooksAns === 'y' || hooksAns === 'yes';
    } else {
      opts.withRules = false;
      opts.withAgents = false;
      opts.withHooks = false;
    }
  } finally {
    rl.close();
  }
}

/**
 * Build a context-efficient marker-wrapped rules bootstrap block referencing
 * the installed skills and the full 30-rule guide at .agents/rules/laravel-13-rules.md.
 */
function buildRulesBlock(catalog, selectedSkills, relativeSkillsDir) {
  const installedList = selectedSkills.map((s) => `- \`${s.slug}\` (\`${relativeSkillsDir}/${s.slug}/SKILL.md\`)`).join('\n');

  return [
    MARKER_START,
    `<!-- Generated by laravel-13-plugin v${catalog.version} (${catalog.repository}) -->`,
    '',
    `## Laravel 13 & Polyglot Engineering Rules (${selectedSkills.length} Installed Skills)`,
    '',
    'Follow the full **30 Always-On Guardrails** in `.agents/rules/laravel-13-rules.md` and activate the matching skill below whenever working in its domain:',
    '',
    '- **PHP & Laravel 13**: Require `declare(strict_types=1);` and sorted top-level `use` imports (zero inline leading backslashes); gate PHP 8.5/8.6 features against `composer.json`; enforce Laravel 13 `PreventRequestForgery` and all 19 Security Guard defenses.',
    '- **Frontend & Full-Stack TS**: Keep ALL imports strictly at the top of every `.ts`/`.tsx`/`.vue`/`.svelte`/`.js` file (`verbatimModuleSyntax: true`, zero inline `import(...).Type`); use centralized typed routes (**Laravel Wayfinder**, TanStack Router, Next.js `typedRoutes`, NestJS 12, tRPC v11).',
    '- **AI SDK (`laravel/ai` `1.x`), Go, Rust & Loops**: Encapsulate agents with native PHP attributes + `conversationBelongsTo()` checks; follow Official Laravel Go (`go.laravel.com v0.2`) & Laravel Rust (`laravel-rust 0.2`); pin GitHub Actions to 40-char SHAs with explicit top-level `permissions:`.',
    '',
    '### Installed Skills',
    '',
    installedList,
    '',
    MARKER_END,
  ].join('\n');
}

/**
 * Non-destructively inject or remove the plugin marker block in a markdown/mdc rule file.
 */
function syncRuleFile(baseDir, relFile, block, { isCursorMdc, uninstall, dryRun }) {
  const destPath = assertWithinBase(baseDir, path.join(baseDir, relFile));

  if (uninstall) {
    if (!fs.existsSync(destPath)) {
      return { path: destPath, action: 'skipped (not found)' };
    }
    if (isCursorMdc || relFile.endsWith('laravel-13-polyglot.md')) {
      if (!dryRun) {
        fs.rmSync(destPath, { force: true });
      }
      return { path: destPath, action: dryRun ? 'would remove' : 'removed' };
    }
    const existing = fs.readFileSync(destPath, 'utf8');
    const startIdx = existing.indexOf(MARKER_START);
    const endIdx = existing.indexOf(MARKER_END);
    if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
      return { path: destPath, action: 'skipped (no plugin block)' };
    }
    const updated = `${existing.slice(0, startIdx).trimEnd()}\n\n${existing.slice(endIdx + MARKER_END.length).trimStart()}`.trim();
    if (!dryRun) {
      if (!updated) {
        fs.rmSync(destPath, { force: true });
      } else {
        fs.writeFileSync(destPath, `${updated}\n`, 'utf8');
      }
    }
    return { path: destPath, action: dryRun ? 'would strip block' : 'stripped plugin block' };
  }

  if (isCursorMdc) {
    const mdcContent = fs.readFileSync(CURSOR_RULE_SOURCE, 'utf8');
    if (!dryRun) {
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.writeFileSync(destPath, mdcContent, 'utf8');
    }
    return { path: destPath, action: dryRun ? 'would write' : 'written' };
  }

  if (relFile.endsWith('laravel-13-polyglot.md')) {
    if (!dryRun) {
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.writeFileSync(destPath, `${block}\n`, 'utf8');
    }
    return { path: destPath, action: dryRun ? 'would write' : 'written' };
  }

  let nextContent = `${block}\n`;
  if (fs.existsSync(destPath)) {
    const existing = fs.readFileSync(destPath, 'utf8');
    const startIdx = existing.indexOf(MARKER_START);
    const endIdx = existing.indexOf(MARKER_END);
    if (startIdx !== -1 && endIdx !== -1 && endIdx >= startIdx) {
      const before = existing.slice(0, startIdx).trimEnd();
      const after = existing.slice(endIdx + MARKER_END.length).trimStart();
      nextContent = [before, block, after].filter(Boolean).join('\n\n') + '\n';
    } else {
      nextContent = `${existing.trimEnd()}\n\n${block}\n`;
    }
  }

  if (!dryRun) {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, nextContent, 'utf8');
  }
  return { path: destPath, action: dryRun ? 'would sync' : 'synced' };
}

/**
 * Execute planned install or uninstall operations across all target IDEs/agents.
 */
function executePlan(catalog, opts, selectedSkills, targetAgents, projectRoot, homeDir) {
  const report = {
    version: catalog.version,
    mode: opts.uninstall ? 'uninstall' : 'install',
    scope: opts.scope,
    dryRun: opts.dryRun,
    targetDir: opts.scope === 'project' ? projectRoot : homeDir,
    selectedSkillCount: selectedSkills.length,
    selectedSkills: selectedSkills.map((s) => s.slug),
    targetAgents: targetAgents.map((a) => a.id),
    skillDirectories: [],
    rulesFiles: [],
    agentDirectories: [],
    hooks: [],
    notes: [],
  };

  // Deduplicate canonical skill destination directories across selected agents
  /** @type {Map<string, { baseDir: string, display: string, agents: string[] }>} */
  const skillDestMap = new Map();
  for (const agent of targetAgents) {
    const rawDest = opts.scope === 'global' ? expandHome(agent.globalSkillsDir, homeDir) : path.join(projectRoot, agent.projectSkillsDir);
    const resolvedDest = path.resolve(rawDest);
    const baseDir = opts.scope === 'global' ? homeDir : projectRoot;
    assertWithinBase(baseDir, resolvedDest);

    if (!skillDestMap.has(resolvedDest)) {
      skillDestMap.set(resolvedDest, {
        baseDir,
        display: opts.scope === 'global' ? agent.globalSkillsDir : agent.projectSkillsDir,
        agents: [],
      });
    }
    skillDestMap.get(resolvedDest).agents.push(agent.id);
  }

  for (const [destRoot, meta] of skillDestMap.entries()) {
    let processed = 0;
    for (const skill of selectedSkills) {
      if (!SAFE_SLUG_RE.test(skill.slug)) {
        throw new Error(`Invalid skill slug: ${skill.slug}`);
      }
      const srcDir = assertWithinBase(path.join(REPO_ROOT, 'skills'), path.join(REPO_ROOT, 'skills', skill.slug));
      const dstDir = assertWithinBase(destRoot, path.join(destRoot, skill.slug));

      if (opts.uninstall) {
        if (fs.existsSync(dstDir)) {
          if (!opts.dryRun) {
            fs.rmSync(dstDir, { recursive: true, force: true });
          }
          processed++;
        }
      } else {
        if (!opts.dryRun) {
          fs.mkdirSync(destRoot, { recursive: true });
          fs.cpSync(srcDir, dstDir, {
            recursive: true,
            force: true,
            filter: (src) => {
              const name = path.basename(src);
              return name !== '.git' && name !== 'node_modules';
            },
          });
        }
        processed++;
      }
    }
    report.skillDirectories.push({
      path: destRoot,
      agents: meta.agents,
      action: opts.uninstall ? (opts.dryRun ? 'would remove' : 'removed') : opts.dryRun ? 'would install' : 'installed',
      count: processed,
    });
  }

  // Optional project-scope extras: 30 Always-On Rules, 5 Engineering Role Subagents, PreToolUse Guard Hook
  if (opts.scope === 'project') {
    const applyRules = opts.withRules ?? opts.all;
    const applyAgents = opts.withAgents ?? opts.all;
    const applyHooks = opts.withHooks ?? false;

    if (applyRules) {
      const fullRulesDest = assertWithinBase(projectRoot, path.join(projectRoot, '.agents', 'rules', 'laravel-13-rules.md'));
      if (opts.uninstall) {
        if (fs.existsSync(fullRulesDest)) {
          if (!opts.dryRun) {
            fs.rmSync(fullRulesDest, { force: true });
          }
          report.rulesFiles.push({ path: fullRulesDest, action: opts.dryRun ? 'would remove' : 'removed' });
        }
      } else if (fs.existsSync(RULES_SOURCE)) {
        if (!opts.dryRun) {
          fs.mkdirSync(path.dirname(fullRulesDest), { recursive: true });
          fs.copyFileSync(RULES_SOURCE, fullRulesDest);
        }
        report.rulesFiles.push({ path: fullRulesDest, action: opts.dryRun ? 'would write' : 'written' });
      }

      const seenRuleFiles = new Set();
      for (const agent of targetAgents) {
        if (!agent.rulesFile || seenRuleFiles.has(agent.rulesFile)) {
          continue;
        }
        seenRuleFiles.add(agent.rulesFile);
        const block = buildRulesBlock(catalog, selectedSkills, agent.projectSkillsDir);
        const result = syncRuleFile(projectRoot, agent.rulesFile, block, {
          isCursorMdc: agent.rulesFile.endsWith('.mdc'),
          uninstall: opts.uninstall,
          dryRun: opts.dryRun,
        });
        report.rulesFiles.push(result);
      }
    }

    if (applyAgents && fs.existsSync(AGENTS_SOURCE_DIR)) {
      const seenAgentDirs = new Set();
      const agentFiles = fs.readdirSync(AGENTS_SOURCE_DIR).filter((f) => f.endsWith('.md')).sort();
      for (const agent of targetAgents) {
        if (!agent.agentsDir || seenAgentDirs.has(agent.agentsDir)) {
          continue;
        }
        seenAgentDirs.add(agent.agentsDir);
        const destAgentsDir = assertWithinBase(projectRoot, path.join(projectRoot, agent.agentsDir));
        let count = 0;
        for (const file of agentFiles) {
          const dstFile = assertWithinBase(destAgentsDir, path.join(destAgentsDir, file));
          if (opts.uninstall) {
            if (fs.existsSync(dstFile)) {
              if (!opts.dryRun) {
                fs.rmSync(dstFile, { force: true });
              }
              count++;
            }
          } else {
            if (!opts.dryRun) {
              fs.mkdirSync(destAgentsDir, { recursive: true });
              fs.copyFileSync(path.join(AGENTS_SOURCE_DIR, file), dstFile);
            }
            count++;
          }
        }
        report.agentDirectories.push({
          path: destAgentsDir,
          action: opts.uninstall ? (opts.dryRun ? 'would remove' : 'removed') : opts.dryRun ? 'would install' : 'installed',
          count,
        });
      }
    }

    if (applyHooks) {
      const dstGuard = assertWithinBase(projectRoot, path.join(projectRoot, '.agents', 'hooks', 'pre-write-guard.mjs'));
      const dstHooks = assertWithinBase(projectRoot, path.join(projectRoot, '.agents', 'hooks', 'hooks.json'));
      if (opts.uninstall) {
        for (const file of [dstGuard, dstHooks]) {
          if (fs.existsSync(file)) {
            if (!opts.dryRun) {
              fs.rmSync(file, { force: true });
            }
            report.hooks.push({ path: file, action: opts.dryRun ? 'would remove' : 'removed' });
          }
        }
      } else {
        if (!opts.dryRun) {
          fs.mkdirSync(path.dirname(dstGuard), { recursive: true });
          fs.copyFileSync(GUARD_SCRIPT_SOURCE, dstGuard);
          const hooksObj = JSON.parse(fs.readFileSync(HOOKS_SOURCE, 'utf8'));
          const rewritten = JSON.stringify(hooksObj, null, 2)
            .replaceAll('${PLUGIN_ROOT}/scripts/pre-write-guard.mjs', './.agents/hooks/pre-write-guard.mjs')
            .replaceAll('./scripts/pre-write-guard.mjs', './.agents/hooks/pre-write-guard.mjs');
          fs.writeFileSync(dstHooks, `${rewritten}\n`, 'utf8');
        }
        report.hooks.push(
          { path: dstGuard, action: opts.dryRun ? 'would install' : 'installed' },
          { path: dstHooks, action: opts.dryRun ? 'would install' : 'installed' },
        );
      }
    }
  } else if (opts.withRules === true || opts.withAgents === true || opts.withHooks === true) {
    report.notes.push('Rules, engineering subagents, and project hooks apply to --project scope only; --global scope installs skills only.');
  }

  return report;
}

/**
 * Print concise human summary plus equivalent `npx skills add` command.
 */
function printReport(catalog, report) {
  if (report.dryRun) {
    console.log('\n[DRY RUN] No files were modified.');
  }
  console.log(`\nCompleted ${report.mode} (v${report.version}, scope: ${report.scope}, ${report.selectedSkillCount} skills):`);

  for (const dir of report.skillDirectories) {
    console.log(`  Skills  [${dir.agents.join(', ')}]: ${dir.action} ${dir.count} -> ${dir.path}`);
  }
  for (const rule of report.rulesFiles) {
    console.log(`  Rules   : ${rule.action} -> ${rule.path}`);
  }
  for (const agentDir of report.agentDirectories) {
    console.log(`  Agents  : ${agentDir.action} ${agentDir.count} -> ${agentDir.path}`);
  }
  for (const hook of report.hooks) {
    console.log(`  Hooks   : ${hook.action} -> ${hook.path}`);
  }
  for (const note of report.notes || []) {
    console.log(`  Note    : ${note}`);
  }

  if (report.mode === 'install') {
    const scopeFlag = report.scope === 'global' ? ' -g' : '';
    const agentFlags = report.targetAgents.map((a) => ` -a ${a}`).join('');
    const skillFlags =
      report.selectedSkillCount === catalog.skills.length
        ? " --skill '*'"
        : report.selectedSkills.slice(0, 4).map((s) => ` --skill ${s}`).join('') +
          (report.selectedSkills.length > 4 ? ` ... (${report.selectedSkills.length} total)` : '');
    console.log(`\nEquivalent Vercel Agent Skills CLI command:`);
    console.log(`  npx skills add ${catalog.repository}${skillFlags}${agentFlags}${scopeFlag}\n`);
  }
}

async function main() {
  const catalog = loadCatalog();
  const opts = parseArgs(process.argv.slice(2));

  if (opts.version) {
    console.log(catalog.version);
    return;
  }
  if (opts.help) {
    printHelp(catalog);
    return;
  }
  if (opts.list) {
    printList(catalog, opts.json);
    return;
  }

  const projectRoot = path.resolve(opts.targetDir);
  const homeDir = os.homedir();
  const hasExplicitSelection = opts.all || opts.bundles.length > 0 || opts.skills.length > 0;

  if (!hasExplicitSelection) {
    if (opts.yes || !process.stdin.isTTY) {
      throw new Error(
        'No skills selected in non-interactive mode. Pass --all, --bundle <ids>, or --skill <slugs> (or run --list / --help).',
      );
    }
    await runInteractiveWizard(catalog, opts, projectRoot, homeDir);
  }

  const selectedSkills = resolveSelectedSkills(catalog, opts);
  if (selectedSkills.length === 0) {
    throw new Error('Selection resolved to 0 skills.');
  }

  const targetAgents = resolveTargetAgents(catalog, opts, projectRoot, homeDir);
  const report = executePlan(catalog, opts, selectedSkills, targetAgents, projectRoot, homeDir);

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printReport(catalog, report);
  }
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
