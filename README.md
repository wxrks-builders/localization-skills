# Localization skills for coding agents

Two skills that keep an app ready for every language while your agent builds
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

They work with Claude Code, Cursor, Codex, Gemini CLI, GitHub Copilot and any
agent that reads the open [Agent Skills](https://agentskills.io) format.

## Why

We read the 20 most-starred skill packs people install to make their agents
code and design better. 11 never mention another language. The rest say
little, and the most complete one keeps it in a hardening step you run at
the end. Meanwhile `i18next` alone is downloaded 36 million times a week.
People build multilingual apps, and their agents get no guidance. What each
pack says is in [research/skill-packs-2026-11.md](research/skill-packs-2026-11.md),
and the story is in the article
[11 of the 20 Most Popular Agent Skill Packs Never Mention Another Language](https://wxrks.com/blog/localization-skills-for-vibe-coders).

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

**By hand:** copy both folders in `skills/` into your project's
`.claude/skills/` (or your agent's skills folder). Install both: the design
skill uses the code skill's scripts.

## Use

Keep building the way you do. The skills load when your agent writes
interface text, builds components, formats a price or a date, or sets up a
project. To prepare an app that already exists, ask:

> Make this app ready for Spanish, German and Arabic.

The first time, the agent creates `LOCALIZATION.md` and asks you two
questions at most: which languages, and which names never change.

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

`pseudo-locale.mjs` writes a fake language from your source file: accented,
up to twice as long, in brackets, with every placeholder intact.
`"Start free trial"` becomes `"[Šţååååŕţ ƒŕééééééé ţŕîîîåååļ]"`. Plain English
left on screen is hardcoded. A missing bracket is a cut-off string. Add
`--bidi` to fake a right-to-left language.

In CI:

```yaml
- run: node .claude/skills/localize-code/scripts/check-i18n.mjs . --strict
```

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
examples/LOCALIZATION.md          a filled example
research/                         what the most popular skill packs say about languages
tests/                            node --test tests/scripts.test.mjs
```

## License

MIT. Made by [wxrks](https://wxrks.com), the operating system for global
language.
