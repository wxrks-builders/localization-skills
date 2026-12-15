# What to ask the translation team for

Send this list to whoever runs the translation management system. Every
item is something the system already holds. Names of menus differ between
systems; the formats below are standards that all of them write.

## The four that matter most

1. **The translation memory, as TMX.** Every approved sentence with its
   translation. Ask for one file with all languages, or one per language.
   Ask for approved translations only if the system can filter them, so
   drafts and machine output are left out.
2. **The glossary or termbase, as TBX or CSV.** With the notes, the
   definitions and the status of each term (preferred, forbidden).
   In a CSV, the first row names each column: `Term`, `Notes`, then one
   column per language (`es`, `de`, `pt-BR`, or the language's name).
3. **The style guide for each language.** PDF, Word or Markdown. Often it
   is a document attached to the project, not a setting.
4. **The list of languages**, with regions. "Portuguese" is not enough:
   Brazil and Portugal differ in words, spelling and form of address.

## Worth asking for

- **The do-not-translate list**: product names, feature names, code terms.
  Sometimes a list, sometimes glossary entries marked "do not translate".
- **QA settings**: which checks block a delivery (missing tags, numbers,
  forbidden terms, length limits, double spaces). A screenshot is fine.
- **The workflow**: who translates, who reviews, who has the last word,
  per language. Names or roles.
- **Machine translation and pre-translation settings**: which engine, and
  from which match percentage the memory's translation is reused as is.
- **Segmentation rules** (SRX), if sentences are split in an unusual way.
- **Translated files the app already ships**: gettext `.po`, XLIFF, JSON.
  The script reads `.po` and XLIFF as a memory directly.

## When there is no access to the TMS

Use the published website. Save each language as Markdown, one file per
page. A site-to-Markdown crawler does it in one run per language: start it
at the language's own address (`https://example.com/es/`), download the
ZIP, and unpack each language into one folder. Then run the script with
`--site`.

Also ask for anything in email or shared drives: a glossary spreadsheet, a
brand guide with a "tone of voice" page, the brief sent to the last
agency. All of it outranks what you would infer from the site.

## Before you copy anything into the project

- A translation memory is content. It can hold customer names, prices,
  unreleased features, and text written for a client. Keep it out of the
  repository and out of any tool the content was not cleared for.
- Ask whose memory it is. An agency's memory for a client belongs to the
  client under most contracts.
- Decisions (tú, not usted) are safe to commit. Sentences are not.
