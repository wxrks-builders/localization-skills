---
name: [project]-language
description: How [Project] writes in each of its languages. The full glossary, the style guide per language and the checks translations must pass. Use whenever you write, change or translate text a person will see in [Project], in any language, and when reviewing translations or locale files.
---

# [Project] language

`LOCALIZATION.md` at the project root has the short version: languages,
names that never change, the main terms, the form of address per language.
Read it first. This skill holds the rest.

Extracted from [the translation memory and glossary exported on YYYY-MM-DD].
Confirmed by: [name per language, or "not yet"].

## The lines that matter most

- [The product is "Acme", never "ACME" or "the Acme app".]
- [Feature names stay in English in every language: Smart Inbox, Acme Plus.]
- [Spanish says tú. German says Sie. Japanese uses です/ます.]
- [Buttons are verbs in the infinitive in French and German.]
- [Never "simple" or "easy" in any language.]

## Reference files

Read only what the task needs.

| File | Read it when |
|---|---|
| `references/glossary.md` | A term is not in `LOCALIZATION.md`, or you translate anything longer than a label |
| `references/style-[lang].md` | Writing or reviewing text in that language |
| `references/checks.md` | Before you call a translation done |

## Keeping this current

The translation management system is the source. When the glossary or a
style guide changes there, run the `localize-extract` skill again with
`--previous` and update these files. Add a dated line under Decisions in
`LOCALIZATION.md`.
