# Reading the evidence

The script counts. This file says what each count can and cannot carry.

## Languages

A language is in scope if the memory has segments for it or the site has
pages in it. A language with a few dozen segments was started, not done:
ask before listing it as a target. The "Short strings run" column feeds
the `localize-design` skill: a language at 125% needs buttons that grow.

## How each language addresses the reader

The script looks for words only one form uses. Spanish `tu`, `tus`, `te`,
`contigo` are tú; `usted` is usted. Words that are also third person
(Spanish `su`, Italian `suo`, Portuguese `seu`) count only where the
source sentence says "you" or "your", and never against a clear marker in
the same segment.

- **Share at or above 90% with 20 or more marked segments**: write it as
  the decision, marked as measured.
- **Below that**: write both numbers and ask. Read the examples of the
  minority form first. They are often not what they seem: a "usted" that
  is really "su" meaning "its", or a quoted sentence.
- **Verbs carry the form too.** For Spanish the script counts the
  commands that open a sentence, from a list of about a hundred verbs that
  interfaces use: "Guarda" is tú, "Guarde" is usted. A usted command is
  unambiguous. A tú command is spelled like the third person ("Guarda"
  also means "it saves"), so in a memory it counts only where the source
  sentence is a command too, and on a website it can be a description.
  Read the two together: many tú commands and no usted command confirms
  tú; a real number of usted commands beside tú pronouns means the
  translations are mixed. Portuguese, Italian, Polish and Turkish mark the
  form in the verb as well, and the script does not read their verbs yet:
  open the samples and read ten commands.
- **Japanese and Korean** are counted by sentence ending. Labels and
  headings have no ending and are not counted. In Korean, requests ending
  in -세요 are set aside, because both the 합니다 and the 해요 style use
  them in interface text.
- **Arabic, Hebrew, Polish, Turkish and others** are not measured. Read
  the samples, or ask the reviewer one question: how do we address the
  reader?
- **Chinese**: 您 or 你. The Regional variant section says Simplified or
  Traditional by counting characters only one of them uses.

## Names kept as written

A name lands here when the translation left it unchanged at least 9 times
in 10, in every language that met it.

- **Strong: yes** means a language in another script (Japanese, Korean,
  Chinese, Arabic, Russian) kept it in Latin letters. That is deliberate.
- **Strong: check** means only Latin-script languages are in the memory. A
  word can match because it is spelled the same: "Status", "Total",
  "Format". Keep the names, drop the cognates.
- **One source segment** is thin. Ten languages keeping a name once is
  real evidence; one language keeping it once is not.
- **Kept in some languages, translated in others** is the list to send to
  a reviewer. Either the name is translated on purpose in that market, or
  the translator slipped. `Markdown ko 18/24` means Korean kept the word
  18 times and wrote it another way 6 times.
- The list holds technical names too (CSV, API, HTML). Put product,
  feature and company names under Never translate. Formats and acronyms
  can go in one line.
- A name that never appears in the memory cannot be found. Add the ones
  the user tells you about.

## Glossary against the memory

The summary gives two figures: segments that use the glossary's wording
exactly as written, and segments that use it inflected or as a compound
("Passwort" in the glossary, "Passwörter" or "Passwort-Manager" in the
translation). The second compares the first letters of each word, so it
is a close guess and can miss a separable verb ("anmelden" against
"Melden Sie sich an") or accept a different word with the same stem.

A term with two entries, one as a noun and one as a verb, is one row: a
segment follows the glossary if it uses either wording.

The table of terms the memory translates another way has three
explanations: the glossary is newer than the translations, the term has a
meaning the glossary does not cover ("sign" as in "sign in"), or the
match missed an inflected form. Read the example pair before calling it
an error.

The glossary still wins. Write its wording, and list the terms followed
under 80% as questions.

## How a term is translated

Without a glossary, the script finds the wording that most reliably goes
with a source term. `rastreo (81/122)` means 81 of the 122 segments whose
source says "crawl" contain "rastreo".

- A second wording, `varredura (50/122); rastreamento (32/122)`, means the
  memory is not consistent. Ask which one stays.
- Singular and plural show as two wordings in languages that inflect.
  That is one decision, not two.
- With fewer than about 10 segments the wording can be noise: a word that
  happened to sit in the same sentences. Check the example.
- The automatic list is repeated phrases, not terms. "before" and "add"
  are on it. Pick the nouns that name things in the product.

## Punctuation and numbers

Counts of what the translations use: quotation marks, the thousands and
decimal separators (found by matching a number in the source to the same
digits in the translation), the space before `: ; ! ?`, the percent sign.
Small counts are common, because interface text has few numbers written
out. Formatting numbers and dates is the code's job (`Intl`, rule 4 of
`localize-code`); what belongs in `LOCALIZATION.md` is the typography a
writer must type: « » in French, „ “ in German, 「 」 in Japanese.

## The website route

Pages are not aligned with their source, so only unambiguous words count
toward the form of address, and names are the capitalized words that
appear in every language.

- **Blocks still in the source language.** A translated site often has
  pages, menus or headings that were never translated. The script sets
  them aside (the last column of the table says how many), because
  English left on a Spanish page says nothing about Spanish. A high number
  there is a finding of its own.
- **Uneven samples.** Each language has its own set of pages. A name has
  to appear in every language, and at least a few times in two thirds of
  them, so one short crawl does not hide it.
- **Loanwords.** A word like "Software" in German or "Marketing" in
  Spanish passes the test. So do page titles left in English. Expect to
  delete some rows, and trust the ones marked strong more.
- **Mixed forms of address** are common on sites that grew over years.
  The examples list the minority form with its text, so the pages can be
  found and fixed.

## What changed since the previous run

Each line is a prompt to look, not a change to make. "The leading form of
address changed" on a small memory can be ten new segments. "Glossary term
added" is the common one: add the row.
