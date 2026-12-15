#!/usr/bin/env node
// Checks a translated message file against the client's glossary.
//
//   node check-terms.mjs <source.json> <target.json> <language> [--strict] [--json]
//
// It lists three kinds of finding:
//   term   the source uses a glossary term and the translation doesn't use
//          the approved one
//   name   a never-translate name from SKILL.md is missing from a translation
//   avoid  the translation uses wording listed under "Wording to avoid"
//
// Plain Node 18+, no dependencies. It reads JSON message files, nested or
// flat. It is a heuristic: read each finding before changing a translation.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

// A Markdown table as rows of cells, without the separator row.
const tableRows = (text) => text.split('\n')
  .filter((l) => l.trim().startsWith('|'))
  .map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
  .filter((r) => !r.every((c) => /^:?-+:?$/.test(c)));

export function readGlossary(markdown, lang) {
  const [main, avoidPart = ''] = markdown.split(/^## Wording to avoid\s*$/m);
  const rows = tableRows(main);
  const head = rows[0] || [];
  const col = head.indexOf(lang);
  if (col === -1) return { languages: head.slice(2), terms: null, avoid: [] };
  const terms = rows.slice(1).filter((r) => r[0] && r[col]).map((r) => ({ term: r[0], approved: r[col] }));
  const avoid = tableRows(avoidPart).slice(1)
    .filter((r) => r[0] === lang && r[1])
    .map((r) => ({ avoid: r[1], write: r[2] || '' }));
  return { languages: head.slice(2), terms, avoid };
}

export function readNames(skillMarkdown) {
  const section = (skillMarkdown.split(/^## Never translate\s*$/m)[1] || '').split(/^## /m)[0];
  return section.split('\n').filter((l) => l.startsWith('- '))
    .map((l) => l.slice(2).replace(/\s*\(.*\)\s*$/, '').trim()).filter(Boolean);
}

const flatten = (obj, prefix = '', out = {}) => {
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === 'object') flatten(v, `${prefix}${k}.`, out);
    else if (typeof v === 'string') out[`${prefix}${k}`] = v;
  }
  return out;
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Each word may carry an ending, so "memorias de traducción" and
// "Translation Memorys" pass for "memoria de traducción" and "Translation Memory".
const loose = (s) => new RegExp(s.split(/\s+/).map((w) => `${esc(w)}\\p{L}*`).join('\\s+'), 'iu');
// Wording to avoid matches as written, and not as the start of a longer word
// or a hyphenated compound ("die Translation Memory-Ansicht" is fine).
const exact = (s) => new RegExp(`(?<![\\p{L}-])${s.split(/\s+/).map(esc).join('\\s+')}(?![\\p{L}-])`, 'iu');

export function checkTerms(source, target, { terms, avoid }, names) {
  const src = flatten(source);
  const tgt = flatten(target);
  const findings = [];
  for (const [key, text] of Object.entries(src)) {
    const translated = tgt[key];
    if (translated === undefined) continue; // a missing key is check-i18n's job
    for (const { term, approved } of terms) {
      if (loose(term).test(text) && !loose(approved).test(translated)) {
        findings.push({ key, kind: 'term', expected: approved, source: text, got: translated });
      }
    }
    for (const name of names) {
      if (text.includes(name) && !translated.includes(name)) {
        findings.push({ key, kind: 'name', expected: name, source: text, got: translated });
      }
    }
  }
  for (const [key, translated] of Object.entries(tgt)) {
    for (const { avoid: wording, write } of avoid) {
      if (exact(wording).test(translated)) {
        findings.push({ key, kind: 'avoid', expected: write, avoid: wording, source: src[key] ?? '', got: translated });
      }
    }
  }
  // Rejected wording that already names the approved term says more than a
  // bare "term" finding on the same message, so report it once.
  const explained = (f) => f.kind === 'term' && findings.some((o) =>
    o.kind === 'avoid' && o.key === f.key && loose(f.expected).test(o.expected));
  return { messages: Object.keys(tgt).length, findings: findings.filter((f) => !explained(f)) };
}

function main() {
  const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
  const [sourcePath, targetPath, lang] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  if (!sourcePath || !targetPath || !lang) {
    console.error('Usage: check-terms.mjs <source.json> <target.json> <language> [--strict] [--json]');
    process.exitCode = 2;
    return;
  }
  const glossary = readGlossary(readFileSync(join(here, '..', 'references', 'glossary.md'), 'utf8'), lang);
  if (!glossary.terms) {
    console.error(`No "${lang}" column in the glossary. Columns: ${glossary.languages.join(', ')}`);
    process.exitCode = 2;
    return;
  }
  const names = readNames(readFileSync(join(here, '..', 'SKILL.md'), 'utf8'));
  const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
  const { messages, findings } = checkTerms(read(sourcePath), read(targetPath), glossary, names);

  if (flags.includes('--json')) {
    console.log(JSON.stringify({ language: lang, messages, findings }, null, 2));
  } else if (findings.length === 0) {
    console.log(`${lang}: ${messages} messages, ${glossary.terms.length} glossary terms, ${names.length} names. Nothing to fix.`);
  } else {
    console.log(`${lang}: ${findings.length} to fix`);
    for (const f of findings) {
      console.log(`\n  ${f.key}  (${f.kind})`);
      if (f.source) console.log(`    source:   ${f.source}`);
      console.log(`    got:      ${f.got}`);
      if (f.kind === 'avoid') console.log(`    avoid:    ${f.avoid}`);
      if (f.expected) console.log(`    expected: ${f.expected}`);
    }
  }
  if (flags.includes('--strict') && findings.length) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
