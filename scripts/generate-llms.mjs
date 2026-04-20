import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(__dirname, '..');
const DOCS_DIR = join(ROOT, 'docs');
const PUBLIC_DIR = join(DOCS_DIR, 'public');

const BASE_URL = 'https://fire-shield.dev';
const VERSION = '3.1.1';

// Ordered sections for consistent output
const SECTIONS = [
  {
    title: 'Guide',
    prefix: 'guide',
    files: [
      'what-is-fire-shield.md',
      'getting-started.md',
      'installation.md',
      'permissions.md',
      'roles.md',
      'role-hierarchy.md',
      'wildcards.md',
      'deny-permissions.md',
      'audit-logging.md',
      'performance.md',
      'typescript.md',
    ],
  },
  {
    title: 'API Reference',
    prefix: 'api',
    files: ['core.md', 'builder.md', 'audit.md', 'types.md'],
  },
  {
    title: 'Frameworks — Frontend',
    prefix: 'frameworks',
    files: ['vue.md', 'react.md', 'next.md', 'nuxt.md', 'angular.md', 'svelte.md', 'sveltekit.md'],
  },
  {
    title: 'Frameworks — Backend',
    prefix: 'frameworks',
    files: ['express.md', 'fastify.md', 'hono.md', 'graphql.md', 'trpc.md'],
  },
  {
    title: 'Frameworks — Mobile',
    prefix: 'frameworks',
    files: ['react-native.md', 'expo.md'],
  },
  {
    title: 'Tools',
    prefix: 'frameworks',
    files: ['cli.md', 'mcp.md'],
  },
  {
    title: 'Examples',
    prefix: 'examples',
    files: [
      'basic-usage.md',
      'role-hierarchy.md',
      'wildcards.md',
      'audit-logging.md',
      'multi-tenancy.md',
      'best-practices.md',
    ],
  },
];

function readDoc(prefix, filename) {
  const path = join(DOCS_DIR, prefix, filename);
  try {
    return readFileSync(path, 'utf-8');
  } catch {
    return null;
  }
}

function docUrl(prefix, filename) {
  const slug = filename.replace(/\.md$/, '');
  return `${BASE_URL}/${prefix}/${slug}`;
}

function extractTitle(content) {
  const match = content.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : null;
}

function extractFirstParagraph(content) {
  // Skip frontmatter and headings, get first non-empty paragraph
  const lines = content.split('\n');
  let inFrontmatter = false;
  let pastFirstHeading = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (i === 0 && line === '---') { inFrontmatter = true; continue; }
    if (inFrontmatter) { if (line === '---') inFrontmatter = false; continue; }
    if (line.startsWith('#')) { pastFirstHeading = true; continue; }
    if (pastFirstHeading && line && !line.startsWith('```') && !line.startsWith('|')) {
      return line.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').slice(0, 120);
    }
  }
  return '';
}

function stripProse(content) {
  const lines = content.split('\n');
  const result = [];
  let inCode = false;
  let inFrontmatter = false;
  let lineIndex = 0;

  for (const line of lines) {
    if (lineIndex === 0 && line.trim() === '---') { inFrontmatter = true; lineIndex++; continue; }
    if (inFrontmatter) { if (line.trim() === '---') inFrontmatter = false; lineIndex++; continue; }

    if (line.trim().startsWith('```')) {
      inCode = !inCode;
      result.push(line);
      lineIndex++;
      continue;
    }

    if (inCode) {
      result.push(line);
    } else if (line.startsWith('#')) {
      result.push(line);
    } else if (line.trim() === '') {
      result.push('');
    }
    // Skip prose lines
    lineIndex++;
  }

  // Collapse multiple blank lines
  return result.join('\n').replace(/\n{3,}/g, '\n\n');
}

// ── llms.txt ────────────────────────────────────────────────────────────────
// Concise index: title, URL, one-line description
function generateIndex() {
  const lines = [
    `# Fire Shield RBAC — LLM Documentation Index`,
    `> Version ${VERSION} | https://github.com/khapu2906/fire-shield`,
    `> Type-safe RBAC library for JavaScript/TypeScript with adapters for 15+ frameworks.`,
    ``,
    `## How to use`,
    `- llms.txt       — this index (titles + URLs + one-line descriptions)`,
    `- llms-small.txt — headings and code blocks only (compact, no prose)`,
    `- llms-full.txt  — complete documentation concatenated`,
    ``,
  ];

  for (const section of SECTIONS) {
    lines.push(`## ${section.title}`);
    lines.push('');
    for (const file of section.files) {
      const content = readDoc(section.prefix, file);
      if (!content) continue;
      const title = extractTitle(content) || file;
      const url = docUrl(section.prefix, file);
      const desc = extractFirstParagraph(content);
      lines.push(`- [${title}](${url})${desc ? ` — ${desc}` : ''}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ── llms-small.txt ──────────────────────────────────────────────────────────
// Headings + code blocks only — fits smaller context windows
function generateSmall() {
  const parts = [
    `# Fire Shield RBAC — Compact Reference`,
    `> Version ${VERSION} | Headings and code examples only.`,
    `> Full docs: ${BASE_URL}/llms-full.txt`,
    ``,
  ];

  for (const section of SECTIONS) {
    parts.push(`${'='.repeat(60)}`);
    parts.push(`## ${section.title}`);
    parts.push(`${'='.repeat(60)}`);
    parts.push('');
    for (const file of section.files) {
      const content = readDoc(section.prefix, file);
      if (!content) continue;
      const title = extractTitle(content) || file;
      parts.push(`### ${title}`);
      parts.push(`> Source: ${docUrl(section.prefix, file)}`);
      parts.push('');
      parts.push(stripProse(content));
      parts.push('');
    }
  }

  return parts.join('\n');
}

// ── llms-full.txt ───────────────────────────────────────────────────────────
// Every doc page concatenated verbatim
function generateFull() {
  const parts = [
    `# Fire Shield RBAC — Complete Documentation`,
    `> Version ${VERSION}`,
    `> Repository: https://github.com/khapu2906/fire-shield`,
    `> Compact version: ${BASE_URL}/llms-small.txt`,
    `> Index: ${BASE_URL}/llms.txt`,
    ``,
  ];

  for (const section of SECTIONS) {
    parts.push(`${'='.repeat(72)}`);
    parts.push(`# SECTION: ${section.title}`);
    parts.push(`${'='.repeat(72)}`);
    parts.push('');
    for (const file of section.files) {
      const content = readDoc(section.prefix, file);
      if (!content) continue;
      parts.push(`${'─'.repeat(72)}`);
      parts.push(`## Source: ${docUrl(section.prefix, file)}`);
      parts.push(`${'─'.repeat(72)}`);
      parts.push('');
      parts.push(content.trim());
      parts.push('');
      parts.push('');
    }
  }

  return parts.join('\n');
}

// ── Write output ────────────────────────────────────────────────────────────
mkdirSync(PUBLIC_DIR, { recursive: true });

const index = generateIndex();
const small = generateSmall();
const full = generateFull();

writeFileSync(join(PUBLIC_DIR, 'llms.txt'), index, 'utf-8');
writeFileSync(join(PUBLIC_DIR, 'llms-small.txt'), small, 'utf-8');
writeFileSync(join(PUBLIC_DIR, 'llms-full.txt'), full, 'utf-8');

const kb = (s) => (Buffer.byteLength(s, 'utf-8') / 1024).toFixed(1);
console.log(`Generated LLM docs:`);
console.log(`  llms.txt        ${kb(index)} KB`);
console.log(`  llms-small.txt  ${kb(small)} KB`);
console.log(`  llms-full.txt   ${kb(full)} KB`);
