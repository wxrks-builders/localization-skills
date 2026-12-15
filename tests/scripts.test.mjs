// Run with: node --test (from the repository root)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { pseudoMessage, tokenize, expansionFor } from '../skills/localize-code/scripts/pseudo-locale.mjs';
import { analyze, compare, toMarkdown, parseTmx, parseTbx, parseXliff, glossaryFromCsv, glossaryUse, usesInflected, measureFormality, measureCommands, dropTagMarks, readText, mdBlocks } from '../skills/localize-extract/scripts/extract-evidence.mjs';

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

// ---------------------------------------------------------------- localize-extract

const extractor = join(here, '../skills/localize-extract/scripts/extract-evidence.mjs');
const fx = (name) => join(here, 'fixtures/extract', name);

test('extract-evidence reads a TMX: languages, inline codes, entities, and UTF-16 files', () => {
  const { srclang, units } = parseTmx(readText(fx('memory.tmx')));
  assert.equal(srclang, 'en');
  assert.equal(units.length, 17);
  const coded = units.find((u) => u.en.startsWith('Tally Plus includes'));
  assert.equal(coded.en, 'Tally Plus includes priority support & exports.', 'formatting codes dropped, entity decoded');
  const dir = mkdtempSync(join(tmpdir(), 'tmx16-'));
  const xml = '<tmx><header srclang="en-us"/><body><tu><tuv xml:lang="EN-US"><seg>Save</seg></tuv><tuv lang="pt_br"><seg>Salvar</seg></tuv></tu></body></tmx>';
  writeFileSync(join(dir, 'm.tmx'), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(xml, 'utf16le')]));
  const r = analyze({ inputs: [join(dir, 'm.tmx')] });
  assert.deepEqual(Object.keys(r.languages), ['pt-BR']);
  assert.equal(r.source, 'en-US');
});

test('extract-evidence measures how each language addresses the reader, with examples', () => {
  const r = analyze({ inputs: [fx('memory.tmx')] });
  assert.deepEqual(Object.keys(r.languages), ['de', 'es', 'ja']);
  assert.equal(r.languages.es.formality.leading, 'tú');
  assert.equal(r.languages.es.formality.counts.usted, 0, '"su propia numeración" is third person: the source has no "you"');
  assert.equal(r.languages.de.formality.leading, 'Sie');
  assert.equal(r.languages.de.formality.share, 100);
  assert.equal(r.languages.ja.formality.leading, 'です/ます');
  assert.ok(r.languages.es.formality.examples['tú'][0].source, 'each count comes with a pair to check');
  assert.deepEqual(r.rtl, []);
});

test('extract-evidence lets a weak marker count only where the source speaks to the reader, and never against a strong one', () => {
  const es = (text, addressed) => measureFormality('es', [{ text, addressed }]).counts;
  assert.equal(es('Guarde su trabajo.', true).usted, 1);
  assert.equal(es('Cada equipo tiene su espacio.', false).usted, 0);
  assert.deepEqual(es('Puedes ver tu informe y su total.', true), { 'tú': 1, usted: 0, vosotros: 0 });
  const ko = measureFormality('ko', [{ text: '보고서를 저장했습니다. 파일을 선택하세요.', addressed: true }]);
  assert.equal(ko.counts['합니다'], 1);
  assert.equal(ko.counts['해요'], 0, 'a request ending in -세요 goes with either style');
  assert.equal(ko.neutral, 1);
});

test('extract-evidence finds names kept as written, next to other scripts too, and names each language handled its own way', () => {
  const r = analyze({ inputs: [fx('memory.tmx')] });
  const always = r.names.always.map((n) => n.name);
  assert.deepEqual(always, ['Tally', 'tallyflow', 'Tally Plus']);
  assert.ok(r.names.always.every((n) => n.strong), 'Japanese kept them too');
  const inbox = r.names.sometimes.find((n) => n.name === 'Smart Inbox');
  assert.deepEqual(inbox.per, { es: [0, 3], de: [3, 3], ja: [3, 3] });
  assert.ok(!always.includes('Settings') && !always.includes('Open'), 'a capitalized word that was translated is not a name');
});

test('extract-evidence reads punctuation and number conventions from the pairs', () => {
  const r = analyze({ inputs: [fx('memory.tmx')] });
  assert.deepEqual(r.languages.de.conventions.quotes, { '„…“': 1 });
  assert.deepEqual(r.languages.es.conventions.quotes, { '«…»': 1 });
  assert.deepEqual(r.languages.ja.conventions.quotes, { '「…」': 1 });
  assert.deepEqual(r.languages.de.conventions.thousands, { 'period (1.234)': 1 });
  assert.deepEqual(r.languages.ja.conventions.thousands, { 'comma (1,234)': 1 });
});

test('extract-evidence checks a TBX glossary against the memory and reports retired wordings still in use', () => {
  const entries = parseTbx(readText(fx('glossary.tbx')));
  assert.equal(entries.length, 2);
  assert.equal(entries[0].note, 'the shared area a team works in');
  const r = analyze({ inputs: [fx('memory.tmx'), fx('glossary.tbx')] });
  assert.equal(r.glossary.entries, 2);
  const ws = r.glossary.rows.find((row) => row.term === 'workspace');
  assert.deepEqual([ws.perLang.es.followed, ws.perLang.es.uses, ws.perLang.es.usesRetired], [3, 5, 2]);
  assert.deepEqual(ws.perLang.es.retired, ['área de trabajo']);
  assert.match(ws.perLang.es.miss.target, /área de trabajo/);
  assert.deepEqual([ws.perLang.ja.followed, ws.perLang.ja.uses], [5, 5]);
  assert.equal(r.glossaryFlagged.length, 1);
  assert.match(toMarkdown(r), /"workspace" in es: 2 of 5 segments use "área de trabajo"/);
});

test('extract-evidence reads a CSV glossary with language names or codes as headers, quotes and semicolons', () => {
  const entries = glossaryFromCsv(readText(fx('glossary.csv')));
  assert.equal(entries.length, 2);
  assert.equal(entries[0].note, 'the shared area; one per team');
  assert.deepEqual(Object.keys(entries[0].terms).sort(), ['de', 'es', 'ja', 'source']);
  const r = analyze({ inputs: [fx('memory.tmx'), fx('glossary.csv')] });
  const due = r.glossary.rows.find((row) => row.term === 'due date');
  assert.deepEqual([due.perLang.es.followed, due.perLang.es.uses], [0, 1], 'the memory says "fecha de vencimiento"');
  assert.deepEqual(glossaryFromCsv('id,name,price\n1,Pen,2\n'), [], 'a CSV without language columns is not a glossary');
});

test('extract-evidence finds the wording that goes with a term, whole words in Japanese included', () => {
  const r = analyze({ inputs: [fx('memory.tmx')], terms: ['workspace', 'invoice'] });
  assert.equal(r.terms.workspace.de.top[0].text, 'arbeitsbereich');
  assert.equal(r.terms.workspace.ja.top[0].text, 'ワークスペース');
  assert.equal(r.terms.invoice.ja.top[0].text, '請求書');
  assert.equal(r.terms.invoice.es.uses, 7, '"invoices" is counted with "invoice"');
  assert.equal(r.termCandidates, null, 'asked-for terms replace the automatic list');
});

test('extract-evidence reads a website export: language by folder or by script, voice, and names in every language', () => {
  assert.deepEqual(mdBlocks('<!-- source: https://x.test/ -->\n\n# Title **here**\n- [Start](https://x.test/go) now\n\n---\n'), ['Title here', 'Start now']);
  const r = analyze({ site: fx('site'), min: 2 });
  assert.deepEqual(Object.keys(r.site.languages), ['en', 'es', 'ja']);
  assert.equal(r.site.languages.es.formality.leading, 'tú');
  assert.equal(r.site.languages.ja.formality.leading, 'です/ます');
  assert.equal(r.site.languages.en.formality, null);
  assert.deepEqual(r.site.names.map((n) => n.name), ['Tally', 'tallyflow']);
  assert.ok(r.site.names.every((n) => n.strong));
});

test('extract-evidence lists what changed since the previous run', () => {
  const before = analyze({ inputs: [fx('memory.tmx'), fx('glossary.tbx')] });
  const dir = mkdtempSync(join(tmpdir(), 'extract-next-'));
  writeFileSync(join(dir, 'memory.tmx'), readText(fx('memory.tmx')).replaceAll('Smart Inbox', 'Bandeja').replaceAll('Sie', 'du').replaceAll('Ihren', 'deinen').replaceAll('Ihrem', 'deinem').replaceAll('Ihre', 'deine').replaceAll('Ihr', 'dein'));
  writeFileSync(join(dir, 'glossary.tbx'), readText(fx('glossary.tbx')).replace('<term>Rechnung</term>', '<term>Faktura</term>'));
  const changes = compare(before, analyze({ inputs: [dir] }));
  assert.ok(changes.includes('de: the leading form of address changed from Sie to du'), changes.join('\n'));
  assert.ok(changes.includes('Glossary: "invoice" in de changed from "Rechnung" to "Faktura"'), changes.join('\n'));
  assert.deepEqual(compare(before, before), []);
});

test('extract-evidence writes evidence.md and evidence.json, and says so when there is nothing to read', () => {
  const out = mkdtempSync(join(tmpdir(), 'extract-out-'));
  const r = spawnSync(process.execPath, [extractor, join(here, 'fixtures/extract'), '--site', fx('site'), '--out', out], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Languages: de, es, ja, en/);
  const md = readFileSync(join(out, 'evidence.md'), 'utf8');
  for (const heading of ['## What was read', '## How each language addresses the reader', '## Names kept as written', '## Glossary against the translation memory', '## The website', '## What this cannot tell you']) assert.ok(md.includes(heading), heading);
  assert.equal(JSON.parse(readFileSync(join(out, 'evidence.json'), 'utf8')).version, 1);
  const again = spawnSync(process.execPath, [extractor, join(here, 'fixtures/extract'), '--site', fx('site'), '--out', out, '--previous', join(out, 'evidence.json')], { encoding: 'utf8' });
  assert.match(again.stdout, /Nothing changed since the previous run/);
  assert.equal(spawnSync(process.execPath, [extractor], { encoding: 'utf8' }).status, 2);
});

test('extract-evidence reads gettext catalogs and XLIFF as a translation memory', () => {
  const po = analyze({ inputs: [join(here, 'fixtures/flask-app/locales/es')] });
  assert.deepEqual(Object.keys(po.languages), ['es']);
  assert.ok(po.languages.es.segments > 0);
  const dir = mkdtempSync(join(tmpdir(), 'xlf-'));
  writeFileSync(join(dir, 'v1.xlf'), '<xliff version="1.2"><file source-language="en" target-language="fr-FR"><body><trans-unit id="1"><source>Save your <g id="1">work</g></source><target>Enregistrez votre <g id="1">travail</g></target></trans-unit></body></file></xliff>');
  writeFileSync(join(dir, 'v2.xlf'), '<xliff version="2.0" srcLang="en" trgLang="de"><file id="f"><unit id="1"><segment><source>Save your work</source><target>Speichern Sie Ihre Arbeit</target></segment></unit></file></xliff>');
  const r = analyze({ inputs: [dir] });
  assert.deepEqual(Object.keys(r.languages), ['de', 'fr-FR']);
  assert.equal(r.languages['fr-FR'].formality.leading, 'vous');
  assert.equal(r.languages.de.formality.leading, 'Sie');
});

test('extract-evidence reads Spanish commands, where the verb carries the form of address', () => {
  const memory = measureCommands('es', [
    { src: 'Save your changes', text: 'Guarda los cambios' },
    { src: 'Try again. Open the file.', text: 'Inténtalo de nuevo. Abre el archivo.' },
    { src: 'Saves a copy every minute', text: 'Guarda una copia cada minuto' },
    { src: 'Select a language', text: 'Seleccione un idioma' },
    { src: 'Oops! Something went wrong', text: '¡Vaya! Algo salió mal' },
    { src: 'Download complete', text: 'Descarga completada' },
  ]);
  assert.deepEqual(memory.counts, { 'tú': 2, usted: 1 }, 'a description in the third person and a noun are not commands');
  const site = measureCommands('es', [{ text: '¿Listo? Haga clic en Guardar.' }, { text: 'Empieza gratis' }]);
  assert.deepEqual(site.counts, { 'tú': 1, usted: 1 });
  assert.equal(measureCommands('de', [{ text: 'Speichern Sie die Datei' }]), null, 'Spanish only, for now');
  const md = toMarkdown(analyze({ inputs: [fx('memory.tmx')] }));
  assert.match(md, /Commands at the start of a sentence/);
});

test('extract-evidence counts an inflected or compound glossary wording apart from an exact one', () => {
  assert.ok(usesInflected('Ihre gespeicherten Passwörter', 'Passwort', 'de'));
  assert.ok(usesInflected('In privatem Tab öffnen', 'Privater Tab', 'de'));
  assert.ok(usesInflected('alle anderen Website-Daten', 'Websitedaten', 'de'));
  assert.ok(!usesInflected('Anmelden', 'signieren', 'de'));
  assert.ok(!usesInflected('ワークスペースを開きます', 'ワーク', 'ja'), 'no stems in a language without spaces');
  const rows = glossaryUse({ de: [{ src: 'Your saved passwords', tgt: 'Ihre gespeicherten Passwörter' }, { src: 'Enter the password', tgt: 'Passwort eingeben' }, { src: 'Forgot password?', tgt: 'Kennwort vergessen?' }] },
    [{ terms: { en: ['password'], de: ['Passwort'] }, note: '', status: {} }], 'en');
  assert.deepEqual([rows[0].perLang.de.followed, rows[0].perLang.de.inflected, rows[0].perLang.de.uses], [1, 1, 3]);
  assert.match(rows[0].perLang.de.miss.target, /Kennwort/);
});

test('extract-evidence reads a termbase the way real ones are written: nested term groups, part of speech, one term in two entries', () => {
  const tbx = `<martif type="TBX" xml:lang="en-US"><text><body>
    <termEntry id="c1"><descrip type="context">Send a report.</descrip>
      <langSet xml:lang="en-US"><ntig><termGrp><term>report</term><termNote type="partOfSpeech">noun</termNote></termGrp></ntig>
        <descripGrp><descrip type="definition">a written account</descrip></descripGrp></langSet>
      <langSet xml:lang="de"><ntig><termGrp><term>Bericht</term></termGrp></ntig></langSet></termEntry>
    <termEntry id="c2">
      <langSet xml:lang="en-US"><ntig><termGrp><term>report</term><termNote type="partOfSpeech">verb</termNote></termGrp></ntig></langSet>
      <langSet xml:lang="de"><ntig><termGrp><term>melden</term></termGrp></ntig></langSet></termEntry>
  </body></text></martif>`;
  const entries = parseTbx(tbx);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].note, 'a written account', 'the definition, not the example sentence');
  const rows = glossaryUse({ de: [{ src: 'Send report', tgt: 'Bericht senden' }, { src: 'Report a problem', tgt: 'Problem melden' }] }, entries, 'en-US');
  assert.equal(rows.length, 1, 'one row per source term');
  assert.equal(rows[0].pos, 'noun, verb');
  assert.deepEqual(rows[0].perLang.de.wanted, ['Bericht', 'melden']);
  assert.deepEqual([rows[0].perLang.de.followed, rows[0].perLang.de.uses], [2, 2]);
});

test('extract-evidence reads a glossary CSV with en and de columns and a part of speech, and XLIFF as an app builder writes it', () => {
  const entries = glossaryFromCsv('en,de,pos,description\naccount,Konto,noun,Einzahl\n"action hook",Action-Hook,noun,\nactivate,aktivieren,verb,\nactivate,aktiviere,verb,\n');
  assert.equal(entries.length, 4);
  assert.deepEqual(entries[0], { terms: { en: ['account'], de: ['Konto'] }, note: 'Einzahl', status: {}, pos: 'noun' });
  const rows = glossaryUse({}, entries, 'en');
  assert.deepEqual(rows.find((r) => r.term === 'activate').perLang.de.wanted, ['aktivieren', 'aktiviere']);
  const xliff = `<?xml version="1.0" encoding="utf-8"?>
<xliff xmlns="urn:oasis:names:tc:xliff:document:1.2" version="1.2">
  <file original="a.strings" source-language="en-US" target-language="de" datatype="plaintext"><header><tool tool-id="x"/></header><body>
    <trans-unit id="1" xml:space="preserve"><source>Open in New Tab</source><target state="translated">In neuem Tab öffnen</target><note>Menu item</note></trans-unit>
    <trans-unit id="2" xml:space="preserve"><source>Not yet</source><note>No target here</note></trans-unit></body></file>
  <file original="b.strings" source-language="en-US" target-language="de" datatype="plaintext"><body>
    <trans-unit id="3" xml:space="preserve"><source>Tap &amp; hold</source><target>Tippen &amp; halten</target></trans-unit></body></file>
</xliff>`;
  const pairs = parseXliff(xliff);
  assert.deepEqual(pairs.map((p) => [p.src, p.tgt, p.lang]), [['Open in New Tab', 'In neuem Tab öffnen', 'de'], ['Tap & hold', 'Tippen & halten', 'de']]);
});

test('extract-evidence treats inline tags written as text marks as markup: {1} is a placeholder, {1>Save<1} keeps only its text', () => {
  assert.equal(dropTagMarks('Click {1>Save<1} to keep your changes.'), 'Click Save to keep your changes.');
  assert.equal(dropTagMarks('You have {1} new messages.'), 'You have {1} new messages.', 'a standalone mark stays, like any placeholder');
  for (const kept of ['{count, plural, one {# file} other {# files}}', 'Hello {name}, you have %(n)s and %1$s', '{0} of {1}', 'a < b and 1 > 0']) assert.equal(dropTagMarks(kept), kept);

  const marked = join(here, 'fixtures/extract-marks/text-marks.tmx');
  const r = analyze({ inputs: [marked] });
  assert.deepEqual(Object.keys(r.languages), ['es-ES']);
  const es = r.languages['es-ES'];
  assert.equal(es.segments, 5);
  // The same memory with the paired marks taken out by hand counts the same words: no mark is a word.
  const dir = mkdtempSync(join(tmpdir(), 'marks-'));
  writeFileSync(join(dir, 'plain.tmx'), readText(marked).replace(/\{\d+&gt;|&lt;\d+\}/g, ''));
  const plain = analyze({ inputs: [join(dir, 'plain.tmx')] }).languages['es-ES'];
  assert.equal(es.sourceWords, plain.sourceWords);
  assert.equal(es.sourceWords, 23);
  assert.deepEqual(es.length, plain.length);
  assert.ok(!/\{\d+>|<\d+\}/.test(JSON.stringify(r)), 'no paired mark is left in the evidence');
  assert.equal(es.formality.leading, 'usted');
  const shown = Object.values(es.formality.examples).flat().map((e) => e.target);
  assert.ok(shown.includes('Tiene {1} mensajes nuevos.') || shown.includes('Haga clic en Guardar para conservar sus cambios.'), shown.join(' | '));
  // one segment in one language is below the usual threshold for a name, so ask for every candidate
  const names = analyze({ inputs: [marked], min: 1 }).names.always.map((n) => n.name);
  assert.ok(names.includes('Tally Plus'), 'a name inside paired marks is still found');
  assert.ok(!names.includes('Save') && !names.some((n) => /\d/.test(n)), names.join(', '));

  const rows = glossaryUse({ es: [{ src: dropTagMarks('Click {1>Save<1} changes'), tgt: dropTagMarks('Guardar {1>los cambios<1}') }] },
    [{ terms: { en: ['save changes'], es: ['guardar los cambios'] }, note: '', status: {} }], 'en');
  assert.deepEqual([rows[0].perLang.es.followed, rows[0].perLang.es.uses], [1, 1], 'a term that a mark cut in two still matches');
});
