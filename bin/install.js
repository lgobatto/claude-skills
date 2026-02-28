#!/usr/bin/env node

import * as p from '@clack/prompts';
import {
  existsSync,
  mkdirSync,
  cpSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'fs';
import { join, dirname } from 'path';
import { homedir } from 'os';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SKILLS_SRC = join(__dirname, '..', 'skills');
const HOME = homedir();

// ─── Agent targets ────────────────────────────────────────────────────────────

const AGENTS = {
  'claude-code': {
    label: 'Claude Code',
    dest: join(HOME, '.claude', 'skills'),
    format: 'directory',
    detectionPath: join(HOME, '.claude'),
  },
  codex: {
    label: 'Codex CLI',
    dest: join(HOME, '.agents', 'skills'),
    format: 'directory',
    detectionPath: join(HOME, '.agents'),
  },
  cursor: {
    label: 'Cursor',
    dest: join(HOME, '.cursor', 'rules'),
    format: 'mdc',
    detectionPath: join(HOME, '.cursor'),
  },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parseFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return { frontmatter: {}, body: content };

  const frontmatter = {};
  for (const line of match[1].split('\n')) {
    const colon = line.indexOf(':');
    if (colon > -1) {
      frontmatter[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
    }
  }
  return { frontmatter, body: match[2] };
}

function readSkillMeta(skillDir) {
  try {
    const content = readFileSync(join(skillDir, 'SKILL.md'), 'utf-8');
    return parseFrontmatter(content).frontmatter;
  } catch {
    return {};
  }
}

function truncate(str, max = 72) {
  if (!str) return '';
  return str.length > max ? str.slice(0, max) + '…' : str;
}

function detectAgents() {
  return Object.entries(AGENTS)
    .filter(([, agent]) => existsSync(agent.detectionPath))
    .map(([key]) => key);
}

// ─── Installers ───────────────────────────────────────────────────────────────

function installDirectory(skillSrc, destBase, skillName) {
  const dest = join(destBase, skillName);
  mkdirSync(dest, { recursive: true });
  cpSync(skillSrc, dest, { recursive: true, force: true });
  return dest;
}

function installMdc(skillSrc, destBase, skillName) {
  mkdirSync(destBase, { recursive: true });
  const dest = join(destBase, `${skillName}.mdc`);

  const raw = readFileSync(join(skillSrc, 'SKILL.md'), 'utf-8');
  const { frontmatter, body } = parseFrontmatter(raw);

  // Convert SKILL.md frontmatter → Cursor .mdc frontmatter
  const cursorFm = [
    '---',
    `description: ${frontmatter.description ?? ''}`,
    'alwaysApply: false',
    '---',
    '',
  ].join('\n');

  writeFileSync(dest, cursorFm + body.trimStart());
  return dest;
}

function install(skillSrc, agentKey, skillName) {
  const agent = AGENTS[agentKey];
  return agent.format === 'mdc'
    ? installMdc(skillSrc, agent.dest, skillName)
    : installDirectory(skillSrc, agent.dest, skillName);
}

function alreadyInstalled(agentKey, skillName) {
  const agent = AGENTS[agentKey];
  return agent.format === 'mdc'
    ? existsSync(join(agent.dest, `${skillName}.mdc`))
    : existsSync(join(agent.dest, skillName));
}

// ─── CLI ──────────────────────────────────────────────────────────────────────

async function main() {
  p.intro('  lgobatto/skills  ');

  // 1. Discover available skills
  const available = readdirSync(SKILLS_SRC, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => {
      const meta = readSkillMeta(join(SKILLS_SRC, d.name));
      return {
        value: d.name,
        label: meta.name || d.name,
        hint: truncate(meta.description),
      };
    });

  if (available.length === 0) {
    p.outro('Nenhuma skill disponível no repositório.');
    process.exit(0);
  }

  // 2. Pick skills
  const selectedSkills = await p.multiselect({
    message: 'Quais skills instalar?',
    options: available,
    required: true,
  });

  if (p.isCancel(selectedSkills)) {
    p.cancel('Cancelado.');
    process.exit(0);
  }

  // 3. Pick agents (pre-select detected ones)
  const detected = detectAgents();
  const selectedAgents = await p.multiselect({
    message: 'Instalar para quais ferramentas?',
    options: Object.entries(AGENTS).map(([key, agent]) => ({
      value: key,
      label: agent.label,
      hint: agent.dest,
    })),
    initialValues: detected,
    required: true,
  });

  if (p.isCancel(selectedAgents)) {
    p.cancel('Cancelado.');
    process.exit(0);
  }

  // 4. Install — ask about conflicts
  let installed = 0;
  let skipped = 0;

  for (const skillName of selectedSkills) {
    const skillSrc = join(SKILLS_SRC, skillName);

    for (const agentKey of selectedAgents) {
      const agent = AGENTS[agentKey];
      const exists = alreadyInstalled(agentKey, skillName);

      if (exists) {
        const overwrite = await p.confirm({
          message: `  ${skillName} já existe em ${agent.label}. Sobrescrever?`,
          initialValue: false,
        });

        if (p.isCancel(overwrite)) {
          p.cancel('Cancelado.');
          process.exit(0);
        }

        if (!overwrite) {
          p.log.warn(`  Pulado: ${skillName} → ${agent.label}`);
          skipped++;
          continue;
        }
      }

      try {
        const dest = install(skillSrc, agentKey, skillName);
        p.log.success(`  ${skillName} → ${agent.label}`);
        p.log.info(`    ${dest}`);
        installed++;
      } catch (err) {
        p.log.error(`  Falha: ${skillName} → ${agent.label}: ${err.message}`);
      }
    }
  }

  p.outro(
    `${installed} skill(s) instalada(s)` +
    (skipped ? `, ${skipped} pulada(s)` : '') +
    '. Reinicie seu editor para carregar as novas regras.'
  );
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
