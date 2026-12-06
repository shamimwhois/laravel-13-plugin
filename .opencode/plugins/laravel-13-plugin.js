/**
 * Laravel 13 & Polyglot PHP · Go · Rust · TS — OpenCode Plugin
 *
 * Dual-compatible with OpenCode V1 and OpenCode V2 (2.0.4+):
 * - V1 (`opencode`): loads named export `Laravel13Plugin` with `config` hook
 *   registering skill directories in `config.skills.paths`.
 * - V2 (`opencode2`): loads default export `{ id, setup }` via PluginSupervisor
 *   registering skills natively through `ctx.skill.transform()`.
 *
 * Optional selective skill filtering via environment variables:
 * - `LARAVEL_SKILLS_ONLY=laravel-best-practices,pest-testing,laravel-security-guard`
 * - `LARAVEL_SKILLS_BUNDLES=core,security-testing`
 *
 * Pure zero-dependency ESM (Node 22+ / Bun).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN_ID = 'laravel-13-plugin';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const SKILLS_DIR = path.join(REPO_ROOT, 'skills');
const CATALOG_PATH = path.join(REPO_ROOT, 'skills-catalog.json');

/**
 * Parse a normalized SKILL.md file into frontmatter metadata and markdown body.
 *
 * @param {string} raw
 * @returns {{ frontmatter: Record<string, string>, content: string }}
 */
function parseSkillMarkdown(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { frontmatter: {}, content: raw };
  }

  const frontmatterStr = match[1];
  const content = match[2];
  /** @type {Record<string, string>} */
  const frontmatter = {};

  for (const rawLine of frontmatterStr.split('\n')) {
    const line = rawLine.replace(/\r$/, '');
    if (/^\s/.test(line) || line.trim() === '') {
      continue;
    }
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) {
      continue;
    }
    const key = line.slice(0, colonIdx).trim();
    const rawVal = line.slice(colonIdx + 1).trim();
    if (!rawVal) {
      continue;
    }
    if (rawVal.startsWith('"') && rawVal.endsWith('"')) {
      try {
        frontmatter[key] = JSON.parse(rawVal);
      } catch {
        frontmatter[key] = rawVal.slice(1, -1);
      }
    } else if (rawVal.startsWith("'") && rawVal.endsWith("'")) {
      frontmatter[key] = rawVal.slice(1, -1);
    } else {
      frontmatter[key] = rawVal;
    }
  }

  return { frontmatter, content };
}

/**
 * Resolve optional skill allowlist from environment variables.
 * Returns null when all skills should be registered.
 *
 * @returns {Set<string> | null}
 */
function resolveAllowedSkillSet() {
  const onlyRaw = (process.env.LARAVEL_SKILLS_ONLY || '').trim();
  const bundlesRaw = (process.env.LARAVEL_SKILLS_BUNDLES || '').trim();
  if (!onlyRaw && !bundlesRaw) {
    return null;
  }

  const allowed = new Set();

  if (onlyRaw) {
    for (const token of onlyRaw.split(',')) {
      const slug = token.trim();
      if (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
        allowed.add(slug);
      }
    }
  }

  if (bundlesRaw && fs.existsSync(CATALOG_PATH)) {
    try {
      const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
      const wantedBundles = new Set(
        bundlesRaw
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      );
      for (const bundle of catalog.bundles || []) {
        if (wantedBundles.has(bundle.id)) {
          for (const slug of bundle.skills || []) {
            allowed.add(slug);
          }
        }
      }
    } catch (err) {
      console.error(`[${PLUGIN_ID}] failed to parse skills-catalog.json:`, err);
    }
  }

  return allowed;
}

/**
 * Collect skill records from the bundled skills/ directory.
 *
 * @returns {Array<{ id: string, name: string, description?: string, path: string, content: string }>}
 */
function loadBundledSkills() {
  if (!fs.existsSync(SKILLS_DIR)) {
    return [];
  }

  const allowed = resolveAllowedSkillSet();
  const entries = fs
    .readdirSync(SKILLS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  const skills = [];
  for (const entry of entries) {
    if (allowed && !allowed.has(entry.name)) {
      continue;
    }
    const skillPath = path.join(SKILLS_DIR, entry.name, 'SKILL.md');
    if (!fs.existsSync(skillPath)) {
      continue;
    }
    const { frontmatter, content } = parseSkillMarkdown(fs.readFileSync(skillPath, 'utf8'));
    skills.push({
      id: entry.name,
      name: frontmatter.name || entry.name,
      ...(frontmatter.description ? { description: frontmatter.description } : {}),
      path: skillPath,
      content,
    });
  }

  return skills;
}

/**
 * OpenCode V1 plugin factory.
 */
export async function Laravel13Plugin() {
  return {
    config: async (config) => {
      if (!config || typeof config !== 'object') {
        return;
      }
      config.skills = config.skills || {};
      config.skills.paths = Array.isArray(config.skills.paths) ? config.skills.paths : [];

      const allowed = resolveAllowedSkillSet();
      if (!allowed) {
        if (!config.skills.paths.includes(SKILLS_DIR)) {
          config.skills.paths.push(SKILLS_DIR);
        }
        return;
      }

      for (const slug of [...allowed].sort()) {
        const dirPath = path.join(SKILLS_DIR, slug);
        if (fs.existsSync(path.join(dirPath, 'SKILL.md')) && !config.skills.paths.includes(dirPath)) {
          config.skills.paths.push(dirPath);
        }
      }
    },
  };
}

/**
 * OpenCode V2 (2.0.4+) native plugin setup hook.
 *
 * @param {{ skill?: { transform?: (fn: (draft: { add: (skill: object) => void }) => void) => Promise<void> } }} ctx
 */
export async function setup(ctx) {
  if (!ctx?.skill?.transform) {
    return;
  }

  try {
    const skills = loadBundledSkills();
    await ctx.skill.transform((draft) => {
      for (const skill of skills) {
        try {
          draft.add(skill);
        } catch (err) {
          console.error(`[${PLUGIN_ID}] skill "${skill.id}" rejected by host, skipping:`, err);
        }
      }
    });
  } catch (err) {
    console.error(`[${PLUGIN_ID}] skill registration failed:`, err);
  }
}

export default {
  id: PLUGIN_ID,
  server: Laravel13Plugin,
  setup,
};
