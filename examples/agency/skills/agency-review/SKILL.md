---
name: agency-review
description: How translations for this client get reviewed, by the translation agency that maintains these skills. Says what a person who speaks the language must read before it goes live, how to hand strings to the reviewers, how their fixes come back into the files, and how to label a problem. Use whenever you translate, change or review text in another language, add a language, prepare a release with new or changed strings, or when the user mentions review, reviewers, sign-off, LQA, or sending strings to the agency.
license: Proprietary. Maintained by the agency for its clients.
metadata:
  author: your-agency
  version: "1.1.0"
---

# Agency review

The `localize-code` and `localize-design` skills get the app ready for other
languages. This skill is the method our reviewers work by. It applies to every
client we maintain skills for. The client's own names, terms and tone live in
their language skill (here `wxrks-language`), and that skill wins over this one
on any wording question.

## What a reviewer reads before it goes live

Never mark these approved yourself. List them in your report under
"For review" with the key, the source text and your draft.

- Legal text, terms, consent and privacy wording
- Prices, plan names, billing and refund messages
- Sign-in, account, security and error messages that block the user
- Headlines, taglines and any sentence written to sell
- Any string where the glossary had no entry for a product term

Everything else ships as a draft and is read in the next weekly pass.

## Handing strings to the reviewers

1. Translate only what is missing or out of date (see `localize-code`,
   `references/translating.md`).
2. For each string under "For review", give the reviewer what they need:
   the key, the source text, your draft, where it appears, and a screenshot
   or preview link in that language.
3. Open one pull request per release with the label `l10n-review`. Put the
   "For review" list in its description, one section per language.
4. Record every translation you add or change as `draft` in the status
   file (`_status.json` next to the message files, in the format
   `localize-code` describes), with the source text it was made from. Only
   a reviewer sets `approved`.

## When a fix comes back

A reviewer's fix is a decision, not a one-time edit.

1. Put the corrected text in the target file and mark it `approved` with the
   reviewer's name.
2. If the fix changes how a term is translated, add or change the row in the
   client's glossary (`wxrks-language/references/glossary.md`) in the same
   pull request. If the reviewer rejected a wording, add it under "Wording to
   avoid" there.
3. If the fix is about tone, add the pair (rejected, approved) under that
   language in `wxrks-language/references/voice.md`.
4. Add one dated line to `wxrks-language/references/decisions.md`.

## Labeling a problem

When you review existing translations, label each finding with one of these,
so reports read the same across clients.

| Label | Means |
|---|---|
| meaning | the translation says something the source doesn't, or leaves something out |
| term | a glossary term or a never-translate name was not used as written |
| tone | wrong form of address or register for this client |
| locale | a date, number, price, unit or address in the wrong format for the market |
| layout | text cut off, overlapping or mirrored wrongly on screen |

Report the count per label per language, then the findings.

## Check the review status

`node <skill>/scripts/check-review.mjs <source file> <target file> <language>`
lists every translation that has no entry in the status file and every entry
whose source text has changed since. Before a release, add
`--must "<key patterns>"` (for example `--must "pricing.*,legal.*"`) to list
the strings that still wait for a reviewer. In CI, add `--strict` to fail the
build.

## Before you say done

- [ ] Every translation you added or changed is in the status file as `draft`
- [ ] Your report ends with a "For review" section, one list per language
- [ ] `check-review.mjs` shows nothing you can't explain
