#!/usr/bin/env node
// Reads what a team already has (translation memory, glossary, the site's
// pages as Markdown) and writes the evidence an agent needs to fill
// LOCALIZATION.md: languages, how each language addresses the reader, names
// that are never translated, how terms are translated and how consistently,
// and the punctuation and number conventions in use.
//
// It measures. It does not decide. Every number comes with example pairs so a
// person who speaks the language can check it.
//
//   node extract-evidence.mjs exports/                 # TMX, PO, XLIFF, TBX, CSV in a folder
//   node extract-evidence.mjs memory.tmx glossary.tbx
//   node extract-evidence.mjs --site site-markdown/    # one Markdown file per page
//   node extract-evidence.mjs memory.tmx --terms "workspace, invoice"
//   node extract-evidence.mjs exports/ --previous localization-evidence/evidence.json
//
// Plain Node 18+, no dependencies.
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, extname, basename, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------- reading files

export function readText(path) {
  const buf = readFileSync(path);
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf.subarray(2));
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder('utf-16be').decode(buf.subarray(2));
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return buf.subarray(3).toString('utf8');
  return buf.toString('utf8');
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function decodeXml(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

// Inline codes carry formatting, not words: drop them and what they wrap as code.
function segText(xml) {
  return decodeXml(
    xml
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<(bpt|ept|ph|it|ut|x|bx|ex|sc|ec)\b[^>]*?(\/>|>[\s\S]*?<\/\1>)/g, ' ')
      .replace(/<[^>]+>/g, '')
  ).replace(/[ \t\r\n]+/g, ' ').trim();
}

export function normTag(tag) {
  const parts = String(tag || '').trim().replace(/_/g, '-').split('-').filter(Boolean);
  if (!parts.length) return '';
  return parts.map((p, i) => (i === 0 ? p.toLowerCase() : p.length === 2 ? p.toUpperCase() : p.length === 4 ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p)).join('-');
}
const base = (tag) => normTag(tag).split('-')[0];

// Each parser returns { source, pairs: [{ src, tgt, lang }] }.
export function parseTmx(text) {
  const srclang = normTag((text.match(/<header\b[^>]*\bsrclang\s*=\s*"([^"]+)"/i) || [])[1] || '');
  const units = [];
  for (const tu of text.matchAll(/<tu\b[^>]*>([\s\S]*?)<\/tu>/gi)) {
    const variants = {};
    for (const tuv of tu[1].matchAll(/<tuv\b([^>]*)>([\s\S]*?)<\/tuv>/gi)) {
      const lang = normTag((tuv[1].match(/\b(?:xml:)?lang\s*=\s*"([^"]+)"/i) || [])[1] || '');
      const seg = (tuv[2].match(/<seg\b[^>]*>([\s\S]*?)<\/seg>/i) || [])[1];
      if (lang && seg != null) variants[lang] = segText(seg);
    }
    units.push(variants);
  }
  return { srclang, units };
}

export function parsePo(text, fallbackLang = '') {
  const unq = (s) => s.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  const entries = [];
  let cur = null, field = null;
  const flush = () => { if (cur) entries.push(cur); cur = null; field = null; };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    if (line.startsWith('#')) { if (line.startsWith('#,') && /\bfuzzy\b/.test(line)) { cur = cur || { str: {} }; cur.fuzzy = true; } continue; }
    const m = line.match(/^(msgctxt|msgid_plural|msgid|msgstr(?:\[(\d+)\])?)\s+"(.*)"$/);
    if (m) {
      cur = cur || { str: {} };
      if (m[1] === 'msgid' && cur.id != null) { flush(); cur = { str: {} }; }
      if (m[1] === 'msgid') { cur.id = unq(m[3]); field = ['id']; }
      else if (m[1] === 'msgid_plural') { cur.plural = unq(m[3]); field = ['plural']; }
      else if (m[1] === 'msgctxt') { cur.ctx = unq(m[3]); field = ['ctx']; }
      else { const i = m[2] ?? '0'; cur.str[i] = unq(m[3]); field = ['str', i]; }
      continue;
    }
    const c = line.match(/^"(.*)"$/);
    if (c && cur && field) {
      if (field[0] === 'str') cur.str[field[1]] += unq(c[1]); else cur[field[0]] += unq(c[1]);
    }
  }
  flush();
  const header = entries.find((e) => e.id === '');
  const lang = normTag((header?.str['0']?.match(/^Language:\s*([A-Za-z_@-]+)/m) || [])[1] || fallbackLang);
  const pairs = [];
  for (const e of entries) {
    if (!e.id || e.fuzzy) continue;
    const forms = Object.keys(e.str).sort((a, b) => a - b).map((k) => e.str[k]);
    if (forms[0]) pairs.push({ src: e.id, tgt: forms[0] });
    if (e.plural && forms.length > 1 && forms.at(-1)) pairs.push({ src: e.plural, tgt: forms.at(-1) });
  }
  return { lang, pairs };
}

export function parseXliff(text) {
  const out = [];
  const v2 = text.match(/<xliff\b[^>]*\bsrcLang\s*=\s*"([^"]+)"[^>]*>/i);
  if (v2) {
    const trg = normTag((v2[0].match(/\btrgLang\s*=\s*"([^"]+)"/i) || [])[1] || '');
    for (const s of text.matchAll(/<segment\b[^>]*>([\s\S]*?)<\/segment>/gi)) {
      const src = (s[1].match(/<source\b[^>]*>([\s\S]*?)<\/source>/i) || [])[1];
      const tgt = (s[1].match(/<target\b[^>]*>([\s\S]*?)<\/target>/i) || [])[1];
      if (src != null && tgt != null) out.push({ src: segText(src), tgt: segText(tgt), lang: trg, srcLang: normTag(v2[1]) });
    }
    return out;
  }
  for (const f of text.matchAll(/<file\b([^>]*)>([\s\S]*?)<\/file>/gi)) {
    const srcLang = normTag((f[1].match(/\bsource-language\s*=\s*"([^"]+)"/i) || [])[1] || '');
    const trg = normTag((f[1].match(/\btarget-language\s*=\s*"([^"]+)"/i) || [])[1] || '');
    for (const u of f[2].matchAll(/<trans-unit\b[^>]*>([\s\S]*?)<\/trans-unit>/gi)) {
      const src = (u[1].match(/<source\b[^>]*>([\s\S]*?)<\/source>/i) || [])[1];
      const tgt = (u[1].match(/<target\b[^>]*>([\s\S]*?)<\/target>/i) || [])[1];
      if (src != null && tgt != null) out.push({ src: segText(src), tgt: segText(tgt), lang: trg, srcLang });
    }
  }
  return out;
}

// A glossary is a list of entries: { terms: { lang: [term, …] }, note, status: { lang: { term: status } } }.
export function parseTbx(text) {
  const entries = [];
  for (const e of text.matchAll(/<(termEntry|conceptEntry)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const entry = { terms: {}, note: '', status: {} };
    const head = e[2].split(/<(?:langSet|langSec)\b/i)[0];
    const def = head.match(/<descrip\b[^>]*type\s*=\s*"definition"[^>]*>([\s\S]*?)<\/descrip>/i) || head.match(/<note\b[^>]*>([\s\S]*?)<\/note>/i);
    if (def) entry.note = segText(def[1]);
    for (const ls of e[2].matchAll(/<(langSet|langSec)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
      const lang = normTag((ls[2].match(/\b(?:xml:)?lang\s*=\s*"([^"]+)"/i) || [])[1] || '');
      if (!lang) continue;
      for (const tig of ls[3].matchAll(/<(tig|ntig|termSec)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
        const term = (tig[2].match(/<term\b[^>]*>([\s\S]*?)<\/term>/i) || [])[1];
        if (term == null) continue;
        const t = segText(term);
        (entry.terms[lang] ||= []).push(t);
        const st = tig[2].match(/<termNote\b[^>]*type\s*=\s*"(?:administrativeStatus|usageStatus|normativeAuthorization)"[^>]*>([\s\S]*?)<\/termNote>/i);
        if (st) (entry.status[lang] ||= {})[t] = segText(st[1]);
        const pos = tig[2].match(/<termNote\b[^>]*type\s*=\s*"partOfSpeech"[^>]*>([\s\S]*?)<\/termNote>/i);
        if (pos && !entry.pos) entry.pos = segText(pos[1]);
        if (!entry.note) { const d = tig[2].match(/<descrip\b[^>]*type\s*=\s*"definition"[^>]*>([\s\S]*?)<\/descrip>/i) || ls[3].match(/<descrip\b[^>]*type\s*=\s*"definition"[^>]*>([\s\S]*?)<\/descrip>/i); if (d) entry.note = segText(d[1]); }
      }
    }
    if (Object.keys(entry.terms).length) entries.push(entry);
  }
  return entries;
}

export function parseCsv(text) {
  const first = text.split(/\r?\n/)[0] || '';
  const delim = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

const LANGUAGE_NAMES = {
  english: 'en', spanish: 'es', portuguese: 'pt', french: 'fr', german: 'de', italian: 'it', dutch: 'nl', swedish: 'sv',
  danish: 'da', norwegian: 'nb', finnish: 'fi', polish: 'pl', czech: 'cs', russian: 'ru', ukrainian: 'uk', turkish: 'tr',
  greek: 'el', hebrew: 'he', arabic: 'ar', hindi: 'hi', thai: 'th', vietnamese: 'vi', indonesian: 'id', japanese: 'ja',
  korean: 'ko', chinese: 'zh',
};
const asLang = (h) => {
  const s = h.trim();
  if (/^[a-z]{2,3}([-_][A-Za-z0-9]{2,8})*$/.test(s) && !['term', 'note', 'notes', 'pos', 'tag', 'tags', 'key', 'id'].includes(s.toLowerCase())) return normTag(s);
  const name = s.toLowerCase().replace(/\s*\(.*\)$/, '');
  return LANGUAGE_NAMES[name] || '';
};

export function glossaryFromCsv(text, source = '') {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim());
  const langCols = header.map((h, i) => [asLang(h), i]).filter(([l]) => l);
  if (langCols.length < 2 && !(langCols.length === 1 && header.some((h) => /^(term|source|source term)$/i.test(h)))) return [];
  const termCol = header.findIndex((h) => /^(term|source|source term)$/i.test(h));
  const noteCol = header.findIndex((h) => /^(notes?|description|definition|comment|context)$/i.test(h));
  const statusCol = header.findIndex((h) => /^(status|forbidden|do not translate|dnt|non-translatable)$/i.test(h));
  const posCol = header.findIndex((h) => /^(pos|part of speech)$/i.test(h));
  const srcLang = normTag(source) || (termCol >= 0 ? 'source' : langCols[0][0]);
  const entries = [];
  for (const r of rows.slice(1)) {
    const entry = { terms: {}, note: noteCol >= 0 ? (r[noteCol] || '').trim() : '', status: {} };
    if (termCol >= 0 && (r[termCol] || '').trim()) entry.terms[srcLang] = [(r[termCol] || '').trim()];
    for (const [lang, i] of langCols) if ((r[i] || '').trim()) (entry.terms[lang] ||= []).push(...r[i].split(/\s*\|\s*/).map((t) => t.trim()).filter(Boolean));
    if (statusCol >= 0 && (r[statusCol] || '').trim()) entry.flag = r[statusCol].trim();
    if (posCol >= 0 && (r[posCol] || '').trim()) entry.pos = r[posCol].trim();
    if (Object.keys(entry.terms).length) entries.push(entry);
  }
  return entries;
}

// ---------------------------------------------------------------- text helpers

const PLACEHOLDER = /%\([\w.]+\)[sdif]|%\d*\$?[sdif@]|\{\{[^}]*\}\}|\{[\w.,# ]*\}|<[^>]+>|https?:\/\/\S+|\b[\w.+-]+@[\w-]+\.[\w.-]+\b|&[a-z]+;|(?<![\p{L}\p{N}])(?:[\w-]+\.)+(?:com|org|net|io|app|dev|co|ai|md|json|csv|zip|html|txt|pdf)\b(?:\/[^\s)]*)?|(?<![\p{L}\p{N}<])\/[a-z0-9][\w\/.-]*/gu;
// Some translation platforms write inline tags as text marks inside the segment, not as TMX or XLIFF
// elements: {1} where a tag stands alone, {1>Save<1} around the text a tag wraps. The paired marks
// are markup, so they go and the text between them stays. {1} stays visible, like any placeholder,
// and is never counted as a word. Neither form is ICU or printf syntax, which are left as they are.
const TAG_MARK = /\{\d+>|<\d+\}/g;
export const dropTagMarks = (s) => s.replace(TAG_MARK, '');
const strip = (s) => dropTagMarks(s).replace(PLACEHOLDER, ' ');
const SCRIPTS = {
  ja: /[぀-ヿ]/, ko: /[가-힯]/, zh: /[一-鿿]/, ar: /[؀-ۿ]/, he: /[֐-׿]/,
  ru: /[Ѐ-ӿ]/, uk: /[Ѐ-ӿ]/, el: /[Ͱ-Ͽ]/, th: /[฀-๿]/, hi: /[ऀ-ॿ]/,
  fa: /[؀-ۿ]/, ur: /[؀-ۿ]/, bg: /[Ѐ-ӿ]/,
};
export const isNonLatin = (lang) => base(lang) in SCRIPTS;
const RTL = new Set(['ar', 'he', 'fa', 'ur', 'ps', 'yi', 'dv']);
const SPACELESS = new Set(['ja', 'zh', 'th']);
const words = (s) => strip(s).match(/[\p{L}\p{N}][\p{L}\p{N}'’.+#-]*[\p{L}\p{N}+#]|[\p{L}\p{N}]/gu) || [];
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A name can sit right against kana, hangul or an Arabic prefix, so only Latin letters and digits end it.
const hasLatinToken = (text, token) => new RegExp(`(?<![\\p{sc=Latin}\\p{N}])${escapeRe(token)}(?![\\p{sc=Latin}\\p{N}])`, 'u').test(text);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const clip = (s, n = 140) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

// ---------------------------------------------------------------- how each language addresses the reader

// strong: unambiguous. weak: also a third-person form, so it only counts where
// the source sentence speaks to the reader ("you", "your").
const IU = 'iu';
const w = (alts, flags = IU) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${alts})(?![\\p{L}\\p{N}])`, flags);
export const FORMALITY = {
  es: { forms: {
    'tú': { strong: [w('tú|tu|tus|te|ti|contigo|tuy[oa]s?')] },
    'usted': { strong: [w('usted|ustedes|ud\\.|uds\\.')], weak: [w('su|sus|le|les|suy[oa]s?')] },
    'vosotros': { strong: [w('vosotr[oa]s|vuestr[oa]s?|os')] },
  } },
  pt: { forms: {
    'você': { strong: [w('você|vocês')], weak: [w('seu|sua|seus|suas|lhe')] },
    'tu': { strong: [w('tu|teu|tua|teus|tuas')] },
    'o senhor / a senhora': { strong: [w('o senhor|a senhora|os senhores|as senhoras')] },
  } },
  fr: { forms: {
    'vous': { strong: [w('vous|votre|vos|vôtres?'), /^(?:\P{L})*\p{Lu}\p{Ll}+ez(?![\p{L}])/u] },
    'tu': { strong: [w('tu|toi|ta|tes'), /(?<![\p{L}])t['’](?=\p{L})/iu] }, // not "ton": it is also the noun "tone"
  } },
  de: { forms: {
    'Sie': { strong: [/(?<=[\p{Ll}\p{N},;:] )Sie(?![\p{L}])/u, /(?<![\p{L}])Ihnen(?![\p{L}])/u, /(?<=[\p{Ll}\p{N},;:] )Ihr(?:e|en|em|er|es)?(?![\p{L}])/u], weak: [/^(?:\P{L})*Sie(?![\p{L}])/u, /^(?:\P{L})*Ihr(?:e|en|em|er|es)?(?![\p{L}])/u] },
    'du': { strong: [w('du|dich|dir|dein(?:e|en|em|er|es)?')] },
  } },
  it: { forms: {
    'tu': { strong: [w('tu|tuo|tua|tuoi|tue|ti|te')] },
    'Lei': { strong: [/(?<=[\p{Ll}\p{N},;:] )(?:Lei|Suo|Sua|Suoi|Sue)(?![\p{L}])/u], weak: [w('suo|sua|suoi|sue')] },
    'voi': { strong: [w('voi|vostr[oaie]')] },
  } },
  nl: { forms: { 'je': { strong: [w('je|jij|jou|jouw')] }, 'u': { strong: [w('u|uw')] } } },
  sv: { forms: { 'du': { strong: [w('du|dig|din|ditt|dina')] }, 'ni': { strong: [w('ni')], weak: [w('er|ert|era')] } } },
  ru: { forms: { 'вы': { strong: [w('вы|вас|вам|вами|ваш[аеиу]?|вашего|вашей|вашим|ваших')] }, 'ты': { strong: [w('ты|тебя|тебе|тобой|тво[йяёи]|твоего|твоей|твоим|твоих')] } } },
  zh: { forms: { '您': { strong: [/您/u] }, '你': { strong: [/你/u] } } },
  ja: { sentence: true, forms: {
    'です/ます': { strong: [/(?:です|ます|ません|ました|でした|ください|でしょう|ましょう)(?:か|ね|よ)?$/u] },
    'だ/である': { strong: [/(?:だ|である|だった|であった|ではない)$/u] },
  } },
  // Requests ending in -세요 are used with both styles in interface text, so they are counted apart.
  ko: { sentence: true, neutral: /세요$/u, neutralLabel: 'requests ending in -세요, used with either style', forms: {
    '합니다': { strong: [/(?:니다|니까|십시오|시오)$/u] },
    '해요': { strong: [/요$/u] },
    '한다': { strong: [/(?:[^니]다|는가|ㄴ가)$/u] },
  } },
};
const SECOND_PERSON = { en: /\b(you|your|yours|yourself|you['’](?:re|ll|ve|d))\b/i };

// Spanish drops the pronoun, so the verb carries the form: "Guarda los cambios" is tú, "Guarde los
// cambios" is usted. Each pair is the command for tú and for usted of a verb interfaces use. Verbs
// whose tú command is also a common noun or adjective (cuenta, prueba, descarga, activa, marca) are
// left out. A first measure, for Spanish only.
const ES_COMMANDS = ('guarda/guarde abre/abra escribe/escriba añade/añada agrega/agregue selecciona/seleccione elige/elija haz/haga ' +
  'introduce/introduzca ingresa/ingrese inicia/inicie cierra/cierre pega/pegue sube/suba envía/envíe elimina/elimine borra/borre ' +
  'edita/edite cambia/cambie usa/use utiliza/utilice comprueba/compruebe verifica/verifique revisa/revise confirma/confirme ' +
  'cancela/cancele continúa/continúe vuelve/vuelva intenta/intente desactiva/desactive conecta/conecte comparte/comparta ' +
  'exporta/exporte importa/importe instala/instale actualiza/actualice configura/configure pulsa/pulse lee/lea obtén/obtenga ' +
  'empieza/empiece comienza/comience contacta/contacte acepta/acepte permite/permita mueve/mueva arrastra/arrastre suelta/suelte ' +
  'rellena/rellene descubre/descubra explora/explore gestiona/gestione administra/administre traduce/traduzca pide/pida ' +
  'solicita/solicite recibe/reciba mantén/mantenga pon/ponga ten/tenga sigue/siga recuerda/recuerde aprende/aprenda conoce/conozca ' +
  'encuentra/encuentre oculta/oculte quita/quite deja/deje toma/tome responde/responda ' +
  'únete/únase regístrate/regístrese suscríbete/suscríbase asegúrate/asegúrese inténtalo/inténtelo pruébalo/pruébelo ' +
  'descárgalo/descárguelo contáctanos/contáctenos escríbenos/escríbanos cuéntanos/cuéntenos dinos/díganos').split(' ').map((p) => p.split('/'));
const commandRe = (forms) => new RegExp(`(?:^|[.!?…:]\\s+)[¡¿"“«(\\s]*(?:${[...new Set(forms)].join('|')})(?![\\p{L}])`, 'iu');
const COMMANDS = { es: { 'tú': commandRe(ES_COMMANDS.map((p) => p[0])), 'usted': commandRe(ES_COMMANDS.map((p) => p[1])) } };
// "Save the file" is a command; "Saves the file" describes. Only the first kind tells tú from a third person.
const sourceIsCommand = (src) => { const first = (strip(src).trim().match(/^[^\p{L}]*(\p{L}+)/u) || [])[1] || ''; return /^\p{Lu}/u.test(first) && (!/s$/.test(first) || /(ss|us)$/.test(first)); };

export function measureCommands(lang, units) {
  const spec = COMMANDS[base(lang)];
  if (!spec) return null;
  const counts = {}, examples = {};
  for (const form of Object.keys(spec)) { counts[form] = 0; examples[form] = []; }
  for (const u of units) {
    const text = strip(u.text);
    for (const [form, re] of Object.entries(spec)) {
      if (!re.test(text)) continue;
      // The tú command is spelled like the third person ("Guarda" also means "it saves"), so with a
      // source beside it we count it only when the source is a command too.
      if (form === 'tú' && u.src != null && !sourceIsCommand(u.src)) continue;
      counts[form]++;
      if (examples[form].length < 3) examples[form].push(u.src ? { source: clip(u.src), target: clip(u.text) } : { target: clip(u.text) });
    }
  }
  return { counts, examples };
}

function sentences(text) {
  return text.split(/(?<=[。．.!?！？])\s*|\n+/u).map((s) => s.replace(/[\s。．.!?！？、,)）」』"”']+$/u, '').trim()).filter(Boolean);
}

// units: [{ text, addressed }] where addressed is true when the source sentence speaks to the reader.
export function measureFormality(lang, units) {
  const spec = FORMALITY[base(lang)];
  if (!spec) return null;
  const counts = {}, examples = {};
  let marked = 0, mixed = 0, looked = 0, neutral = 0;
  for (const name of Object.keys(spec.forms)) { counts[name] = 0; examples[name] = []; }
  for (const u of units) {
    const parts = spec.sentence ? sentences(strip(u.text)) : [strip(u.text)];
    for (const part of parts) {
      looked++;
      if (spec.neutral?.test(part)) { neutral++; continue; }
      const strongHits = [], weakHits = [];
      for (const [name, f] of Object.entries(spec.forms)) {
        if ((f.strong || []).some((re) => re.test(part))) strongHits.push(name);
        else if (u.addressed && (f.weak || []).some((re) => re.test(part))) weakHits.push(name);
      }
      // A word that could be third person does not outweigh one that cannot.
      const hit = strongHits.length ? strongHits : weakHits;
      if (!hit.length) continue;
      marked++;
      if (hit.length > 1) { mixed++; continue; }
      counts[hit[0]]++;
      if (examples[hit[0]].length < 3) examples[hit[0]].push(u.src ? { source: clip(u.src), target: clip(u.text) } : { target: clip(part) });
    }
  }
  const clear = Object.values(counts).reduce((a, b) => a + b, 0);
  const [leading, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return { looked, marked, mixed, counts, leading: n ? leading : null, share: pct(n, clear), examples, ...(spec.neutral ? { neutral, neutralLabel: spec.neutralLabel } : {}) };
}

// Regional spellings and words, where one tag covers more than one market.
const REGION = {
  pt: { 'Brazil (pt-BR)': w('você|vocês|tela|usuários?|arquivos?|cadastro|celular|baixar|equipe|gerenciar'), 'Portugal (pt-PT)': w('ecrã|utilizador(?:es)?|ficheiros?|registo|telemóvel|transferir|equipa|gerir|a carregar') },
  es: { 'Spain': w('ordenador(?:es)?|vosotr[oa]s|vuestr[oa]s?|móvil|pulsa(?:r)?'), 'Latin America': w('computadora|celular|ustedes') },
  zh: { 'Simplified': /[们这为个来时说国会对发开关过还进问间页词语计数设转网请录择选简传显]/u, 'Traditional': /[們這為個來時說國會對發開關過還進問間頁詞語計數設轉網請錄擇選簡傳顯]/u },
};
function measureRegion(lang, texts) {
  const spec = REGION[base(lang)];
  if (!spec) return null;
  const out = {};
  for (const [name, re] of Object.entries(spec)) out[name] = texts.reduce((n, t) => n + (re.test(t) ? 1 : 0), 0);
  return Object.values(out).some(Boolean) ? out : null;
}

// ---------------------------------------------------------------- conventions

const QUOTES = [['“…”', /“[^”]{1,200}”/gu], ['„…“', /„[^“”]{1,200}[“”]/gu], ['«…»', /«[^»]{1,200}»/gu], ['「…」', /「[^」]{1,200}」/gu], ['『…』', /『[^』]{1,200}』/gu], ['"…"', /"[^"]{1,200}"/gu], ['‘…’', /‘[^’]{1,200}’/gu]];
function measureConventions(lang, pairs) {
  const out = { quotes: {}, thousands: {}, decimals: {}, beforeColon: {}, percent: {}, ellipsis: {}, endPunctuation: {} };
  const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };
  const sepName = (c) => ({ ',': 'comma (1,234)', '.': 'period (1.234)', ' ': 'space (1 234)', ' ': 'no-break space (1 234)', ' ': 'narrow no-break space (1 234)', "'": 'apostrophe (1’234)', '’': 'apostrophe (1’234)', '': 'none (1234)' })[c] || c;
  for (const { src, tgt } of pairs) {
    const t = strip(tgt);
    for (const [name, re] of QUOTES) { const m = t.match(re); if (m) out.quotes[name] = (out.quotes[name] || 0) + m.length; }
    if (src) {
      for (const m of strip(src).matchAll(/(?<![\d.,])(\d{1,3})((?:,\d{3})+)(?![\d,])/g)) {
        const groups = (m[1] + m[2]).split(',');
        const found = t.match(new RegExp(`(?<!\\d)${groups[0]}([.,\\u00a0\\u202f '’]?)${groups.slice(1).join('[.,\\u00a0\\u202f \'’]?')}(?!\\d)`));
        if (found) bump(out.thousands, sepName(found[1]));
      }
      for (const m of strip(src).matchAll(/(?<![\d.,])(\d+)\.(\d{1,2})(?![\d.])/g)) {
        const found = t.match(new RegExp(`(?<![\\d.,])${m[1]}([.,])${m[2]}(?!\\d)`));
        if (found) bump(out.decimals, found[1] === ',' ? 'comma (1,5)' : 'period (1.5)');
      }
    }
    for (const m of t.matchAll(/(\S)([   ]?)[:;!?](?=\s|$)/gu)) {
      if (/[\p{L}\p{N})»”]/u.test(m[1])) bump(out.beforeColon, m[2] === '' ? 'no space' : m[2] === ' ' ? 'space' : m[2] === ' ' ? 'no-break space' : 'narrow no-break space');
    }
    for (const m of t.matchAll(/\d([   ]?)[%٪％]/gu)) bump(out.percent, m[1] === '' ? '50%' : '50 %');
    if (/…/.test(t)) bump(out.ellipsis, '…'); else if (/\.\.\./.test(t)) bump(out.ellipsis, '...');
    const end = t.trim().match(/[。．.！!？?]$/u);
    if (end && (SPACELESS.has(base(lang)) || base(lang) === 'ko')) bump(out.endPunctuation, end[0]);
  }
  for (const k of Object.keys(out)) if (!Object.keys(out[k]).length) delete out[k];
  return out;
}

function measureLength(pairs) {
  const short = [], long = [];
  for (const { src, tgt } of pairs) {
    const s = strip(src).trim().length, t = strip(tgt).trim().length;
    if (!s || !t) continue;
    if (s <= 20) short.push(t / s); else if (s >= 70) long.push(t / s);
  }
  const f = (x) => (x == null ? null : Math.round(x * 100));
  return { shortStrings: short.length, shortMedianPct: f(median(short)), longStrings: long.length, longMedianPct: f(median(long)) };
}

// ---------------------------------------------------------------- names kept as written

const CONNECT = '(?:to|of|the|for|and|in|on|by|with|&)';
// Names are looked for in Latin script, where capitals mark them. A word may
// hold a dot or a hyphen (Node.js, AGPL-3.0) but never ends on one, so a name
// stops at the end of its sentence.
const LAT = '\\p{sc=Latin}\\p{N}';
const WORD = `[${LAT}+#]*(?:[.-][${LAT}+#]+)*`;
const CAP = '(?=\\p{sc=Latin})\\p{Lu}';
const NAME_RE = new RegExp(`(?<![${LAT}])${CAP}${WORD}(?: (?:${CONNECT} )?(?:${CAP}|\\p{N})${WORD}){0,3}`, 'gu');
const SHAPED_RE = new RegExp(`(?<![${LAT}])(?=[${LAT}+#.-]*\\p{Ll}[${LAT}+#.-]*(?:${CAP}|\\p{N})|[${LAT}+#.-]*\\p{N}[${LAT}+#.-]*\\p{sc=Latin})[${LAT}][${LAT}+#.-]*[${LAT}+#]`, 'gu');
const LOWER_RE = new RegExp(`(?<![${LAT}./@_=-])[a-z][a-z0-9]{2,}(?![${LAT}/@_=-]|\\.\\p{sc=Latin})`, 'gu');

// A lowercase word that opens a sentence is written that way on purpose: a brand.
const OPENS_RE = new RegExp(`(?:^|[.!?:]\\s+)([a-z][a-z0-9]{2,})(?![${LAT}/@_=.-])`, 'gu');
const opensSentence = (text) => new Set([...strip(text).trim().matchAll(OPENS_RE)].map((m) => m[1]));

function nameCandidates(text, withLower) {
  const out = new Set();
  const clean = strip(text);
  for (const m of clean.matchAll(NAME_RE)) {
    const parts = m[0].split(' ');
    // Every run of whole words inside the match is a candidate ("Claude Code" and "Claude").
    for (let i = 0; i < parts.length; i++) for (let j = i; j < parts.length; j++) {
      const sub = parts.slice(i, j + 1);
      if (new RegExp(`^${CONNECT}$`).test(sub[0]) || new RegExp(`^${CONNECT}$`).test(sub.at(-1))) continue;
      const s = sub.join(' ');
      if (s.length >= 2 && /\p{L}/u.test(s)) out.add(s);
    }
  }
  for (const m of clean.matchAll(SHAPED_RE)) out.add(m[0]);
  if (withLower) for (const m of clean.matchAll(LOWER_RE)) out.add(m[0]);
  for (const name of out) if (STOP.has(name.toLowerCase())) out.delete(name); // "Your", "How", "New" open sentences; they name nothing
  return out;
}

export function keptNames(byLang, { min = 3 } = {}) {
  const langs = Object.keys(byLang);
  const strongLangs = langs.filter(isNonLatin);
  const stats = new Map(); // name → { lang → [uses, kept] }
  const opens = new Set();
  for (const lang of langs) {
    for (const { src, tgt } of byLang[lang]) {
      for (const name of opensSentence(src)) opens.add(name);
      for (const name of nameCandidates(src, true)) {
        let s = stats.get(name); if (!s) stats.set(name, (s = {}));
        const c = (s[lang] ||= [0, 0]);
        c[0]++;
        if (hasLatinToken(tgt, name)) c[1]++;
      }
    }
  }
  const rows = [];
  for (const [name, s] of stats) {
    const uses = Math.max(...Object.values(s).map((c) => c[0]));
    // Ten languages keeping a name once is as much evidence as one language keeping it ten times.
    if (Object.values(s).reduce((n, c) => n + c[0], 0) < min) continue;
    const per = {}; let keptLangs = 0, counted = 0;
    for (const lang of langs) {
      const c = s[lang]; if (!c || !c[0]) continue;
      counted++;
      per[lang] = [c[1], c[0]];
      if (c[1] / c[0] >= 0.9) keptLangs++;
    }
    if (!keptLangs) continue;
    const lower = /^[a-z0-9]+$/.test(name);
    const strong = strongLangs.some((l) => per[l] && per[l][0] / per[l][1] >= 0.9);
    // A lowercase word needs every language and more than a passing use, and either a language in
    // another script that kept it or a sentence that starts with it.
    if (lower && !((strong || opens.has(name)) && keptLangs === counted && uses >= min)) continue;
    rows.push({ name, uses, keptIn: keptLangs, languages: counted, strong, per });
  }
  // A word that only ever appears inside a longer kept name is not a name of its own.
  const always = rows.filter((r) => r.keptIn === r.languages);
  const longer = rows.filter((r) => /\s/.test(r.name));
  const covered = (r) => longer.filter((l) => l !== r && l.name.length > r.name.length && hasLatinToken(l.name, r.name)).reduce((n, l) => n + l.uses, 0) >= r.uses * 0.8;
  const pick = (list) => list.filter((r) => !covered(r)).sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name));
  return { always: pick(always), sometimes: pick(rows.filter((r) => r.keptIn !== r.languages && (/\s/.test(r.name) || r.keptIn / r.languages >= 0.5))) };
}

// ---------------------------------------------------------------- how a term is translated

const STOP = new Set(('a an the and or but if then else for to of in on at by with from into over under about as is are was were be been being ' +
  'it its this that these those you your yours we our us they their them he she his her i me my not no yes can could will would should may might must ' +
  'do does did done have has had having get got more most less least than too very just only also any all each every some such other another same ' +
  'so up out off down when where what which who whom how why there here now new one two three first next last per via').split(' '));

function grams(text, lang, maxN = 3) {
  const out = new Set();
  const t = strip(text).toLowerCase();
  if (SPACELESS.has(base(lang))) {
    for (const run of t.match(/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}ー]+/gu) || []) {
      for (let n = 2; n <= 6; n++) for (let i = 0; i + n <= run.length; i++) out.add(run.slice(i, i + n));
    }
    for (const tok of t.match(/[a-z][a-z0-9+#.-]*[a-z0-9]/g) || []) out.add(tok);
    return out;
  }
  const toks = t.match(/[\p{L}\p{N}][\p{L}\p{N}'’+#-]*/gu) || [];
  for (let n = 1; n <= maxN; n++) for (let i = 0; i + n <= toks.length; i++) out.add(toks.slice(i, i + n).join(' '));
  if (base(lang) === 'ko') for (const tok of toks) for (let n = 2; n < tok.length; n++) out.add(tok.slice(0, n)); // word stems before particles
  return out;
}

const termRe = (term) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(term.trim()).replace(/\\?\s+/g, '\\s+')}(?:e?s)?(?![\\p{L}\\p{N}])`, 'iu');

// For each source term, the target wording that goes with it most reliably,
// and a second wording when a real share of the segments use something else.
export function renderings(byLang, terms) {
  const out = {};
  const overlaps = (x, y, lang) => x.includes(y) || y.includes(x) ||
    (SPACELESS.has(base(lang)) && [...Array(Math.max(0, x.length - 1)).keys()].some((i) => y.includes(x.slice(i, i + 2))));
  for (const term of terms) {
    const re = termRe(term);
    out[term] = {};
    for (const [lang, pairs] of Object.entries(byLang)) {
      const hits = pairs.filter((p) => re.test(strip(p.src)));
      if (!hits.length) continue;
      const tally = (list) => { const m = new Map(); for (const p of list) for (const g of p.grams) m.set(g, (m.get(g) || 0) + 1); return m; };
      const withGrams = hits.map((p) => ({ p, grams: grams(p.tgt, lang) }));
      const inHits = tally(withGrams);
      const everywhere = new Map();
      for (const p of pairs) for (const g of grams(p.tgt, lang)) if (inHits.has(g)) everywhere.set(g, (everywhere.get(g) || 0) + 1);
      const score = (g, a) => ({ text: g, uses: a, recall: a / hits.length, precision: a / everywhere.get(g) });
      const rank = (list) => list.sort((x, y) => y.recall * y.precision - x.recall * x.precision || y.text.length - x.text.length);
      // Words found in a large share of all segments (articles, pronouns) are not a term's translation.
      const everyday = (c) => everywhere.get(c.text) / pairs.length > 0.15 && c.precision < 0.5;
      const all = [...inHits].map(([g, a]) => score(g, a)).filter((c) => c.uses >= Math.min(2, hits.length) && !everyday(c));
      // A wording used in at least half the segments beats a rarer one that happens to appear nowhere else.
      const common = all.filter((c) => c.recall >= 0.5);
      let best = hits.length >= 2 ? rank(common.length ? common : all)[0] : null;
      if (best && SPACELESS.has(base(lang))) {
        // Grow the wording while every segment that has it also has the longer one ("ワークスペー" → "ワークスペース").
        const texts = hits.map((p) => p.tgt.toLowerCase()).filter((t) => t.includes(best.text));
        for (let grown = true; grown && best.text.length < 24;) {
          grown = false;
          for (const side of [1, -1]) {
            const next = new Set(texts.map((t) => { const i = t.indexOf(best.text); return side > 0 ? t[i + best.text.length] : t[i - 1]; }));
            const ch = next.size === 1 ? [...next][0] : null;
            if (ch && /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}ー]/u.test(ch) && !/[はがをにでのともへやか]/u.test(ch)) { best = { ...best, text: side > 0 ? best.text + ch : ch + best.text }; grown = true; }
          }
        }
      } else if (best) {
        // Prefer the fuller phrase when at least half the segments use it ("espacio de trabajo" over "de trabajo").
        const edge = (g) => { const t = g.split(' '); return [t[0], t.at(-1)].some((x) => (everywhere.get(x) || 0) / pairs.length > 0.15); };
        const fuller = all.filter((c) => c.recall >= 0.5 && c.text.length > best.text.length && c.text.includes(best.text) && c.precision >= best.precision * 0.9 && !edge(c.text))
          .sort((x, y) => y.text.length - x.text.length)[0];
        if (fuller) best = fuller;
      }
      const top = best ? [best] : [];
      if (best) {
        const rest = withGrams.filter((h) => !h.grams.has(best.text));
        const inRest = tally(rest);
        const alt = rank([...inRest].map(([g, a]) => score(g, a))
          .filter((c) => c.uses >= 2 && c.recall >= 0.15 && c.precision >= 0.3 && !everyday(c) && !overlaps(c.text, best.text, lang)))[0];
        if (alt) top.push(alt);
      }
      const ex = best && hits.find((p) => p.tgt.toLowerCase().includes(best.text));
      out[term][lang] = { uses: hits.length, top: top.map((c) => ({ text: c.text, uses: c.uses })), example: ex ? { source: clip(ex.src), target: clip(ex.tgt) } : null };
    }
  }
  return out;
}

// Phrases the source repeats, as a starting list when there is no glossary.
export function termCandidates(pairs, { min = 5, limit = 30 } = {}) {
  const counts = new Map(), contexts = new Map();
  for (const { src } of pairs) {
    const toks = (strip(src).toLowerCase().match(/[a-z][a-z'’-]*[a-z]|[a-z]/g) || []);
    const seen = new Set();
    for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= toks.length; i++) {
      const g = toks.slice(i, i + n);
      if (STOP.has(g[0]) || STOP.has(g.at(-1)) || g.some((t) => t.length < 3)) continue;
      const key = g.join(' ');
      seen.add(key);
      let c = contexts.get(key); if (!c) contexts.set(key, (c = new Set()));
      c.add(`${toks[i - 1] || '^'} ${toks[i + n] || '$'}`);
    }
    for (const g of seen) counts.set(g, (counts.get(g) || 0) + 1);
  }
  // A phrase that always has the same neighbors is one sentence repeated, not a term.
  const rows = [...counts].filter(([g, n]) => n >= min && contexts.get(g).size >= Math.max(3, Math.ceil(n * 0.3))).map(([term, n]) => ({ term, uses: n }));
  const has = new Set(rows.map((r) => r.term));
  const keep = rows.filter((r) =>
    !(r.term.endsWith('s') && has.has(r.term.slice(0, -1))) && // "pages" is counted with "page"
    !rows.some((o) => o !== r && o.term.includes(r.term) && o.term.split(' ').length > r.term.split(' ').length && o.uses >= r.uses * 0.7));
  return keep.sort((a, b) => b.uses * b.term.split(' ').length - a.uses * a.term.split(' ').length).slice(0, limit);
}

const RETIRED = /forbidden|deprecated|superseded|notRecommended|not recommended|do not use/i;

// "Passwort" also covers "Passwörter", and "Websitedaten" covers "Website-Daten": fold accents
// and hyphens, then compare each word of the term by its stem. A guess, so it is counted apart.
const fold = (t) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss');
const stemOf = (word) => word.slice(0, Math.max(4, word.length - 3));
export function usesInflected(target, term, lang) {
  if (SPACELESS.has(base(lang))) return false;
  const t = fold(target);
  const joined = fold(term).replace(/[\s-]+/g, '');
  if (joined.length >= 6 && t.replace(/[\s-]+/g, '').includes(joined)) return true;
  const have = t.match(/[\p{L}\p{N}]+/gu) || [];
  const parts = fold(term).match(/[\p{L}\p{N}]+/gu) || [];
  return parts.length > 0 && parts.every((w) => (w.length < 4 ? have.includes(w) : have.some((h) => h.startsWith(stemOf(w)))));
}

export function glossaryUse(byLang, entries, source) {
  const src = base(source);
  // A term can have one entry as a noun and another as a verb. Using either wording follows the glossary.
  const grouped = new Map();
  for (const e of entries) {
    const srcKey = Object.keys(e.terms).find((l) => base(l) === src) || (e.terms.source ? 'source' : null);
    if (!srcKey) continue;
    const term = e.terms[srcKey][0];
    let g = grouped.get(term.toLowerCase());
    if (!g) grouped.set(term.toLowerCase(), (g = { term, notes: [], pos: [], flag: '', wanted: {}, retired: {} }));
    if (e.note && !g.notes.includes(e.note)) g.notes.push(e.note);
    if (e.pos && !g.pos.includes(e.pos)) g.pos.push(e.pos);
    if (e.flag) g.flag = e.flag;
    for (const [lang, list] of Object.entries(e.terms)) {
      if (lang === srcKey) continue;
      for (const t of list) {
        const bucket = RETIRED.test(e.status?.[lang]?.[t] || '') ? g.retired : g.wanted;
        if (!(bucket[lang] ||= []).includes(t)) bucket[lang].push(t);
      }
    }
  }
  const out = [];
  for (const g of grouped.values()) {
    const re = termRe(g.term);
    const row = { term: g.term, note: g.notes.join(' / '), pos: g.pos.join(', '), flag: g.flag, perLang: {} };
    const glossLangs = [...new Set([...Object.keys(g.wanted), ...Object.keys(g.retired)])];
    for (const [lang, pairs] of Object.entries(byLang)) {
      const gKey = glossLangs.find((l) => normTag(l) === lang) || glossLangs.find((l) => base(l) === base(lang));
      if (!gKey) continue;
      const wanted = g.wanted[gKey] || [], retired = g.retired[gKey] || [];
      const has = (p, list) => list.some((t) => p.tgt.toLowerCase().includes(t.toLowerCase()));
      const hits = pairs.filter((p) => re.test(strip(p.src)));
      const followed = hits.filter((p) => has(p, wanted));
      const inflected = hits.filter((p) => !followed.includes(p) && wanted.some((t) => usesInflected(p.tgt, t, lang)));
      const miss = hits.find((p) => !followed.includes(p) && !inflected.includes(p));
      row.perLang[lang] = { wanted, retired, uses: hits.length, followed: followed.length, inflected: inflected.length, usesRetired: hits.filter((p) => has(p, retired)).length, miss: miss ? { source: clip(miss.src), target: clip(miss.tgt) } : null };
    }
    for (const l of glossLangs) if (!Object.keys(row.perLang).some((k) => base(k) === base(l))) row.perLang[normTag(l)] = { wanted: g.wanted[l] || [], retired: g.retired[l] || [], uses: 0, followed: 0, inflected: 0, usesRetired: 0, miss: null };
    out.push(row);
  }
  return out;
}

// ---------------------------------------------------------------- the website route

const LANG_SEGMENT = /^[a-z]{2}(?:-[a-zA-Z]{2,4})?$/;
const ISO2 = new Set('ar bg ca cs da de el en es et fa fi fr he hi hr hu id it ja ko lt lv ms nb nl no pl pt ro ru sk sl sr sv th tr uk ur vi zh'.split(' '));
function detectByScript(text) {
  const n = (re) => (text.match(re) || []).length;
  const kana = n(/[぀-ヿ]/g), hangul = n(/[가-힯]/g), han = n(/[一-鿿]/g), arabic = n(/[؀-ۿ]/g), cyr = n(/[Ѐ-ӿ]/g), latin = n(/[a-zA-Z]/g);
  const top = Math.max(kana * 3, hangul, han, arabic, cyr, latin);
  if (!top || top === latin) return '';
  return kana * 3 === top ? 'ja' : hangul === top ? 'ko' : han === top ? 'zh' : arabic === top ? 'ar' : 'ru';
}
export function mdBlocks(md) {
  return md
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .split(/\r?\n/)
    .map((l) => l.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^\s*(?:#{1,6}|[-*+]|\d+\.|>)\s+/, '').replace(/[*_`]{1,3}/g, '').replace(/\s+/g, ' ').trim())
    .filter((l) => /\p{L}/u.test(l));
}
export function readSite(dir, source = 'en') {
  const pages = [];
  (function walk(d) {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(md|markdown|mdx)$/i.test(f)) {
        const text = readText(p);
        const url = (text.match(/<!--\s*source:\s*(\S+)\s*-->/) || [])[1] || '';
        let seg = '';
        try { seg = new URL(url).pathname.split('/').filter(Boolean)[0] || ''; } catch { seg = relative(dir, p).split(/[\\/]/).find((s) => LANG_SEGMENT.test(s)) || ''; }
        const blocks = mdBlocks(text);
        const byUrl = LANG_SEGMENT.test(seg) && ISO2.has(seg.slice(0, 2).toLowerCase()) ? normTag(seg) : '';
        const lang = byUrl || detectByScript(blocks.join(' ')) || normTag(source);
        pages.push({ file: relative(dir, p), url, lang, blocks });
      }
    }
  })(dir);
  return pages;
}

// Everyday words, enough to tell a block left in the source language from a translated one.
const EVERYDAY = {
  en: 'the and of to your with for is are in that this you our from how what it we can on by more see get',
  es: 'el la los las de que y en para con tu un una por es del',
  de: 'der die das und mit für ist sie ein eine von zu den nicht auf',
  fr: 'le la les des et pour vous est un une du en que dans votre',
  pt: 'o a os as de que e para com um uma você em do da não',
  it: 'il la le di che e per con un una del della è non in',
  nl: 'de het een en van voor met is je op dat niet te',
  sv: 'och att det en ett för med är på av som du inte till',
};
for (const k of Object.keys(EVERYDAY)) EVERYDAY[k] = new Set(EVERYDAY[k].split(' '));
export function inSourceLanguage(block, source, lang) {
  // On a page in another script, a block with none of that script is still in the source language.
  if (isNonLatin(lang) && !isNonLatin(source)) return !SCRIPTS[base(lang)].test(block) && (block.match(/\p{sc=Latin}{2,}/gu) || []).length >= 2;
  const a = EVERYDAY[base(source)], b = EVERYDAY[base(lang)];
  if (!a || !b || base(source) === base(lang)) return false;
  const toks = block.toLowerCase().match(/[\p{L}]+/gu) || [];
  if (toks.length < 2) return false;
  const src = toks.filter((t) => a.has(t) && !b.has(t)).length, tgt = toks.filter((t) => b.has(t) && !a.has(t)).length;
  // A heading or a button has room for one everyday word; a sentence has room for several.
  return toks.length < 5 ? src >= 1 && tgt === 0 : src >= 2 && src > 2 * tgt;
}

export function siteNames(byLang, { min = 3 } = {}) {
  const langs = Object.keys(byLang);
  if (langs.length < 2) return [];
  const strongLangs = langs.filter(isNonLatin);
  const counts = new Map(), opens = {};
  for (const lang of langs) for (const block of byLang[lang]) {
    for (const name of opensSentence(block)) (opens[name] ||= new Set()).add(lang);
    for (const name of nameCandidates(block, true)) {
      let c = counts.get(name); if (!c) counts.set(name, (c = {}));
      c[lang] = (c[lang] || 0) + 1;
    }
  }
  const rows = [];
  for (const [name, c] of counts) {
    // Each language has its own pages, so one thin sample must not hide a name: it has to appear in
    // every language, and at least a few times in two thirds of them.
    if (langs.some((l) => !c[l])) continue;
    if (langs.filter((l) => c[l] >= min).length < Math.ceil((langs.length * 2) / 3)) continue;
    const strong = strongLangs.some((l) => c[l] >= 1);
    // A lowercase word is a name only on strong evidence: a few uses in every language, and sentences
    // that start with it, in every language or in half of them when another script kept it too.
    if (/^[a-z0-9]+$/.test(name) && (langs.some((l) => c[l] < min) || (opens[name]?.size || 0) < (strong ? Math.ceil(langs.length / 2) : langs.length))) continue;
    rows.push({ name, uses: Math.min(...langs.map((l) => c[l])), strong, per: c });
  }
  const longer = rows.filter((r) => /\s/.test(r.name));
  return rows.filter((r) => !longer.some((l) => l !== r && hasLatinToken(l.name, r.name) && l.uses >= r.uses * 0.8)).sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------- putting it together

function collect(paths) {
  const files = [];
  const add = (p) => {
    if (statSync(p).isDirectory()) { for (const f of readdirSync(p)) if (!f.startsWith('.') && f !== 'node_modules') add(join(p, f)); }
    else if (/\.(tmx|po|xlf|xliff|tbx|csv)$/i.test(p)) files.push(p);
  };
  paths.forEach(add);
  return files.sort();
}

export function analyze({ inputs = [], site = '', terms = [], source = '', min = 3 } = {}) {
  const byLang = {};       // target language → [{ src, tgt }]
  const glossary = [];
  const read = [];
  let srcLang = normTag(source);
  const push = (lang, src, tgt) => { if (lang && src && tgt) (byLang[lang] ||= []).push({ src: dropTagMarks(src), tgt: dropTagMarks(tgt) }); };

  for (const file of collect(inputs)) {
    const ext = extname(file).toLowerCase();
    const text = readText(file);
    if (ext === '.tmx') {
      const { srclang, units } = parseTmx(text);
      if (!srcLang && srclang && !/^\*?all\*?$/i.test(srclang)) srcLang = srclang;
      const s = srcLang || 'en';
      let n = 0;
      for (const v of units) {
        const sKey = Object.keys(v).find((l) => l === s) || Object.keys(v).find((l) => base(l) === base(s));
        if (!sKey) continue;
        for (const [lang, tgt] of Object.entries(v)) if (lang !== sKey) { push(lang, v[sKey], tgt); n++; }
      }
      read.push({ file: basename(file), kind: 'translation memory (TMX)', pairs: n });
    } else if (ext === '.po') {
      const folder = file.split(/[\\/]/).reverse().find((seg) => /^[a-z]{2,3}([_-][A-Za-z]{2,4})?$/.test(seg) && seg !== 'po') || '';
      const { lang, pairs } = parsePo(text, folder);
      for (const p of pairs) push(lang, p.src, p.tgt);
      read.push({ file: basename(file), kind: `gettext catalog (${lang || 'no language'})`, pairs: pairs.length });
    } else if (ext === '.xlf' || ext === '.xliff') {
      const pairs = parseXliff(text);
      for (const p of pairs) { push(p.lang, p.src, p.tgt); if (!srcLang && p.srcLang) srcLang = p.srcLang; }
      read.push({ file: basename(file), kind: 'XLIFF', pairs: pairs.length });
    } else if (ext === '.tbx') {
      const entries = parseTbx(text);
      glossary.push(...entries);
      read.push({ file: basename(file), kind: 'glossary (TBX)', entries: entries.length });
    } else if (ext === '.csv') {
      const entries = glossaryFromCsv(text, srcLang);
      if (entries.length) { glossary.push(...entries); read.push({ file: basename(file), kind: 'glossary (CSV)', entries: entries.length }); }
      else read.push({ file: basename(file), kind: 'CSV without language columns, skipped' });
    }
  }
  srcLang ||= 'en';
  // The same pair twice says nothing new.
  for (const lang of Object.keys(byLang)) {
    const seen = new Set();
    byLang[lang] = byLang[lang].filter((p) => { const k = p.src + '\u0000' + p.tgt; if (seen.has(k)) return false; seen.add(k); return true; });
  }

  const result = { version: 1, source: srcLang, read, languages: {}, rtl: [], names: null, glossary: null, terms: null, termCandidates: null, site: null };
  const addressed = SECOND_PERSON[base(srcLang)];
  for (const [lang, pairs] of Object.entries(byLang).sort()) {
    const translated = pairs.filter((p) => p.src !== p.tgt);
    result.languages[lang] = {
      segments: pairs.length,
      sourceWords: pairs.reduce((n, p) => n + words(p.src).length, 0),
      sameAsSource: pairs.length - translated.length,
      formality: measureFormality(lang, translated.map((p) => ({ text: p.tgt, src: p.src, addressed: addressed ? addressed.test(p.src) : true }))),
      commands: measureCommands(lang, translated.map((p) => ({ text: p.tgt, src: base(srcLang) === 'en' ? p.src : null }))),
      region: measureRegion(lang, translated.map((p) => p.tgt)),
      conventions: measureConventions(lang, translated),
      length: measureLength(translated),
    };
    if (RTL.has(base(lang))) result.rtl.push(lang);
  }
  if (Object.keys(byLang).length) {
    result.names = keptNames(byLang, { min });
    const anyLang = Object.entries(byLang).sort((a, b) => b[1].length - a[1].length)[0][1];
    if (glossary.length) {
      const rows = glossaryUse(byLang, glossary, srcLang);
      let uses = 0, followed = 0, inflected = 0;
      for (const r of rows) for (const p of Object.values(r.perLang)) { uses += p.uses; followed += p.followed; inflected += p.inflected; }
      result.glossary = { entries: glossary.length, terms: rows.length, uses, followed, inflected, rows };
    }
    if (terms.length) result.terms = renderings(byLang, terms);
    if (!glossary.length && !terms.length && base(srcLang) === 'en') {
      const cands = termCandidates(anyLang, { min: Math.max(min, 5) });
      result.termCandidates = { list: cands, renderings: renderings(byLang, cands.map((c) => c.term)) };
    }
  } else if (glossary.length) {
    const rows = glossaryUse({}, glossary, srcLang);
    result.glossary = { entries: glossary.length, terms: rows.length, uses: 0, followed: 0, inflected: 0, rows };
  }
  if (glossary.length) {
    result.glossaryLanguages = [...new Set(glossary.flatMap((e) => Object.keys(e.terms)))].sort();
    result.glossaryFlagged = glossary.filter((e) => e.flag || Object.values(e.status || {}).some((s) => Object.values(s).some((v) => RETIRED.test(v))))
      .map((e) => ({ terms: e.terms, flag: e.flag || '', status: e.status })).slice(0, 200);
  }

  if (site) {
    const pages = readSite(site, srcLang);
    const blocksBy = {}, untranslated = {};
    for (const p of pages) for (const b of p.blocks) {
      // A block of a translated page that is still in the source language says nothing about the translation.
      if (inSourceLanguage(b, srcLang, p.lang)) untranslated[p.lang] = (untranslated[p.lang] || 0) + 1;
      else (blocksBy[p.lang] ||= []).push(b);
    }
    const s = { pages: pages.length, languages: {}, names: siteNames(blocksBy, { min }) };
    for (const [lang, blocks] of Object.entries(blocksBy).sort()) {
      s.languages[lang] = {
        pages: pages.filter((p) => p.lang === lang).length,
        blocks: blocks.length,
        inSourceLanguage: untranslated[lang] || 0,
        words: blocks.reduce((n, b) => n + words(b).length, 0),
        formality: measureFormality(lang, blocks.map((b) => ({ text: b, addressed: false }))),
        commands: measureCommands(lang, blocks.map((b) => ({ text: b }))),
        region: measureRegion(lang, blocks),
        conventions: measureConventions(lang, blocks.map((b) => ({ src: '', tgt: b }))),
      };
      if (RTL.has(base(lang)) && !result.rtl.includes(lang)) result.rtl.push(lang);
    }
    result.site = s;
  }
  return result;
}

// ---------------------------------------------------------------- what changed since last time

export function compare(prev, now) {
  const changes = [];
  const langs = (r) => new Set([...Object.keys(r.languages || {}), ...Object.keys(r.site?.languages || {})]);
  for (const l of langs(now)) if (!langs(prev).has(l)) changes.push(`Language added: ${l}`);
  for (const l of langs(prev)) if (!langs(now).has(l)) changes.push(`Language no longer in the exports: ${l}`);
  for (const where of ['languages', 'site.languages']) {
    const get = (r) => (where === 'languages' ? r.languages : r.site?.languages) || {};
    for (const [l, cur] of Object.entries(get(now))) {
      const old = get(prev)[l];
      if (!old?.formality || !cur.formality) continue;
      if (old.formality.leading !== cur.formality.leading) changes.push(`${l}: the leading form of address changed from ${old.formality.leading} to ${cur.formality.leading}`);
      else if (Math.abs(old.formality.share - cur.formality.share) >= 10) changes.push(`${l}: ${cur.formality.leading} went from ${old.formality.share}% to ${cur.formality.share}% of marked segments`);
    }
  }
  const names = (r) => new Set((r.names?.always || []).map((n) => n.name));
  for (const n of names(now)) if (!names(prev).has(n)) changes.push(`Now kept as written in every language: ${n}`);
  for (const n of names(prev)) if (!names(now).has(n)) changes.push(`No longer kept as written in every language: ${n}`);
  const gl = (r) => new Map((r.glossary?.rows || []).map((row) => [row.term, row]));
  const a = gl(prev), b = gl(now);
  for (const [term, row] of b) {
    if (!a.has(term)) { changes.push(`Glossary term added: ${term}`); continue; }
    for (const [l, p] of Object.entries(row.perLang)) {
      const o = a.get(term).perLang[l];
      if (o && o.wanted.join('|') !== p.wanted.join('|')) changes.push(`Glossary: "${term}" in ${l} changed from "${o.wanted.join(' / ')}" to "${p.wanted.join(' / ')}"`);
    }
  }
  for (const term of a.keys()) if (!b.has(term)) changes.push(`Glossary term removed: ${term}`);
  // Only the terms someone asked for: the automatic list is a hint and moves with every new segment.
  const top = (r) => { const m = new Map(); for (const [t, per] of Object.entries(r.terms || {})) for (const [l, v] of Object.entries(per)) if (v.top[0]) m.set(`${t}\u0000${l}`, v.top[0].text); return m; };
  const tp = top(prev), tn = top(now);
  for (const [k, v] of tn) {
    const was = tp.get(k);
    if (!was || was === v || was.includes(v) || v.includes(was)) continue; // a longer or shorter cut of the same wording is not a change
    const [t, l] = k.split('\u0000');
    changes.push(`"${t}" in ${l}: most common wording changed from "${was}" to "${v}"`);
  }
  return changes;
}

// ---------------------------------------------------------------- the report a person reads

const fmt = (n) => Number(n).toLocaleString('en-US');
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const tally = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${fmt(v)}`).join(' · ');

function formalityLines(langs, addressedNote) {
  const lines = ['| Language | Leading form | Share | Counts | Segments with a marker | Both forms in one segment |', '|---|---|---|---|---|---|'];
  const ex = [];
  for (const [lang, d] of Object.entries(langs)) {
    const f = d.formality;
    if (!f) { lines.push(`| ${lang} | not measured | | | | |`); continue; }
    if (!f.leading) { lines.push(`| ${lang} | no marker found | | | 0 of ${fmt(f.looked)} | |`); continue; }
    lines.push(`| ${lang} | ${f.leading} | ${f.share}% | ${cell(tally(f.counts))} | ${fmt(f.marked)} of ${fmt(f.looked)} | ${f.mixed} |`);
    for (const [form, list] of Object.entries(f.examples)) for (const e of list.slice(0, form === f.leading ? 2 : 3)) ex.push(`- ${lang}, ${form}: ${e.source ? `"${e.source}" → ` : ''}"${e.target}"`);
  }
  const cmd = [];
  for (const [lang, d] of Object.entries(langs)) {
    if (!d.commands) continue;
    cmd.push(`- ${lang}: ${tally(d.commands.counts)}`);
    for (const [form, list] of Object.entries(d.commands.examples)) for (const e of list.slice(0, 2)) cmd.push(`  - ${form}: ${e.source ? `"${e.source}" → ` : ''}"${e.target}"`);
  }
  const commands = cmd.length ? ['', 'Commands at the start of a sentence (Spanish only, a first measure). A usted command such as "Guarde" is unambiguous. A tú command such as "Guarda" is spelled like the third person, so in a memory it counts only where the source is a command too, and on a website it can also be a description:', '', ...cmd] : [];
  return [...lines, '', addressedNote, '', 'Examples:', '', ...ex, ...commands];
}

export function toMarkdown(r, changes = null) {
  const L = [];
  const langs = Object.keys(r.languages);
  L.push('# Localization evidence', '', 'Measured from the files listed below. These are counts, not decisions: a person who speaks each language confirms them before they go into LOCALIZATION.md.', '');
  if (changes) {
    L.push('## Changed since the previous run', '');
    if (changes.length) changes.forEach((c) => L.push(`- ${c}`)); else L.push('Nothing changed in what this script measures.');
    L.push('');
  }
  L.push('## What was read', '');
  for (const f of r.read) L.push(`- ${f.file}: ${f.kind}${f.pairs != null ? `, ${fmt(f.pairs)} segment pairs` : ''}${f.entries != null ? `, ${fmt(f.entries)} entries` : ''}`);
  if (r.site) L.push(`- Website export: ${fmt(r.site.pages)} pages as Markdown`);
  L.push('');

  if (langs.length) {
    L.push('## Languages in the translation memory', '', `Source language: ${r.source}`, '', '| Language | Segments | Source words | Same as source | Short strings run | Long strings run |', '|---|---|---|---|---|---|');
    for (const [lang, d] of Object.entries(r.languages)) L.push(`| ${lang} | ${fmt(d.segments)} | ${fmt(d.sourceWords)} | ${fmt(d.sameAsSource)} | ${d.length.shortMedianPct != null ? d.length.shortMedianPct + '% of source' : ''} | ${d.length.longMedianPct != null ? d.length.longMedianPct + '% of source' : ''} |`);
    L.push('', `Right-to-left languages: ${r.rtl.length ? r.rtl.join(', ') : 'none'}`, '', 'Short strings are source strings of 20 characters or fewer; long ones have 70 or more. The figure is the median length of the translation.', '');

    L.push('## How each language addresses the reader', '');
    L.push(...formalityLines(r.languages, 'A segment counts when it holds a word only one form uses. Words that could also be third person (Spanish "su", Italian "suo") count only where the source sentence says "you" or "your". Languages with no entry in the script, Arabic among them, are not measured: read the samples.'), '');

    const regions = Object.entries(r.languages).filter(([, d]) => d.region);
    if (regions.length) { L.push('## Regional variant', ''); for (const [lang, d] of regions) L.push(`- ${lang}: ${tally(d.region)} (segments holding a word or character typical of that variant)`); L.push(''); }

    if (r.names) {
      L.push('## Names kept as written', '', 'Capitalized names, acronyms and mixed-case words from the source that the translation left unchanged at least 9 times in 10, in every language that uses them. "Strong" means a language in another script kept it too, which rules out a word that is simply spelled the same. One source segment is thin evidence: check those first.', '');
      if (r.names.always.length) {
        L.push('| Name | Source segments | Kept in | Strong |', '|---|---|---|---|');
        for (const n of r.names.always.slice(0, 80)) L.push(`| ${cell(n.name)} | ${n.uses} | ${n.keptIn} of ${n.languages} languages | ${n.strong ? 'yes' : 'check'} |`);
        if (r.names.always.length > 80) L.push('', `${r.names.always.length - 80} more in evidence.json.`);
      } else L.push('None found.');
      L.push('');
      if (r.names.sometimes.length) {
        L.push('### Kept in some languages, translated in others', '', 'Usually a product or feature name that each language handled its own way. Decide per language.', '', '| Name | Source segments | Kept (segments kept of segments used) |', '|---|---|---|');
        for (const n of r.names.sometimes.slice(0, 40)) L.push(`| ${cell(n.name)} | ${n.uses} | ${cell(Object.entries(n.per).map(([l, [k, u]]) => `${l} ${k}/${u}`).join(' · '))} |`);
        L.push('');
      }
    }

    if (r.glossary) {
      const g = r.glossary;
      L.push('## Glossary against the translation memory', '', `${fmt(g.entries)} glossary entries for ${fmt(g.terms)} source terms. Where a source term appears in the memory, the translation uses the glossary's wording as written in ${fmt(g.followed)} of ${fmt(g.uses)} segments (${pct(g.followed, g.uses)}%), and in an inflected or compound form in ${fmt(g.inflected)} more (${pct(g.followed + g.inflected, g.uses)}% together). The inflected count compares word stems, so it is a close guess.`, '');
      const off = [];
      for (const row of g.rows) for (const [lang, p] of Object.entries(row.perLang)) if (p.uses >= 2 && (p.followed + p.inflected) / p.uses < 0.8) off.push({ row, lang, p });
      if (off.length) {
        L.push('Terms the memory translates another way at least 1 time in 5:', '', '| Term | Language | Glossary says | As written | Inflected | Of | One that differs |', '|---|---|---|---|---|---|---|');
        for (const { row, lang, p } of off.sort((a, b) => b.p.uses - a.p.uses).slice(0, 60)) L.push(`| ${cell(row.term)}${row.pos ? ` (${cell(row.pos)})` : ''} | ${lang} | ${cell(p.wanted.join(' / '))} | ${p.followed} | ${p.inflected} | ${p.uses} | ${p.miss ? cell(`"${p.miss.source}" → "${p.miss.target}"`) : ''} |`);
        L.push('');
      }
      const old = [];
      for (const row of g.rows) for (const [lang, p] of Object.entries(row.perLang)) if (p.usesRetired) old.push(`"${row.term}" in ${lang}: ${p.usesRetired} of ${p.uses} segments use "${p.retired.join(' / ')}"`);
      if (old.length) { L.push('Wordings the glossary marks as forbidden or deprecated, still in the memory:', ''); old.forEach((o) => L.push(`- ${o}`)); L.push(''); }
      const unused = g.rows.filter((row) => Object.values(row.perLang).every((p) => !p.uses)).length;
      if (unused) L.push(`${fmt(unused)} glossary terms never appear in the memory's source text.`, '');
      if (r.glossaryFlagged?.length) L.push(`${r.glossaryFlagged.length} entries carry a status such as forbidden or deprecated. They are listed in evidence.json under glossaryFlagged.`, '');
    }

    const termTable = (title, intro, data, order) => {
      L.push(title, '', intro, '');
      const cols = langs;
      L.push(`| Term | ${cols.join(' | ')} |`, `|---|${cols.map(() => '---').join('|')}|`);
      for (const term of order) {
        const per = data[term] || {};
        L.push(`| ${cell(term)} | ${cols.map((l) => { const v = per[l]; if (!v || !v.top.length) return ''; return cell(v.top.map((t) => `${t.text} (${t.uses}/${v.uses})`).join('; ')); }).join(' | ')} |`);
      }
      L.push('');
    };
    if (r.terms) termTable('## How the requested terms are translated', 'For each term, the wording that goes with it most reliably, with the number of segments that use it out of the segments where the source term appears. A second wording means the memory is not consistent.', r.terms, Object.keys(r.terms));
    if (r.termCandidates) termTable('## Repeated source phrases and how they are translated', 'No glossary was given, so these are the phrases the source repeats most. Pick the ones that are real terms. Counts are segments using the wording out of segments where the source phrase appears.', r.termCandidates.renderings, r.termCandidates.list.map((c) => c.term));

    const conv = Object.entries(r.languages).filter(([, d]) => Object.keys(d.conventions).length);
    if (conv.length) {
      L.push('## Punctuation and numbers', '');
      const label = { quotes: 'Quotation marks', thousands: 'Thousands', decimals: 'Decimals', beforeColon: 'Before : ; ! ?', percent: 'Percent', ellipsis: 'Ellipsis', endPunctuation: 'Sentence end' };
      for (const [lang, d] of conv) L.push(`- ${lang}: ${Object.entries(d.conventions).map(([k, v]) => `${label[k]}: ${tally(v)}`).join('. ')}`);
      L.push('');
    }
  }

  if (r.site) {
    L.push('## The website', '', `| Language | Pages | Text blocks | Words | Blocks still in ${r.source} |`, '|---|---|---|---|---|');
    for (const [lang, d] of Object.entries(r.site.languages)) L.push(`| ${lang} | ${fmt(d.pages)} | ${fmt(d.blocks)} | ${SPACELESS.has(base(lang)) ? '' : fmt(d.words)} | ${d.inSourceLanguage ? `${fmt(d.inSourceLanguage)} (${pct(d.inSourceLanguage, d.inSourceLanguage + d.blocks)}%)` : ''} |`);
    L.push('', `The language comes from the first folder of each page address (/es/, /de/), then from the script the page is written in. A block of a translated page that reads as ${r.source} is counted in the last column and left out of everything below.`, '');
    L.push('### How each language addresses the reader, on the site', '');
    L.push(...formalityLines(r.site.languages, 'Pages have no source sentence beside them, so only the unambiguous words count here.'), '');
    const regions = Object.entries(r.site.languages).filter(([, d]) => d.region);
    if (regions.length) { L.push('### Regional variant, on the site', ''); for (const [lang, d] of regions) L.push(`- ${lang}: ${tally(d.region)}`); L.push(''); }
    L.push('### Names found in every language of the site', '');
    if (r.site.names.length) {
      L.push('Capitalized names, acronyms and mixed-case words that appear in every language. "Strong" means a language in another script uses it too. A word marked "check" may be a loanword, not a name.', '', '| Name | Fewest uses in a language | Strong |', '|---|---|---|');
      for (const n of r.site.names.slice(0, 60)) L.push(`| ${cell(n.name)} | ${n.uses} | ${n.strong ? 'yes' : 'check'} |`);
    } else L.push(Object.keys(r.site.languages).length < 2 ? 'The export holds one language, so there is nothing to compare.' : 'None found.');
    L.push('');
    const conv = Object.entries(r.site.languages).filter(([, d]) => Object.keys(d.conventions).length);
    if (conv.length) {
      L.push('### Punctuation, on the site', '');
      const label = { quotes: 'Quotation marks', beforeColon: 'Before : ; ! ?', percent: 'Percent', ellipsis: 'Ellipsis', endPunctuation: 'Sentence end' };
      for (const [lang, d] of conv) L.push(`- ${lang}: ${Object.entries(d.conventions).filter(([k]) => label[k]).map(([k, v]) => `${label[k]}: ${tally(v)}`).join('. ')}`);
      L.push('');
    }
  }
  L.push('## What this cannot tell you', '', '- Whether a choice is right. It shows what the past translations did, mistakes included.', '- Tone beyond the form of address: warmth, humor, how technical the writing is. Read the style guide and the samples.', '- Anything the exports do not hold: where the text lives in the code, routing, who approves each language.', '');
  return L.join('\n');
}

// ---------------------------------------------------------------- command line

function main(argv) {
  const opt = { inputs: [], site: '', terms: [], source: '', out: 'localization-evidence', previous: '', json: false, min: 3 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--site') opt.site = argv[++i];
    else if (a === '--terms') opt.terms = argv[++i].split(',').map((t) => t.trim()).filter(Boolean);
    else if (a === '--source') opt.source = argv[++i];
    else if (a === '--out') opt.out = argv[++i];
    else if (a === '--previous') opt.previous = argv[++i];
    else if (a === '--min') opt.min = Number(argv[++i]) || 3;
    else if (a === '--json') opt.json = true;
    else if (a === '--help' || a === '-h') { console.log('Usage: extract-evidence.mjs <exports…> [--site <dir>] [--terms "a, b"] [--source en] [--out <dir>] [--previous <evidence.json>] [--min 3] [--json]'); return; }
    else opt.inputs.push(a);
  }
  if (!opt.inputs.length && !opt.site) { console.error('Give at least one export (TMX, PO, XLIFF, TBX, CSV) or --site <dir>. See --help.'); process.exitCode = 2; return; }
  for (const p of [...opt.inputs, ...(opt.site ? [opt.site] : [])]) if (!existsSync(p)) { console.error(`Not found: ${p}`); process.exitCode = 2; return; }
  const result = analyze(opt);
  const changes = opt.previous ? compare(JSON.parse(readText(opt.previous)), result) : null;
  if (changes) result.changes = changes;
  if (opt.json) { process.stdout.write(JSON.stringify(result, null, 2) + '\n'); return; }
  mkdirSync(opt.out, { recursive: true });
  writeFileSync(join(opt.out, 'evidence.json'), JSON.stringify(result, null, 2) + '\n');
  writeFileSync(join(opt.out, 'evidence.md'), toMarkdown(result, changes));
  const langs = [...new Set([...Object.keys(result.languages), ...Object.keys(result.site?.languages || {})])];
  console.log(`Read ${result.read.length} file${result.read.length === 1 ? '' : 's'}${result.site ? ` and ${result.site.pages} pages` : ''}. Languages: ${langs.join(', ') || 'none'}.`);
  if (changes) console.log(changes.length ? `${changes.length} change${changes.length === 1 ? '' : 's'} since the previous run:\n${changes.map((c) => `  - ${c}`).join('\n')}` : 'Nothing changed since the previous run.');
  console.log(`Wrote ${join(opt.out, 'evidence.md')} and ${join(opt.out, 'evidence.json')}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));
