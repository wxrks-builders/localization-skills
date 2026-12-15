// The two checks in examples/agency. Run with: node --test (from the repository root)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readGlossary, readNames, checkTerms } from '../examples/agency/skills/wxrks-language/scripts/check-terms.mjs';
import { checkReview } from '../examples/agency/skills/agency-review/scripts/check-review.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, '../examples/agency/skills/wxrks-language/scripts/check-terms.mjs');
const fixture = (name) => join(here, 'fixtures/agency-terms', name);
const run = (target, lang, ...args) => {
  const r = spawnSync(process.execPath, [script, fixture('en.json'), fixture(target), lang, '--json', ...args], { encoding: 'utf8' });
  return { status: r.status, stderr: r.stderr, out: r.stdout ? JSON.parse(r.stdout) : null };
};
const kinds = (out) => out.findings.map((f) => `${f.kind}:${f.key}`).sort();

test('check-terms reports nothing when the approved terms, names and gender are used', () => {
  const { status, out } = run('de-good.json', 'de-DE', '--strict');
  assert.equal(status, 0);
  assert.deepEqual(out.findings, []);
  assert.equal(out.messages, 7);
});

test('check-terms finds a wrong term, a translated name and wording to avoid', () => {
  const { status, out } = run('de-bad.json', 'de-DE', '--strict');
  assert.equal(status, 1);
  assert.deepEqual(kinds(out), [
    'avoid:home.lede',   // "Ihre Translation Memory"
    'avoid:nav.memory',  // "Übersetzungsspeicher", reported once, not also as a missing term
    'name:home.agent',   // Sous-Chef translated
    'name:home.score',   // Confidence Score translated
  ]);
  const gender = out.findings.find((f) => f.key === 'home.lede');
  assert.equal(gender.expected, 'Ihr Translation Memory');
});

test('check-terms leaves a hyphenated compound and a plural alone', () => {
  const { out } = run('de-good.json', 'de-DE');
  assert.ok(!out.findings.some((f) => f.key === 'home.views'), 'die Translation Memory-Ansicht is not the feminine form');
  const es = run('es-plural.json', 'es');
  assert.deepEqual(es.out.findings, [], 'memorias de traducción passes for memoria de traducción');
});

test('check-terms without --strict exits 0, and an unknown language exits 2', () => {
  assert.equal(run('de-bad.json', 'de-DE').status, 0);
  const r = run('de-good.json', 'nl');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /No "nl" column/);
});

test('check-terms reads the glossary table and the never-translate list', () => {
  const md = '| Term | Notes | de-DE |\n|---|---|---|\n| workspace | shared area | Arbeitsbereich |\n\n## Wording to avoid\n\n| Language | Avoid | Write |\n|---|---|---|\n| de-DE | Arbeitsraum | Arbeitsbereich |\n| fr-FR | espace | |\n';
  const g = readGlossary(md, 'de-DE');
  assert.deepEqual(g.terms, [{ term: 'workspace', approved: 'Arbeitsbereich' }]);
  assert.deepEqual(g.avoid, [{ avoid: 'Arbeitsraum', write: 'Arbeitsbereich' }]);
  assert.equal(readGlossary(md, 'ja').terms, null);
  assert.deepEqual(readNames('# x\n\n## Never translate\n\n- Acme (always capitalized)\n- Flow\n\n## Rules\n- other\n'), ['Acme', 'Flow']);
  const { findings } = checkTerms({ a: 'Open the workspace in Flow' }, { a: 'Öffnen Sie den Arbeitsraum in Fluss' }, g, ['Acme', 'Flow']);
  assert.deepEqual(findings.map((f) => f.kind).sort(), ['avoid', 'name']);
  const plain = checkTerms({ a: 'Open the workspace' }, { a: 'Öffnen Sie den Bereich' }, g, []);
  assert.deepEqual(plain.findings.map((f) => f.kind), ['term']);
});

const review = join(here, '../examples/agency/skills/agency-review/scripts/check-review.mjs');
const reviewFixture = (name) => join(here, 'fixtures/agency-review', name);
const runReview = (...args) => {
  const r = spawnSync(process.execPath, [review, reviewFixture('en.json'), reviewFixture('de-DE.json'), 'de-DE', '--json', ...args], { encoding: 'utf8' });
  return { status: r.status, out: r.stdout ? JSON.parse(r.stdout) : null };
};

test('check-review finds a translation with no status and one whose source changed', () => {
  const { status, out } = runReview('--strict');
  assert.equal(status, 1);
  assert.deepEqual(out.findings.map((f) => `${f.kind}:${f.key}`).sort(), ['no-status:home.views', 'out-of-date:home.score']);
  assert.equal(out.approved, 2);
  assert.equal(out.draft, 4);
});

test('check-review --must asks for approval on the keys that carry risk', () => {
  const { out } = runReview('--must', 'nav.*,home.lede');
  assert.deepEqual(out.findings.filter((f) => f.kind === 'not-approved').map((f) => f.key), ['home.lede']);
});

test('check-review reports every message when the status file is missing', () => {
  const { status, out } = runReview('--status', reviewFixture('missing.json'), '--strict');
  assert.equal(status, 1);
  assert.equal(out.findings.length, 7);
  assert.ok(out.findings.every((f) => f.kind === 'no-status'));
});

test('check-review passes when every message is tracked and the must-review keys are approved', () => {
  const source = { cta: 'Start free trial', note: 'Saved' };
  const target = { cta: 'Kostenlos testen', note: 'Gespeichert' };
  const status = { cta: { status: 'approved', source: 'Start free trial' }, note: { status: 'draft', source: 'Saved' } };
  assert.deepEqual(checkReview(source, target, status, ['cta']).findings, []);
});
