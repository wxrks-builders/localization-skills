#!/usr/bin/env node
// Checks that every translation has a review status, so nothing reaches the
// reviewers by luck.
//
//   node check-review.mjs <source.json> <target.json> <language>
//        [--status <file>] [--must <patterns>] [--strict] [--json]
//
// The status file is the one localize-code describes (references/translating.md):
//   { "de-DE": { "pricing.cta": { "status": "draft", "source": "Start free trial" } } }
// It defaults to _status.json next to the target file.
//
// It lists three kinds of finding:
//   no-status     a translated message with no entry in the status file
//   out-of-date   the source text changed since the entry was written
//   not-approved  with --must, a message whose key matches one of the
//                 patterns and is not yet approved (use it before a release)
//
// --must takes comma-separated key patterns, * for any run of characters:
//   --must "pricing.*,legal.*,*.headline"
//
// Plain Node 18+, no dependencies. JSON message files, nested or flat.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const flatten = (obj, prefix = '', out = {}) => {
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === 'object') flatten(v, `${prefix}${k}.`, out);
    else if (typeof v === 'string') out[`${prefix}${k}`] = v;
  }
  return out;
};
const matcher = (patterns) => {
  const res = patterns.map((p) => new RegExp(`^${p.trim().split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`));
  return (key) => res.some((re) => re.test(key));
};

export function checkReview(source, target, status, must = []) {
  const src = flatten(source);
  const tgt = flatten(target);
  const mustApprove = must.length ? matcher(must) : () => false;
  const findings = [];
  for (const key of Object.keys(tgt)) {
    const entry = status?.[key];
    if (!entry || !entry.status) { findings.push({ key, kind: 'no-status' }); continue; }
    if (entry.source !== undefined && src[key] !== undefined && entry.source !== src[key]) {
      findings.push({ key, kind: 'out-of-date', was: entry.source, now: src[key] });
    }
    if (mustApprove(key) && entry.status !== 'approved') {
      findings.push({ key, kind: 'not-approved', status: entry.status });
    }
  }
  const statuses = Object.keys(tgt).map((k) => status?.[k]?.status).filter(Boolean);
  return {
    messages: Object.keys(tgt).length,
    approved: statuses.filter((s) => s === 'approved').length,
    draft: statuses.filter((s) => s === 'draft').length,
    findings,
  };
}

function main() {
  const argv = process.argv.slice(2);
  const value = (flag) => { const i = argv.indexOf(flag); return i === -1 ? undefined : argv[i + 1]; };
  const statusPath = value('--status');
  const must = (value('--must') || '').split(',').filter(Boolean);
  const positional = argv.filter((a, i) => !a.startsWith('--') && !['--status', '--must'].includes(argv[i - 1]));
  const [sourcePath, targetPath, lang] = positional;
  if (!sourcePath || !targetPath || !lang) {
    console.error('Usage: check-review.mjs <source.json> <target.json> <language> [--status <file>] [--must <patterns>] [--strict] [--json]');
    process.exitCode = 2;
    return;
  }
  const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
  const file = statusPath || join(dirname(targetPath), '_status.json');
  const status = existsSync(file) ? read(file)[lang] : undefined;
  const result = checkReview(read(sourcePath), read(targetPath), status, must);

  if (argv.includes('--json')) {
    console.log(JSON.stringify({ language: lang, statusFile: file, ...result }, null, 2));
  } else if (result.findings.length === 0) {
    console.log(`${lang}: ${result.messages} messages, ${result.approved} approved, ${result.draft} draft. Nothing to fix.`);
  } else {
    console.log(`${lang}: ${result.findings.length} to fix${status ? '' : ` (no "${lang}" entries in ${file})`}`);
    for (const f of result.findings) {
      if (f.kind === 'no-status') console.log(`  ${f.key}  (no-status)  add it to the status file as draft`);
      if (f.kind === 'out-of-date') console.log(`  ${f.key}  (out-of-date)  the source changed from "${f.was}" to "${f.now}"`);
      if (f.kind === 'not-approved') console.log(`  ${f.key}  (not-approved)  a reviewer must approve it, status is ${f.status}`);
    }
  }
  if (argv.includes('--strict') && result.findings.length) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
