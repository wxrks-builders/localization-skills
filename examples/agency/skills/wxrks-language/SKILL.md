---
name: wxrks-language
description: The language decisions for wxrks products and sites. The names that never get translated, the approved translation of each product term in every language, the wording reviewers have rejected, the form of address and tone per language, and the dated decisions behind them. Use whenever you write, change, translate or review text a person will see in a wxrks app, site, email or document, in any language, and whenever LOCALIZATION.md is created or updated. Also use when the user mentions the glossary, terminology, tone, voice, tú or usted, du or Sie, or a product name such as Sous-Chef, Free-Flow or Smells.
license: Proprietary. Written for wxrks.
metadata:
  author: your-agency
  client: wxrks
  version: "1.1.0"
---

# wxrks language

What wxrks has decided about its words, kept by the agency that reviews its
translations. A model starts every run without these decisions. This skill is
where they live.

## Start here

1. Read `references/glossary.md` before you write or translate any product
   term. Use each translation exactly as written there, read the row's notes
   (they carry grammar, such as a term's gender), and never use wording listed
   under "Wording to avoid".
2. Read the section for your target language in `references/voice.md`
   before you translate a sentence.
3. If the project has a `LOCALIZATION.md`, its "Never translate",
   "Glossary" and "Voice per language" sections must match this skill. When
   they differ, this skill is right. Fix the file and say so in your report.
   When you create `LOCALIZATION.md`, fill those three sections from here.
4. When you add or change a translation, finish the way the `agency-review`
   skill says. Record it as `draft` in the status file, end your report with
   a "For review" list, and run both checks.

## Never translate

These stay exactly as written, in every language and every script.

- wxrks (always lowercase, even at the start of a sentence)
- Free-Flow
- Sous-Chef
- Smells
- Confidence Score

## Rules

- A term in the glossary has one translation per language. Don't vary it for
  style.
- A product term that isn't in the glossary is a question, not a guess. Keep
  your draft, and list the term under "For review" (see `agency-review`).
- Never change `references/` from inside a client project. Changes come
  through this skills repository, where the agency reviews them.

## Check the terms

`node <skill>/scripts/check-terms.mjs <source file> <target file> <language>`
reads the glossary and lists every message whose source uses a glossary term
and whose translation doesn't use the approved one, every never-translate
name missing from a translation, and every use of wording to avoid. Run it on
each target file you touch. In CI, add `--strict` to fail the build.

## Reference files

| File | Read it when |
|---|---|
| `references/glossary.md` | Writing or translating any product term |
| `references/voice.md` | Translating or reviewing a sentence in any language |
| `references/decisions.md` | You need to know why a term or tone was chosen, or you are recording a new decision |
