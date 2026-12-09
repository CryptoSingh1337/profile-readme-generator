# Profile README Generator

A GitHub Action that writes your whole GitHub profile README from one `profile.json`.

- **Static cards** come from what you write in `profile.json`: an intro, link buttons, a terminal, what you're up to, your tech stack and featured projects.
- **Live cards** come from your [WakaTime](https://wakatime.com) stats: total coding time, AI-assisted coding, languages, editors and coding time per day.
- **GitHub cards** come from your GitHub activity: your contribution calendar, and when you commit by hour of the day and by weekday.

Every card is an animated SVG drawn in two versions, light and dark, and GitHub shows the one that matches the viewer's theme. Cards are set in Inter and JetBrains Mono, embedded in each card, so they look the same everywhere.

<div>
  <a href="examples/README.md"><picture><source media="(prefers-color-scheme: dark)" srcset="examples/profile-cards/intro-dark.svg"><img alt="Example intro card" src="examples/profile-cards/intro-light.svg" width="100%" align="top"></picture></a>
</div>
<div align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="examples/profile-cards/overview-dark.svg"><img alt="Example coding activity card" src="examples/profile-cards/overview-light.svg" width="49.95%" align="top"></picture><!--
  --><picture><source media="(prefers-color-scheme: dark)" srcset="examples/profile-cards/ai-dark.svg"><img alt="Example AI-assisted coding card" src="examples/profile-cards/ai-light.svg" width="49.95%" align="top"></picture>
</div>
<div align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="examples/profile-cards/commit-clock-dark.svg"><img alt="Example commit clock card" src="examples/profile-cards/commit-clock-light.svg" width="49.95%" align="top"></picture><!--
  --><picture><source media="(prefers-color-scheme: dark)" srcset="examples/profile-cards/commit-days-dark.svg"><img alt="Example commit days card" src="examples/profile-cards/commit-days-light.svg" width="49.95%" align="top"></picture>
</div>
<div>
  <picture><source media="(prefers-color-scheme: dark)" srcset="examples/profile-cards/contributions-dark.svg"><img alt="Example contributions card" src="examples/profile-cards/contributions-light.svg" width="100%" align="top"></picture>
</div>

<sub>Made-up demo data. See the whole generated README in [examples/README.md](examples/README.md), made from [examples/profile.json](examples/profile.json).</sub>

## Usage

### 1. Write `profile.json`

Put a `profile.json` at the root of your profile repository (`<username>/<username>`). Only `name` is required; a section without data is left out. Start from [examples/profile.json](examples/profile.json):

```json
{
  "$schema": "https://raw.githubusercontent.com/CryptoSingh1337/profile-readme-generator/master/profile.schema.json",
  "name": "Ada Lovelace",
  "role": "Backend engineer",
  "location": "London",
  "links": [{ "type": "website", "url": "https://ada.dev", "primary": true }],
  "stack": [{ "group": "Languages", "items": ["TypeScript", "Go"] }]
}
```

The `$schema` line gives you autocomplete and checks in editors such as VS Code.

### 2. Add your WakaTime token as a secret

Skip this if you don't want WakaTime cards. In that case, set `"layout"` without `wakatime` (see below).

1. Create a token. WakaTime recommends an [OAuth token](https://wakatime.com/developers#authentication) (`waka_tok_…`) for apps like this one. It needs the `read_stats` and `read_summaries` scopes. Your secret API key from [wakatime.com/settings/api-key](https://wakatime.com/settings/api-key) (`waka_…`) also works, as long as WakaTime accepts it.
2. In your profile repository, open **Settings → Secrets and variables → Actions**.
3. Add the token as a secret named `WAKATIME_API_KEY`.

### 3. For private commits, add a GitHub token

Skip this if your commits are in public repositories, or if you don't want the GitHub cards (then take `github` out of `"layout"`).

The GitHub cards work with the workflow's own token, but that token only sees public repositories. To count commits in private repositories too:

1. Create a [classic personal access token](https://github.com/settings/tokens/new?scopes=repo&description=Profile%20README) with the `repo` scope. Fine-grained tokens can only read one owner's repositories.
2. If your work is in an organization that uses SAML single sign-on, open the token's **Configure SSO** menu and authorize it for that organization. Without that, commits there stay hidden.
3. Add it as a secret named `GH_TOKEN` in your profile repository, and pass it as `github-token` in the workflow below.

Only counts are drawn: no repository names, commit messages or links to them.

### 4. Add a workflow

Create `.github/workflows/profile-readme.yml` in your profile repository:

```yaml
name: Profile README

on:
  schedule:
    - cron: '30 0 * * *' # every day at 00:30 UTC
  workflow_dispatch:
  push:
    paths: [profile.json]

permissions:
  contents: write

jobs:
  readme:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: CryptoSingh1337/profile-readme-generator@master
        with:
          wakatime-api-key: ${{ secrets.WAKATIME_API_KEY }}
          github-token: ${{ secrets.GH_TOKEN }} # only for private commits; leave out to use the workflow's token
```

Run it once from the **Actions** tab (**Run workflow**). The action writes `README.md` and the cards in `profile-cards/`, then commits and pushes them.

> [!WARNING]
> The action owns `README.md` and overwrites it on every run. Put everything in `profile.json` instead, including free-form text in `{ "markdown": "…" }` layout blocks.

> [!NOTE]
> GitHub serves README images from `raw.githubusercontent.com`, which caches each file for 5 minutes, and a hard refresh doesn't get past that cache. So for up to 5 minutes after a run, your profile can show the new `README.md` with the previous cards. Normally that only means slightly older numbers. But if an update to this action changed the shape of the cards, the old cards won't fit the new layout: link buttons can look stretched, or cards can touch. Wait a few minutes and reload.

## `profile.json`

| Key | What it does |
|---|---|
| `name` | **Required.** Shown large on the intro card. |
| `role`, `location` | The line under your name. |
| `tagline` | A short monospace line under that, e.g. `"@handle · on GitHub since 2019"`. |
| `bio` | Wrapped to at most 3 lines. |
| `highlights` | Short tags at the bottom of the intro card. |
| `url` | Where the intro card links to. |
| `logo` | The panel on the right of the intro card:<ul><li>`initials` (default): your initials in LED dots</li><li>`photo`: your GitHub avatar</li><li>`dots`: the avatar in greyscale, seen through the LED dots</li></ul> |
| `initials` | Up to 3 letters or digits. Defaults to the first letters of your name ("Saransh Kumar" → SK). |
| `github` | GitHub username for the avatar and the GitHub cards. Defaults to the repository owner. |
| `accent` | The one accent color of every card: `mono` (default, black and white), `signal` (orange), `cobalt` (blue) or `mint` (green). |
| `font` | `inter` (default) embeds Inter and JetBrains Mono in every card, about 120 KB each, so cards look the same on every device. `system` uses each viewer's own fonts and keeps the cards small. |
| `timezone` | The timezone of the commit cards, e.g. `"Asia/Kolkata"`. GitHub reports commit times in UTC; they are shown in this timezone, else your WakaTime timezone (when the profile uses WakaTime), else UTC. |
| `links` | Buttons under the intro. Each has a `type` and a `url`, plus optional `label`, `sublabel` and `primary`.<ul><li>Types: `github`, `linkedin`, `x`, `mastodon`, `bluesky`, `email`, `website`, `blog`, `youtube`, `devto`, `medium`, `stackoverflow` and `other`.</li><li>For `email`, the URL can be a plain address.</li></ul> |
| `terminal` | A terminal window with `commands`, each a `command` and `output` lines, plus an optional `title`. See the tokens below. |
| `currently` | Rows of `{ "label": "Learning", "items": ["Rust"] }`. |
| `stack` | Groups of `{ "group": "Languages", "items": ["Go"] }`, drawn as tags with each tool's color. |
| `projects` | Featured projects, two per row: `name`, `description`, `url`, `badge` (e.g. a version) and `tags`. |
| `wakatime` | Options for the WakaTime cards:<ul><li>`cards`: which ones, in order</li><li>`languagesCount`: 1–12, default 6</li><li>`excludeLanguages`: e.g. `["Markdown", "JSON"]`</li><li>`showAiCost`: default `false`</li></ul> |
| `layout` | The order of the sections. See below. |

### Terminal tokens

These are filled in from WakaTime on every run:
- `{total_hours}`
- `{since}`
- `{week_total}`
- `{daily_average}`
- `{top_language}`
- `{top_editor}`

For example, `"coding for {total_hours} since {since}"` becomes "coding for 1,847 hrs since Oct 2024".

### Layout

The default is:

```json
"layout": ["intro", "links", "wakatime", "github", "terminal", "currently", "stack", "projects", "footer"]
```

- `wakatime` stands for the cards in `wakatime.cards`, which defaults to `overview`, `ai`, `languages`, `editors` and `daily`.
- `github` stands for `commit-clock`, `commit-days` and `contributions`.
- You can also list any of those cards on their own.
- Half-width cards (`overview`, `ai`, `languages`, `editors`, `commit-clock`, `commit-days` and projects) are paired in rows. Both cards in a row are drawn at the same height.
- Add your own markdown anywhere with `{ "markdown": "### Hello" }`.

### The WakaTime cards

| Card | Shows |
|---|---|
| `overview` | Total coding time since you joined WakaTime, plus this week's total, daily average and best day |
| `ai` | AI-written vs. hand-written lines, AI coding time, sessions, prompts and lines per model. The estimated cost is hidden unless `showAiCost` is on. |
| `languages` | Your top languages of the last 7 days |
| `editors` | Editors and operating systems of the last 7 days |
| `daily` | Coding time on each of the last 7 days |

Project names, machine names and dependencies are never shown.

### The GitHub cards

| Card | Shows |
|---|---|
| `commit-clock` | Your commits of the last 12 months by hour of the day: night owl or early bird, the peak hour, and the share in the morning, daytime, evening and night |
| `commit-days` | The same commits by weekday: your busiest day and how much you commit at weekends |
| `contributions` | Your contribution calendar of the last 12 months, with your total, best day and streaks |

- **Commits** are read from the default branch of every repository you committed to in the last 12 months, through GitHub's GraphQL API. The workflow's token sees public repositories only; see [step 3](#3-for-private-commits-add-a-github-token) for private ones.
- **Contributions** are the calendar from your GitHub profile. Private contributions are included when your profile is set to show them, or when the token can read those repositories.
- Commits in organizations that block the token (for example with single sign-on) are counted in the calendar but left out of the commit cards. The action's log says how many.

## Inputs

| Input | Default | Description |
|---|---|---|
| `wakatime-api-key` | _(none)_ | WakaTime OAuth token or secret API key. Needed only for WakaTime cards and terminal tokens. |
| `github-token` | the workflow's token | Token for the GitHub cards. Pass a classic personal access token with the `repo` scope to include private commits. |
| `config` | `profile.json` | Path of your profile config |
| `readme` | `README.md` | The README to write |
| `cards-dir` | `profile-cards` | Folder for the SVG cards. Cards the action no longer uses are deleted; other files are left alone. |
| `commit` | `true` | Commit and push the README and cards when they changed. Needs `permissions: contents: write`. |
| `commit-message` | `chore: update profile README` | Message for that commit |

## How it works

- **WakaTime data:** the `/users/current/all_time_since_today`, `/users/current/stats/last_7_days` and `/users/current/summaries` endpoints. Right after midnight WakaTime is often still recalculating stats, so the action retries for up to 50 seconds before using what it has.
- **GitHub data:** GitHub's GraphQL API. One query reads the contribution calendar and the repositories you committed to; then the commit times are read ten repositories per query, 100 commits at a time. A year of 1,500 commits takes about 8 queries.
- **Avatar:** with the `photo` or `dots` logo, the avatar is downloaded from GitHub and embedded in the card. An SVG shown as an image can't load anything else. If the download fails, the card shows your initials.
- **Animations:** plain SVG and CSS, with no JavaScript. Meters fill segment by segment, numbers scan in and terminal commands type out. Viewers who prefer reduced motion, and viewers that don't run animations, see the finished card.
- **Fonts:** Inter and JetBrains Mono (Latin letters) are embedded in each card as WOFF2, because an SVG shown as an image can't load fonts. Text is measured from the fonts' own metrics, so tags, buttons and wrapped lines always fit. Other scripts fall back to the system font. See [fonts/](fonts/README.md).
- **Links:** a link inside an SVG shown as an image can't be clicked, so each link button is its own SVG wrapped in a link in the README.
- **No build step:** the action runs its TypeScript source directly with Node 24 (type stripping). It has no runtime dependencies and nothing to install.

## Local development

Requires Node.js 22.18 or later and pnpm.

```sh
pnpm install
```

| Command | What it does |
|---|---|
| `pnpm dev` | Renders `examples/profile.json` with demo data to `output/` on every change. Open `output/preview.html` to see the README in light and dark. |
| `pnpm generate` | Renders `profile.json` with your real stats to `output/`, with `preview.html`. Add `--config <file>` to use another file. |
| `pnpm demo` | Regenerates `examples/README.md` and its cards |
| `pnpm fonts` | Downloads the embedded fonts again and remeasures them (see [fonts/](fonts/README.md)) |
| `pnpm typecheck` | Type-checks the code |
| `pnpm test` | Runs the tests |

`profile.json` at the root of this repository is git-ignored, so you can keep your own there for local runs. For real stats, also create a git-ignored `.env` file:

```sh
WAKATIME_API_KEY=waka_...
GITHUB_TOKEN=ghp_...
```

`GH_TOKEN` and `GITHUB_PAT` work too.

### Project structure

```
action.yml             GitHub Action definition
profile.schema.json    JSON schema for profile.json
src/
  main.ts              Entry point
  config.ts            Reads action inputs, environment variables and CLI flags
  profile.ts           Reads and validates profile.json
  readme.ts            Turns the layout into README blocks, markdown and the preview page
  generate.ts          Fetches WakaTime and GitHub data and writes the files
  wakatime.ts          Typed WakaTime API client
  github.ts            GitHub GraphQL client: contribution calendar and commit times; the avatar
  http.ts              fetch() with retries for network failures
  cards/               One renderer per card
  svg/                 Shared SVG building blocks, theme, colors, fonts and the LED dot font
  demo-data.ts         Made-up WakaTime and GitHub data for the examples and tests
fonts/                 Embedded fonts, their licenses and metrics
scripts/fonts.ts       Downloads and measures the fonts (pnpm fonts)
examples/              Example profile.json and the README generated from it (pnpm demo)
```

The **Test action** workflow (`.github/workflows/test-action.yml`) runs the action end to end with `examples/profile.json` and your real WakaTime and GitHub accounts, without committing. It uploads the result as a build artifact and needs a `WAKATIME_API_KEY` secret in this repository; a `GH_TOKEN` secret adds private commits.

## License

[MIT](LICENSE). The embedded fonts, Inter and JetBrains Mono, are under the [SIL Open Font License 1.1](fonts/README.md).
