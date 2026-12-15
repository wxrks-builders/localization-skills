---
name: localize-extract
description: Turns the language decisions a team has already made into files a coding agent reads. Takes exports from a translation management system (translation memory as TMX, glossary or termbase as TBX or CSV, style guides, do-not-translate lists, QA and workflow settings) or a translated website saved as Markdown, measures what they say, and writes LOCALIZATION.md plus a project language skill, with the evidence beside each decision. Use when a project has translations, a TMS, a translation memory, a glossary, a termbase, a style guide or a translated website, and LOCALIZATION.md is missing, thin or out of date. Also use when the user mentions TMX, TBX, a TMS export, importing a glossary, extracting terminology, tone or formality per language, or keeping LOCALIZATION.md in sync with the translation team.
license: MIT
metadata:
  author: wxrks
  version: "0.1.1"
---

# Localize extract

A team that has translated for years has already decided how it speaks in
each language. Which names stay as written. Whether Spanish says tú or
usted. What "workspace" is called in German. Those decisions live in the
translation management system: in the translation memory, the glossary, the
style guides and the settings.

A coding agent sees none of it. It starts every run from zero and makes the
choices again, differently.

This skill moves the decisions to where agents read them: `LOCALIZATION.md`
at the project root, and a project language skill for what doesn't fit
there. The `localize-code` and `localize-design` skills read both.

It is a first version. It measures well and it does not judge. Every
decision it writes carries its evidence, and a person who speaks the
language confirms it.

## Start here

1. Ask what exists. Most teams have more than they think:
   `references/what-to-export.md` lists what to ask the translation team
   for and what each export is good for.
2. Put the exports in one folder that is not committed, for example
   `localization-exports/` listed in `.gitignore`. A translation memory is
   the company's content, and sometimes its clients'.
3. Run the script (below). It writes `localization-evidence/evidence.md`.
4. Read the evidence, then the style guides, in full. The script cannot
   read a style guide; you can.
5. Write or update `LOCALIZATION.md` following the rules below. If the
   file is missing, start from `assets/LOCALIZATION.md` in the
   `localize-code` skill.
6. If the glossary is long, or there are style guides or QA rules, create
   the project language skill from `assets/project-skill/`.
7. End with the list of open questions for a reviewer, per language.

## Two routes

**From the TMS.** Exports every translation management system can
produce: the translation memory as TMX, the glossary as TBX or CSV.
Gettext `.po` and XLIFF files work as a memory too, so an app that already
has translated message files needs nothing else.

```bash
node <skill>/scripts/extract-evidence.mjs localization-exports/
```

**From the website.** When there is no access to the TMS, the published
site is the record. Save each language of the site as Markdown, one file
per page, and point the script at the folder:

```bash
node <skill>/scripts/extract-evidence.mjs --site site-markdown/
```

Any tool that writes one Markdown file per page works, as long as the page
address is in a first-line comment (`<!-- source: https://… -->`) or the
files sit in a folder per language (`es/`, `de/`). The website route finds
the form of address, the names and the punctuation. It cannot find how a
term is translated, because pages are not aligned sentence by sentence.

Use both routes together when you can: the memory says what translators
did, the site says what was published.

## What goes where

| In the TMS | Ask for | Goes to |
|---|---|---|
| Languages of the project | the list, with regions (pt-BR, not pt) | `LOCALIZATION.md` → Languages |
| Translation memory | TMX | evidence for Voice per language and Never translate |
| Glossary or termbase | TBX or CSV | Glossary: the terms the interface uses in `LOCALIZATION.md`, the full list in the project skill |
| Do-not-translate list | CSV or text | Never translate |
| Style guides | PDF, DOCX or Markdown, per language | Voice per language in one line each; the guide itself in the project skill |
| QA checks, length limits, forbidden terms | a screenshot or an export of the settings | project skill → `references/checks.md` |
| Workflow steps and reviewers | who translates, who reviews, per language | Review |
| Machine translation and pre-translation settings | engine, thresholds | Decisions |

## The rules

### 1. Evidence beside every decision

Write the measurement next to what it supports, so a reviewer can check it
without rerunning anything:

```markdown
- es: tú (memory: 77 of 80 marked segments, 79 tú commands and no usted command)
- Never translate: Tally Plus (kept in 4 of 4 languages, 2 source segments)
```

### 2. Who wins when sources disagree

What the user tells you now, then the style guide, then the glossary, then
the translation memory, then the website. A memory holds old mistakes; a
glossary was decided on purpose. When two sources disagree, do not pick
silently: write the decision the higher source supports, and list the
conflict under Open questions.

### 3. Measured is not confirmed

Everything this skill writes is marked as measured until a named person
who speaks the language confirms it. Keep a section in `LOCALIZATION.md`:

```markdown
## Extracted, not yet confirmed

From the translation memory and glossary exported on 2026-12-15.
- [ ] es: tú, never usted (77 of 80)
- [ ] ko: 합니다 style (390 of 418; 28 segments use 해요)
```

A reviewer ticks a line or corrects it. Then it moves to its own section.

### 4. A share below 90% is a question, not a decision

When the leading form has under 90% of the marked segments, or fewer than
20 segments carry a marker, write what was measured and ask. Mixed
evidence usually means two translators, two periods, or a rule that
changed. The reviewer knows which.

### 5. An empty cell beats a guess

Never fill a glossary cell, a tone or a market from general knowledge of
the language. If the exports don't say, leave it empty and list it.

### 6. Never overwrite a decision that is already there

If `LOCALIZATION.md` exists, a line in it was written by someone. Propose
the change under Open questions with the evidence. Fill only what is empty.

### 7. Keep LOCALIZATION.md short

Agents read it on every task. Keep the glossary there to the terms the
interface uses, about 30 rows. The full termbase, the style guides and the
QA rules go in the project skill, and `LOCALIZATION.md` says where:

```markdown
More terms and the style guide per language: .claude/skills/acme-language/
```

### 8. Exports and evidence stay out of the repository

`evidence.md` quotes real segments. Keep `localization-exports/` and
`localization-evidence/` out of version control unless the user says the
content is public. `LOCALIZATION.md` and the project skill hold decisions,
not content, and are committed.

## The project language skill

Create it when the glossary has more than about 30 terms, or there are
style guides, or the translation team has QA rules. Copy
`assets/project-skill/` to the project's skills folder
(`.claude/skills/<project>-language/`), rename it, and fill:

- `SKILL.md`: when to load it and the five lines that matter most.
- `references/glossary.md`: every term, one table per language pair or one
  wide table, with the glossary's own notes and any forbidden wording.
- `references/style-<lang>.md`: the style guide for each language,
  shortened to what a writer of interface text needs. Keep the rule, drop
  the grammar lesson.
- `references/checks.md`: length limits, forbidden terms, tag and
  placeholder rules, and anything else the TMS checks before delivery.

Some agents may not write into their own skills folder, above all when
they run unattended. If the write is refused, do not work around it. Write
the same files to `project-language-skill/` at the project root, point
`LOCALIZATION.md` there, and give the user the one command that moves the
folder into place (`mv project-language-skill .claude/skills/<project>-language`).

## Keeping it current

The TMS stays the source. `LOCALIZATION.md` and the project skill are a
copy for agents, and a copy goes stale. Run the script again on a fresh
export with the last result:

```bash
node <skill>/scripts/extract-evidence.mjs localization-exports/ \
  --previous localization-evidence/evidence.json
```

It lists what changed: a language added, a glossary term added or
reworded, a name no longer kept in every language, a form of address that
drifted. Update the files, add a dated line under Decisions, and send the
list to the reviewer. Do it when the glossary changes, when a language is
added, before a release with new text, and on a calendar (monthly is
enough for most teams).

## The script

Plain Node 18+, no dependencies.

`node <skill>/scripts/extract-evidence.mjs <exports…> [--site <dir>]`
reads TMX, gettext `.po` and XLIFF as translation pairs, TBX and CSV as
glossaries, and a folder of Markdown pages as a website. It writes
`evidence.md` (for people) and `evidence.json` (for the next run) into
`localization-evidence/`, or the folder given with `--out`.

Inline tags are markup, not words, however the export writes them: as TMX
or XLIFF elements, or as text marks inside the segment, which some
translation platforms use (`{1}` where a tag stands alone, `{1>Save<1}`
around tagged text). Placeholders such as `{name}`, `%s` and ICU plurals
stay in the examples and are not counted as words either.

It reports, per language: segments and words; how the reader is addressed
(tú or usted, du or Sie, tu or vous, você or tu, です/ます, 합니다, 您, and
more), with example pairs; for Spanish, the commands that open a sentence
("Guarda" or "Guarde"), because Spanish drops the pronoun and the verb
carries the form; Brazilian or European Portuguese, Simplified or
Traditional Chinese; quotation marks, thousands and decimal separators,
spacing before punctuation; and how much longer translations run. Across
languages: names kept as written everywhere, names each language handled
its own way, how often the memory follows the glossary (as written, and in
an inflected or compound form) and where it doesn't, and the wording that
goes with a term.

- `--terms "workspace, invoice"` looks up how those terms are translated
  when there is no glossary. Without a glossary and without `--terms`, it
  lists the phrases the source repeats most, as a starting point.
- `--source en` sets the source language when the files don't say.
- `--previous <evidence.json>` lists what changed since that run.
- `--json` prints the result instead of writing files.

How to read each section, and where the counts mislead:
`references/reading-the-evidence.md`.

## Before you say done

- [ ] Every line you wrote in `LOCALIZATION.md` has its evidence beside it
- [ ] Nothing that was already decided in the file was overwritten
- [ ] Shares under 90% and thin evidence are listed as questions, not decisions
- [ ] Glossary cells without evidence are empty
- [ ] The style guides were read, and what they say beats the memory
- [ ] `LOCALIZATION.md` is still short, and points to the project skill for the rest
- [ ] Exports and evidence are not committed
- [ ] The user has the list of open questions, per language, to send to a reviewer

## Reference files

| File | Read it when |
|---|---|
| `references/what-to-export.md` | Asking the translation team for files, or deciding what an export is good for |
| `references/reading-the-evidence.md` | Turning the script's counts into decisions, or a count looks wrong |
| `assets/project-skill/` | Creating the project language skill |
