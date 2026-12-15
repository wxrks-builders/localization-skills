<p align="center"><img src="assets/banner.png" alt="Localization skills for coding agents. Keep your app ready for every language." width="820"></p>

# Localization skills for coding agents

Skills that keep an app ready for every language while your agent builds
it, plus the file that holds your language decisions.

- **`localize-code`** keeps text out of components, writes whole sentences
  with plurals that work in every language, formats dates, numbers and prices
  for the reader, sets up language routing and `hreflang`, and keeps
  translation files in sync.
- **`localize-design`** builds layouts that grow with longer translations,
  mirror for Arabic and Hebrew, use fonts that have every character, keep
  text out of images, and accept any name, address and keyboard.
- **`LOCALIZATION.md`** is one file at your project root with your
  languages, the names that never get translated, your glossary and your
  tone per language. Both skills read it first.
- **`localize-extract`** (new, a first version) fills that file from what
  you already have: a translation memory, a glossary, or your translated
  website. It measures how each language addresses the reader, which names
  stay as written and how your terms are translated, and writes each
  decision with its evidence beside it.

They work with Claude Code, Cursor, Codex, Gemini CLI, GitHub Copilot and any
agent that reads the open [Agent Skills](https://agentskills.io) format.

## Install

**Any agent**, with the open skills CLI:

```bash
npx skills add wxrks-builders/localization-skills
```

**Claude Code**, as a plugin:

```
/plugin marketplace add wxrks-builders/localization-skills
/plugin install localization-skills@wxrks
```

**By hand:** copy the folders in `skills/` into your project's
`.claude/skills/` (or your agent's skills folder). Install `localize-code`
with `localize-design`: the design skill uses the code skill's scripts.

## Use

Keep building the way you do. The skills load when your agent writes
interface text, builds components, formats a price or a date, or sets up a
project. To prepare an app that already exists, ask:

> Make this app ready for Spanish and Arabic.

The first time, the agent creates `LOCALIZATION.md`. Fill in what it can't
know: the names that never change, and the terms that must always be
translated the same way.

## On a real app

We took a pricing page that Claude Code had built without the skills, installed
them, and asked for Spanish and Arabic. In 5 minutes and 23 seconds the agent
changed 20 files: react-i18next with ICU messages, 67 messages per language, a
language switcher, `Intl` formatting, logical CSS, and `LOCALIZATION.md`. The
checker went from 24 problems to 1, which the agent explained.

<p align="center"><img src="assets/one-app-three-languages.png" alt="The same pricing page on a phone in English, Spanish and Arabic, with the Arabic version mirrored right to left." width="560"></p>

The agent said it hadn't looked at the result in a browser. We did, and found
two things: in Arabic the price read "$US 9", and in the fake language the
language label ran off the edge of a phone screen. One more request fixed both
in 39 seconds. Look at every language before you ship.

The step-by-step guide, with a video, is
[How to Localize a Vibe-Coded App With Claude Code](https://wxrks.com/blog/how-to-localize-a-vibe-coded-app).

## If you already translate

A team that has translated for years has made its language decisions
already. They sit in the translation management system, where a coding
agent never looks. `localize-extract` brings them over.

Export the translation memory (TMX) and the glossary (TBX or CSV) into a
folder, then ask:

> Use the localize-extract skill to write LOCALIZATION.md from the exports
> in localization-exports/.

No access to the translation system? Save each language of your site as
Markdown, one file per page, and use `--site`.

```bash
# What do our past translations say?
node .claude/skills/localize-extract/scripts/extract-evidence.mjs localization-exports/

# The same from the published site
node .claude/skills/localize-extract/scripts/extract-evidence.mjs --site site-markdown/

# What changed since the last export?
node .claude/skills/localize-extract/scripts/extract-evidence.mjs localization-exports/ \
  --previous localization-evidence/evidence.json
```

The script reads TMX, gettext `.po`, XLIFF, TBX and CSV. It counts, per
language, how the reader is addressed (tú or usted, du or Sie, です/ます),
which names every language kept as written, how each term is translated
and how consistently, and which quotation marks and separators are in use.
The agent turns the counts into `LOCALIZATION.md`, leaves empty what the
exports don't say, and ends with the questions for a reviewer.

We tested it on one of our own apps, which has ten translated languages
and a reviewed `LOCALIZATION.md`. We turned its translations into
one TMX (8,297 segment pairs), hid the file, and scored the result against
it on 42 points: the ten languages, the form of address in nine of them,
18 names that are never translated, three product names. The agent's file
got 38, in about a minute. Three of the four it missed are names that
never appear in the translations. The fourth is a word the Korean
translation writes two ways, which the skill reported as a question. The
script's first run scored 21: it did not see a Latin name written next to
Japanese or Korean characters. That is fixed and tested.

We also ran it on public files it had never seen: an open source app's
XLIFF files in four languages, the project's termbase in TBX, its style
guides, and another project's glossary in CSV. All of them parsed on the
first try. The glossary check did not hold up: it counted "Passwörter" as
breaking a glossary that says "Passwort". It now counts inflected and
compound forms apart from exact ones, and treats a term with a noun entry
and a verb entry as one term.

An agency can run it for each client and keep the result current. The
package in [`examples/agency`](examples/agency) shows where the extracted
terms and voice go once a person has confirmed them.

It is a first version. Spanish drops the pronoun, so for Spanish the
script also reads the commands that open a sentence ("Guarda" or
"Guarde"). It does not read verbs in Portuguese, Italian, Polish or
Turkish yet, and it does not measure Arabic or Hebrew formality at all. On
a website it finds voice and names, not terms. Everything it writes is
marked as measured until a person who speaks the language confirms it.

## Two scripts

Both are plain Node 18+ with no dependencies.

```bash
# What will break when this app is translated?
node .claude/skills/localize-code/scripts/check-i18n.mjs .

# See every screen as if it were translated, before anyone translates it
node .claude/skills/localize-code/scripts/pseudo-locale.mjs messages/en.json
```

`check-i18n.mjs` finds text written into components, sentences glued from
pieces, English-only plurals, hand-built prices and dates, CSS that won't
mirror for right-to-left languages, a missing `<html lang>`, Enter handlers
that break Chinese and Japanese typing, ASCII-only name checks, and locale
files with missing keys, broken placeholders or missing plural forms. It is
a heuristic; read each finding. On the website code of a large open-source
Next.js project, 24 of 25 randomly sampled findings were real interface
strings.

<p align="center"><img src="assets/checker-before-after.png" alt="check-i18n output on the demo app. Before, 24 to fix, starting with text written into components. After, 1 to fix." width="560"></p>

`pseudo-locale.mjs` writes a fake language from your source file: accented,
up to twice as long, in brackets, with every placeholder intact.
`"Start free trial"` becomes `"[Šţååååŕţ ƒŕééééééé ţŕîîîåååļ]"`. Add `en-XA`
to your app's languages and switch to it. Plain English left on screen is
hardcoded. A missing bracket is a cut-off string. Add `--bidi` to fake a
right-to-left language.

<p align="center"><img src="assets/fake-language.png" alt="The demo app on a phone in English and in the fake language, where every word is accented, longer and in brackets." width="560"></p>

In CI:

```yaml
- run: node .claude/skills/localize-code/scripts/check-i18n.mjs . --strict
```

## Why

We read the 20 most-starred skill packs people install to make their agents
code and design better. 11 never mention another language. The rest say
little, and the most complete one keeps it in a hardening step you run at
the end. Meanwhile `i18next` alone is downloaded 36 million times a week.
People build multilingual apps, and their agents get no guidance. What each
pack says is in [research/skill-packs-2026-11.md](research/skill-packs-2026-11.md),
and the story is in the article
[11 of the 20 Top Agent Skill Packs Never Mention Another Language](https://wxrks.com/blog/localization-skills-for-vibe-coders).

## Next to the skills you already use

Design skills like Anthropic's frontend-design, Impeccable, UI UX Pro Max
and taste-skill decide how your interface looks. These skills make sure it
still works after translation. Workflow skills like Superpowers decide how
your agent plans and tests. These add what to check while it builds. They
don't overlap.

## When you're ready to translate

The skills get the code, the design and the files ready. Then someone
translates. Your agent can draft translations (the skill tells it how to do
that safely and what a person must review), a translator can work from the
files, or a translation platform can take it from the repository.

[wxrks](https://wxrks.com) connects to your GitHub repository, translates
new and changed strings with your glossary and your past approved
translations, routes them to the people who review each language, and opens
a pull request. We made these skills because that last step goes much better
when the first ones were done right.

## For translation agencies

A coding agent doesn't know a client's glossary, the names that never get
translated, or whether the brand says du or Sie. An agency that holds those
decisions can keep them in a third skill and share it with the client's
developers. [`examples/agency`](examples/agency) is a worked package with
the two skills here as the base, a skill for the agency's review method, a
skill for one client's terms and tone, and a check that fails the build when
a translation doesn't use the approved term.

## What's inside

```
skills/
  localize-code/
    SKILL.md
    assets/LOCALIZATION.md        template for your project root
    references/                   stacks, messages, formatting, seo, translating
    scripts/check-i18n.mjs
    scripts/pseudo-locale.mjs
  localize-design/
    SKILL.md
    references/                   text length, rtl, type, forms, images and symbols
  localize-extract/
    SKILL.md
    assets/project-skill/         template for a project language skill
    references/                   what to export, reading the evidence
    scripts/extract-evidence.mjs
examples/LOCALIZATION.md          a filled example
examples/agency/                  an agency's package for one client: review method, glossary, terminology check
research/                         what the most popular skill packs say about languages
tests/                            node --test tests/scripts.test.mjs
```

## License

MIT. Made by [wxrks](https://wxrks.com), the operating system for global
language.
