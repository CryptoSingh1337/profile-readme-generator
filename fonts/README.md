# Fonts

The cards embed these fonts (with `"font": "inter"`, the default), so they look the same on every
device. An SVG shown as an image can't load fonts from anywhere else.

| Folder | Font | Files |
| --- | --- | --- |
| `inter/` | [Inter](https://github.com/rsms/inter) by Rasmus Andersson | `inter-latin-wght-normal.woff2`: variable weight 100–900, Latin subset |
| `jetbrains-mono/` | [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) by JetBrains | `jetbrains-mono-latin-wght-normal.woff2`: variable weight 100–800, Latin subset |

Both are licensed under the SIL Open Font License 1.1 (`OFL.txt` in each folder), which allows
bundling them in the cards. The WOFF2 files are the Latin subsets published by
[Fontsource](https://fontsource.org) (`@fontsource-variable/*` 5.3.1), unchanged.

`metrics.json` holds the advance width of every character, read from the static fonts of the same
release, so the generator can measure text exactly: tags, buttons and wrapped lines always fit.

To update, change `FONTSOURCE_VERSION` in `scripts/fonts.ts` and run `pnpm fonts`, then `pnpm demo`.
