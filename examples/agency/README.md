# A translation agency's package for one client

A worked example of what a translation agency can maintain for a client whose
developers build with coding agents. The client here is wxrks, with our own
product names and the terms our site uses.

A coding agent that translates an interface has never seen the client's
glossary. It will pick a word, a form of address and a name for each feature,
and it may pick differently next time. This package puts the client's
decisions where the agent reads them.

## Three layers

```
your-client-skills/
  .claude-plugin/           lets Claude Code install the package as a plugin
  skills/
    localize-code/          the base, copied from this repository's skills/
    localize-design/        the base, copied from this repository's skills/
    agency-review/          your review method, the same for every client
      SKILL.md
      scripts/check-review.mjs
    wxrks-language/         this client's decisions
      SKILL.md              never-translate names and the rules
      references/glossary.md
      references/voice.md
      references/decisions.md
      scripts/check-terms.mjs
  CHANGELOG.md
```

- **The base** is `localize-code` and `localize-design`, unchanged. They are
  MIT licensed, so copy them in and keep the license file with them. Leave
  them as they are and a new release is a plain copy.
- **`agency-review`** is the agency's own method: which strings a person who
  speaks the language reads before they go live, how they reach the
  reviewers, how a fix comes back as a rule, and the labels for a problem.
- **`wxrks-language`** is the client's layer: the names that never get
  translated, one approved translation per term and language, wording a
  reviewer has rejected, the form of address per language, and a dated list
  of decisions.

Each project keeps its own `LOCALIZATION.md`. The client's skill tells the
agent to fill its "Never translate", "Glossary" and "Voice per language"
sections from the skill, so several projects share one glossary.

## Make it yours

1. Create a private repository for the client and copy this folder into it.
2. Copy `skills/localize-code` and `skills/localize-design` from this
   repository into its `skills/` folder, with the `LICENSE` file.
3. Rename `wxrks-language` to `<client>-language` (the folder and the `name`
   in its `SKILL.md` must match) and replace its names, glossary, voice and
   decisions with the client's.
4. Rewrite `agency-review` to say how your reviewers work, and replace
   `your-agency` in the two files under `.claude-plugin/`.
5. Run one request on the client's own text with and without the client's
   skill, and compare the terms, the form of address and the product names.

## Share it with the client's developers

Give them read access to the repository. Any agent that reads the open
Agent Skills format installs from it:

```bash
npx skills add your-agency/your-client-skills
npx skills check     # is there a new version, and did anyone edit the files here?
npx skills update    # install it
```

In Claude Code the same repository installs as a plugin:

```
/plugin marketplace add your-agency/your-client-skills
/plugin install wxrks-language-skills@your-agency
```

When you change the glossary, raise `version` in `.claude-plugin/plugin.json`
and in the marketplace entry, and add a line to `CHANGELOG.md`.

## Two checks

```bash
node skills/wxrks-language/scripts/check-terms.mjs messages/en.json messages/de-DE.json de-DE
```

It reads the glossary and reports a message whose source uses a glossary
term and whose translation doesn't use the approved one, a never-translate
name that is missing from a translation, and any wording listed under
"Wording to avoid". Add `--strict` in CI to fail the build, and `--json` for
a report a script can read. It reads JSON message files and is a heuristic,
so read each finding.

```
de-DE: 4 to fix

  home.agent  (name)
    source:   Sous-Chef applies the tone you set to every project.
    got:      Der Souschef wendet den von Ihnen festgelegten Ton auf jedes Projekt an.
    expected: Sous-Chef

  home.score  (name)
    source:   Smells gives each segment a Confidence Score.
    got:      Smells gibt jedem Segment einen Konfidenzwert.
    expected: Confidence Score

  nav.memory  (avoid)
    source:   Translation memory
    got:      Übersetzungsspeicher
    avoid:    Übersetzungsspeicher
    expected: Translation Memory

  home.lede  (avoid)
    source:   wxrks reads your translation memory and your glossary before it suggests a word.
    got:      wxrks liest Ihre Translation Memory und Ihr Glossar, bevor es ein Wort vorschlägt.
    avoid:    Ihre Translation Memory
    expected: Ihr Translation Memory
```

The second check is for the review method:

```bash
node skills/agency-review/scripts/check-review.mjs messages/en.json messages/de-DE.json de-DE --must "pricing.*,legal.*"
```

It reports a translation with no entry in the status file, an entry whose
source text has changed since, and, with `--must`, a string that still waits
for a reviewer.

Instructions guide an agent, and a check holds on every change. Put what
must happen every time in a check.
