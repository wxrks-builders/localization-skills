# LOCALIZATION.md

A filled example for a site and web app in eleven languages. The language
list and the never-translate names are the ones wxrks.com uses; everything
else shows the format. Replace it with your own decisions.

## Languages

- Source language: en
- Target languages: pt-BR, es, fr-FR, de-DE, it, sv, ar, ja, ko, zh
- Fallback: pt-BR → pt → en; fr-FR → fr → en; de-DE → de → en
- First visit: browser language if we support it, otherwise en; never by IP
- Right-to-left languages in scope: ar

## Where the text lives

- Messages: messages/{locale}.json
- Format: ICU MessageFormat
- Library: next-intl
- Context notes for translators: messages/_context.json
- Approval status: messages/_status.json
- Key style: area.element.purpose (pricing.trial.cta)
- Content from the database: table content_translations (blog posts, help pages)
- Images with text: social cards rendered per language from design/cards/

## Never translate

- wxrks (always lowercase, even at the start of a sentence)
- Free-Flow
- Sous-Chef
- Smells
- Confidence Score

## Glossary

| Term | Notes | pt-BR | es | de-DE | ja |
|---|---|---|---|---|---|
| translation memory | the library of approved past translations | memória de tradução | memoria de traducción | Translation Memory | 翻訳メモリ |
| glossary | approved terms and how each is translated | glossário | glosario | Glossar | 用語集 |
| workspace | the shared area a team works in | | | | |

## Voice per language

- All languages: plain, direct, second person. Short sentences.
- pt-BR: você. es: tú, neutral Latin American Spanish. fr-FR: vous.
  de-DE: Sie. ja: です/ます form. ko: 합니다 form.

## Markets

| Market | Locale | Currency | Notes |
|---|---|---|---|
| United States | en-US | USD | default |
| Brazil | pt-BR | BRL | |
| Germany | de-DE | EUR | |
| Japan | ja-JP | JPY | no decimals |

## Review

- Each language has a named reviewer.
- Always reviewed by a person who speaks the language before going live:
  legal pages, pricing, payment and account messages, and headlines.

## Decisions

- 2026-11-27: Arabic pages use the same layout, mirrored with logical
  properties; no separate stylesheet.
