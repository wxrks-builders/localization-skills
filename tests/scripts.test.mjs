// Run with: node --test (from the repository root)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { pseudoMessage, tokenize, expansionFor } from '../skills/localize-code/scripts/pseudo-locale.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const checker = join(here, '../skills/localize-code/scripts/check-i18n.mjs');
const run = (dir, ...args) => {
  const r = spawnSync(process.execPath, [checker, join(here, 'fixtures', dir), '--json', ...args], { encoding: 'utf8' });
  return { status: r.status, out: JSON.parse(r.stdout) };
};
const count = (out, check) => out.findings.filter((f) => f.check === check).length;

// Structure of a message without its text: placeholders, tags, ICU frames and selectors.
function skeleton(tokens) {
  return tokens.filter((t) => t.t !== 'text').map((t) =>
    t.t === 'raw' ? t.v : { name: t.name, type: t.type, branches: t.branches.map((b) => [b.selector, skeleton(tokenize(b.message, t.plural))]) });
}

test('pseudo-locale keeps every placeholder, tag and ICU branch', () => {
  const src = JSON.parse(readFileSync(join(here, 'fixtures/en.json'), 'utf8'));
  const strings = [];
  (function walk(n) { if (typeof n === 'string') strings.push(n); else if (n && typeof n === 'object') Object.entries(n).forEach(([k, v]) => { if (!k.startsWith('@') && !k.startsWith('_')) walk(v); }); })(src);
  for (const s of strings) {
    const out = pseudoMessage(s);
    assert.deepEqual(skeleton(tokenize(out)), skeleton(tokenize(s)), `structure changed for: ${s}`);
  }
});

test('pseudo-locale makes short labels at least twice as long and brackets them', () => {
  const out = pseudoMessage('Save');
  assert.ok(out.startsWith('[') && out.endsWith(']'));
  assert.ok(out.length - 2 >= 8, out);
  assert.equal(expansionFor(5), 1.0);
  assert.equal(expansionFor(100), 0.3);
});

test('pseudo-locale writes a sibling folder when each language has its own folder', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pseudo-'));
  mkdirSync(join(dir, 'locales', 'en'), { recursive: true });
  writeFileSync(join(dir, 'locales', 'en', 'translation.json'), JSON.stringify({ save: 'Save' }));
  const script = join(here, '../skills/localize-code/scripts/pseudo-locale.mjs');
  const r = spawnSync(process.execPath, [script, join(dir, 'locales', 'en', 'translation.json')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(readFileSync(join(dir, 'locales', 'en-XA', 'translation.json'), 'utf8'));
  assert.match(out.save, /^\[.+\]$/);
});

test('pseudo-locale leaves strings without letters alone', () => {
  assert.equal(pseudoMessage('→ 100%'), '→ 100%');
  assert.equal(pseudoMessage('{count}'), '{count}');
});

test('check-i18n finds the seeded problems in the vibe app', () => {
  const { out } = run('vibe-app');
  const expected = {
    'hardcoded-text': 4, 'hardcoded-attr': 2, 'hardcoded-call': 1, 'hardcoded-data': 1, 'concatenation': 1,
    'english-plural': 2, 'currency': 1, 'date-no-locale': 1, 'physical-css': 7, 'ime-enter': 1,
    'ascii-name': 1, 'missing-file': 1, 'missing-key': 1, 'placeholder': 1, 'plural-forms': 2,
    'html-lang-fixed': 1, 'flag-for-language': 1, 'fixed-width': 2, 'extra-key': 1, 'same-as-source': 1,
  };
  for (const [check, n] of Object.entries(expected)) assert.equal(count(out, check), n, check);
  assert.deepEqual(out.rtlInScope, ['ar']);
  assert.ok(out.findings.filter((f) => f.check === 'physical-css').every((f) => f.severity === 'fix'));
});

test('check-i18n skips brand names listed under Never translate, code blocks and centering classes', () => {
  const { out } = run('vibe-app');
  const snippets = out.findings.map((f) => f.snippet).join('\n');
  assert.ok(!/^Tally$/m.test(snippets));
  assert.ok(!/npm install/.test(snippets));
  assert.ok(!/left-1\/2/.test(snippets));
});

test('check-i18n accepts Arabic plural forms that omit the number', () => {
  const { out } = run('vibe-app');
  assert.ok(!out.findings.some((f) => f.check === 'placeholder' && /^ar /.test(f.snippet)));
});

test('check-i18n reports nothing on the clean app, and --strict passes', () => {
  const { status, out } = run('clean-app', '--strict');
  assert.equal(out.findings.length, 0, JSON.stringify(out.findings, null, 2));
  assert.equal(status, 0);
});

test('check-i18n reads Jinja templates and gettext catalogs, and skips what is left out on purpose', () => {
  const { out } = run('flask-app');
  const expected = { 'hardcoded-text': 1, 'missing-key': 1, 'placeholder': 1, 'plural-forms': 1, 'extra-key': 1, 'po-untranslated': 1, 'po-fuzzy': 1 };
  for (const [check, n] of Object.entries(expected)) assert.equal(count(out, check), n, check);
  assert.equal(out.findings.length, Object.values(expected).reduce((a, b) => a + b, 0), JSON.stringify(out.findings, null, 1));
  assert.equal(out.skippedOnPurpose, 1);
  assert.deepEqual(out.rtlInScope, ['ar']);
  assert.match(out.findings.find((f) => f.check === 'hardcoded-text').snippet, /Hardcoded English line here/);
});

test('check-i18n skips translate="no", lang="…", template expressions and separators', () => {
  const { out } = run('flask-app');
  const snippets = out.findings.map((f) => f.snippet).join('\n');
  for (const skipped of ['/careers', 'staging', 'Start one', 'session=abc', 'you@example.com', 'Server health']) {
    assert.ok(!snippets.includes(skipped), `flagged: ${skipped}`);
  }
  // The clean app joins a name and a translated title with " · ": layout, not a sentence.
  assert.equal(run('clean-app').out.findings.length, 0);
  // A comma is sentence glue: the vibe app's greeting + ', ' + name is still caught.
  assert.equal(count(run('vibe-app').out, 'concatenation'), 1);
});

test('pseudo-locale turns a .pot into a fake-language .po with placeholders and both plural forms', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pseudo-po-'));
  mkdirSync(join(dir, 'locales'), { recursive: true });
  writeFileSync(join(dir, 'locales', 'messages.pot'), readFileSync(join(here, 'fixtures/flask-app/locales/messages.pot'), 'utf8'));
  const script = join(here, '../skills/localize-code/scripts/pseudo-locale.mjs');
  const r = spawnSync(process.execPath, [script, join(dir, 'locales', 'messages.pot')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const po = readFileSync(join(dir, 'locales', 'en_XA', 'LC_MESSAGES', 'messages.po'), 'utf8');
  assert.match(po, /msgstr\[1\] "\[%\(count\)s [^"]+\]"/);
  assert.match(po, /msgstr "\[[^"]*%\(name\)s\]"/);
  assert.match(po, /Plural-Forms: nplurals=2/);
});

test('check-i18n lets a gettext plural say its number in words, whatever the count is called', () => {
  const { out } = run('gettext-words');
  const snippets = out.findings.filter((f) => f.check === 'placeholder').map((f) => f.snippet);
  assert.equal(snippets.length, 3, snippets.join('\n'));
  assert.ok(!snippets.some((s) => s.includes('Kept for')), 'Arabic "one day" and "two days" are fine');
  assert.equal(snippets.filter((s) => s.startsWith('ar "Covers')).length, 2, 'dropping two different placeholders is a bug');
  assert.ok(snippets.some((s) => s.startsWith('ja "%(n)s page"')), 'a language with one form must show the number');
});

test('check-i18n reads a plural inside a select branch as ICU, not as {{name}}', () => {
  const { out } = run('icu-select');
  assert.equal(out.findings.length, 0, JSON.stringify(out.findings));
});

test('pseudo-locale keeps never-translate names and uses letters every font has', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pseudo-keep-'));
  writeFileSync(join(dir, 'LOCALIZATION.md'), '# LOCALIZATION.md\n\n## Never translate\n\n- wxrks\n- Word Counter, Site to Markdown\n\n## Glossary\n');
  mkdirSync(join(dir, 'messages'));
  writeFileSync(join(dir, 'messages', 'en.json'), JSON.stringify({ a: 'Download a PDF from wxrks or Word Counter', b: 'wxrks' }));
  const script = join(here, '../skills/localize-code/scripts/pseudo-locale.mjs');
  const r = spawnSync(process.execPath, [script, join(dir, 'messages', 'en.json')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(readFileSync(join(dir, 'messages', 'en-XA.json'), 'utf8'));
  assert.match(out.a, /\bwxrks\b/);
  assert.match(out.a, /Word Counter/);
  assert.ok(!/Download/.test(out.a), 'the other words still change');
  assert.equal(out.b, '[wxrks]', 'a message that is only a name is still bracketed');
  assert.ok(!/[ðÐ]/.test(pseudoMessage('Download PDF')), 'ð and Ð render blank in many web fonts');
});

test('check-i18n --strict fails when something needs fixing', () => {
  const { status } = run('vibe-app', '--strict');
  assert.equal(status, 1);
});
