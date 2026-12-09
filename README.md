# WakaTime SVG Cards

A GitHub Action that turns your [WakaTime](https://wakatime.com) stats into animated SVG cards for your GitHub profile README. Each card comes in a light and a dark version, and GitHub shows the one that matches the viewer's theme.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="examples/overview-dark.svg">
    <img alt="Coding activity card" src="examples/overview-light.svg" width="49%">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="examples/ai-dark.svg">
    <img alt="AI-assisted coding card" src="examples/ai-light.svg" width="49%">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="examples/languages-dark.svg">
    <img alt="Languages card" src="examples/languages-light.svg" width="49%">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="examples/editors-dark.svg">
    <img alt="Editors and operating systems card" src="examples/editors-light.svg" width="49%">
  </picture>
</p>

<sub>Example cards, rendered from made-up demo data.</sub>

## Cards

| Card | Shows |
|---|---|
| `overview` | Total coding time since you joined WakaTime, plus this week's total, daily average and best day |
| `languages` | Your top languages over the last 7 days, as a stacked bar and one row per language |
| `editors` | Editors and operating systems over the last 7 days, as two donut charts |
| `ai` | AI-assisted coding over the last 7 days: AI-written vs. hand-written lines, AI coding time, sessions, prompts and lines per model. The estimated cost is hidden unless you turn on `show-ai-cost`. |

Project names, machine names and dependencies are never shown.

## Usage

### 1. Add your WakaTime key as a secret

Copy your secret API key from [wakatime.com/settings/api-key](https://wakatime.com/settings/api-key). In your profile repository (`<username>/<username>`), go to **Settings → Secrets and variables → Actions** and add it as a secret named `WAKATIME_API_KEY`.

### 2. Add a workflow

Create `.github/workflows/wakatime-cards.yml` in your profile repository:

```yaml
name: WakaTime cards

on:
  schedule:
    - cron: '30 0 * * *' # every day at 00:30 UTC
  workflow_dispatch:

permissions:
  contents: write

jobs:
  cards:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7

      - uses: CryptoSingh1337/wakatime-svg-generator@main
        with:
          wakatime-api-key: ${{ secrets.WAKATIME_API_KEY }}
          exclude-languages: Markdown, JSON, YAML, XML, Text, Other

      - name: Commit cards
        run: |
          git config user.name 'github-actions[bot]'
          git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
          git add wakatime
          git diff --cached --quiet || (git commit -m 'chore: update WakaTime cards' && git push)
```

Run it once from the **Actions** tab (**Run workflow**) to create the cards straight away.

### 3. Show the cards in your README

```html
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="wakatime/overview-dark.svg">
    <img alt="Coding activity" src="wakatime/overview-light.svg" width="49%">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="wakatime/ai-dark.svg">
    <img alt="AI-assisted coding" src="wakatime/ai-light.svg" width="49%">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="wakatime/languages-dark.svg">
    <img alt="Languages" src="wakatime/languages-light.svg" width="49%">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="wakatime/editors-dark.svg">
    <img alt="Editors and operating systems" src="wakatime/editors-light.svg" width="49%">
  </picture>
</p>
```

The pairs are sized to line up in rows. The languages and editors cards have the same height when the languages card shows its full list. The overview and AI cards match when one AI model was used, and the AI card grows by one row for each extra model.

## Inputs

| Input | Default | Description |
|---|---|---|
| `wakatime-api-key` | required | Secret API key (`waka_…`) or OAuth access token (`waka_tok_…`) with the `read_stats` scope |
| `output-dir` | `wakatime` | Folder, relative to the repository root, the SVGs are written to |
| `cards` | `overview,languages,editors,ai` | Comma-separated cards to generate |
| `languages-count` | `6` | Languages listed before the rest are grouped as "Other languages" (1–12) |
| `exclude-languages` | _(none)_ | Comma-separated languages to leave out, matched case-insensitively. Percentages are recalculated without them. |
| `show-ai-cost` | `false` | Show WakaTime's estimated AI cost on the `ai` card |

Each card is written as `<card>-light.svg` and `<card>-dark.svg`.

## How it works

- **Data:** the action calls two WakaTime endpoints, `/users/current/all_time_since_today` and `/users/current/stats/last_7_days`.
- **Fresh stats:** right after midnight WakaTime is often still recalculating stats. The action retries for up to 50 seconds before using whatever it has.
- **Animations:** the cards are plain SVG with CSS animations, with no JavaScript and no web fonts. Bars grow, donuts draw in and rows fade in. Viewers who prefer reduced motion get static cards. Viewers that don't run animations still see the finished card.
- **No build step:** the action runs its TypeScript source directly with Node 24 (type stripping). It has no runtime dependencies and nothing to install.

## Local development

Requires Node.js 22.18 or later and pnpm.

```sh
pnpm install
```

| Command | What it does |
|---|---|
| `pnpm dev` | Renders the demo data to `output/` on every file change. Open `output/preview.html` to see all cards on light and dark backgrounds. |
| `pnpm preview` | Renders your real stats to `output/` with `preview.html`. Needs a `.env` file, see below. |
| `pnpm generate` | Renders your real stats to `output/` |
| `pnpm demo` | Regenerates the example cards in `examples/` |
| `pnpm typecheck` | Type-checks the code |
| `pnpm test` | Runs the tests |

For real stats, create a git-ignored `.env` file:

```sh
WAKATIME_API_KEY=waka_...
```

You can also set the action's other inputs as environment variables: `OUTPUT_DIR`, `CARDS`, `LANGUAGES_COUNT`, `EXCLUDE_LANGUAGES` and `SHOW_AI_COST`.

### Project structure

```
action.yml           GitHub Action definition
src/
  main.ts            Entry point
  config.ts          Reads action inputs, environment variables and CLI flags
  wakatime.ts        Typed WakaTime API client
  generate.ts        Renders cards and writes the files
  cards/             One renderer per card
  svg/               Shared SVG building blocks, themes and colors
  demo-data.ts       Made-up data for the examples and tests
examples/            Example cards shown above (generated by pnpm demo)
```

The **Test action** workflow (`.github/workflows/test-action.yml`) runs the action against your real account and uploads the cards as a build artifact. It needs a `WAKATIME_API_KEY` secret in this repository.

## License

[MIT](LICENSE)
