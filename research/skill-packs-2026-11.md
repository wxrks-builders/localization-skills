# What the most popular skill packs say about other languages

Read on 2026-11-27. We took the ten most-starred skill packs for coding and
the ten for design, cloned each one, and searched every file the agent reads
(Markdown, rules files and data files, about 3,000 in total) for ten topics:
text kept out of code, glued sentences, plurals, locale formatting of dates
and numbers, longer translations, right-to-left layouts, non-Latin scripts,
glossaries and translator context, hreflang, and translation review. Then we
read every match by hand, because most were false positives (a "glossary" of
code terms, "30-40%" meaning task size, "CJK" in a note about UTF-8 pipes).

Stars are from the GitHub API on that date. Installs are from skills.sh.

## Coding

| Pack | Stars | What it teaches | What it says about other languages |
|---|---|---|---|
| [mattpocock/skills](https://github.com/mattpocock/skills) | 334,138 | Grilling the plan, TDD, specs, handoffs | Nothing |
| [obra/superpowers](https://github.com/obra/superpowers) | 328,126 | Brainstorm, plan, test, debug, review | Nothing |
| [affaan-m/ECC](https://github.com/affaan-m/ECC) | 311,682 | A full harness of 331 skills | The most of any coding pack, spread across a few skills: a Flutter review checklist (no hardcoded strings, translator context, ICU plurals, RTL), Bengali and Yoruba checks, and `i18n-sync`, which has the agent translate JSON locale files |
| [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) | 236,126 | One CLAUDE.md of coding principles | Nothing |
| [anthropics/skills](https://github.com/anthropics/skills) | 201,373 | Anthropic's official skills | Nothing, in all 181 files |
| [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | 199,913 | The smallest change that works | Nothing |
| [github/spec-kit](https://github.com/github/spec-kit) | 152,135 | Spec-driven development | `/clarify` lists "accessibility or localization notes" as a question category, with no guidance |
| [garrytan/gstack](https://github.com/garrytan/gstack) | 142,798 | Role skills (CEO, engineering manager, QA) | Nothing about apps in other languages |
| [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) | 123,272 | Terse answers, fewer tokens | Nothing |
| [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | 120,754 | Production engineering practices | Nothing |

## Design

| Pack | Stars | What it teaches | What it says about other languages |
|---|---|---|---|
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 155,011 | A database of styles, palettes and fonts | Every style rated for right-to-left layouts, font pairings for Japanese, Vietnamese, Arabic and Hebrew, one row on locale date formats |
| [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) | 129,351 | DESIGN.md files of well-known brands | Three of 84 brand files note those brands' Arabic or CJK fonts |
| [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | 122,252 | Art direction against generic AI design | Nothing |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | 117,924 | Design vocabulary in 24 commands | The most complete: in `harden`, 30–40% longer text, logical CSS, Arabic-script details, Intl formatting and plurals; in `clarify`, whole translatable messages and a terminology glossary; in `audit`, RTL checks. All of it runs when you call those commands |
| [nexu-io/open-design](https://github.com/nexu-io/open-design) | 109,805 | A design-agent workspace | An Urdu right-to-left design system, examples written with logical properties, CJK font fallbacks in brand systems |
| [Nutlope/hallmark](https://github.com/Nutlope/hallmark) | 61,989 | Design against generic AI layouts | One line: logical properties and room for 30 to 40% longer strings |
| [emilkowalski/skills](https://github.com/emilkowalski/skills) | 60,442 | Design engineering and animation | `break-ui` stress-tests screens with long French labels, Arabic, Vietnamese and Chinese names, and suggests `Intl.PluralRules` and `Intl.Segmenter` |
| [Anthropic frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) | in anthropics/skills | Avoiding the generic AI look; 1,175,360 installs | Nothing |
| [Vercel web-design-guidelines](https://github.com/vercel-labs/web-interface-guidelines) | 1,269 | Vercel's interface guidelines | One line: locale-aware dates, times and numbers with Intl |
| [google-labs-code/design.md](https://github.com/google-labs-code/design.md) | 29,180 | The DESIGN.md format | Nothing |

## In short

- 11 of the 20 never mention another language.
- Two mention it once without saying what to do.
- None says where approved translations are kept, who reviews them, or what
  happens to a translation when the source text changes.

## The language corner on skills.sh

Searching the skills.sh API for translation, localization, i18n, l10n,
locale, multilingual, RTL, hreflang and related terms found 949 skills with
those words in their names. Together they had 275,999 installs. Anthropic's
frontend-design skill alone had 1,175,360. The most installed language skill
was Flutter's `flutter-setup-localization`, with 40,748.

Meanwhile, `i18next` was downloaded 36,307,641 times from npm in the week of
November 20 to 26, 2026, `react-i18next` 26,971,420 times and `next-intl`
9,682,531 times.
