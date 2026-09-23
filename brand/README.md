# CoreLearn brand assets

Logo direction C, "Learning Path": six dots that grow along a C and end in reward gold.
The wordmark is Figtree Bold, converted to outlines, so no font install is needed.

## Colors

| Name        | Hex     | Use                                     |
| ----------- | ------- | --------------------------------------- |
| Leaf green  | #7BC043 | Path dots, brand fills                  |
| Reward gold | #F2B33D | The final dot on light and dark grounds |
| Ink         | #1A2014 | Wordmark on light grounds               |
| Deep ink    | #14200B | Wordmark and final dot on brand green   |
| Near-white  | #FCFDFA | Dots and wordmark on green or dark      |

The final dot is gold on light and dark backgrounds, and deep ink on brand green, where gold disappears.

## Which file where

| File                              | Use                                                          |
| --------------------------------- | ------------------------------------------------------------ |
| `svg/corelearn-logo.svg`          | Main horizontal logo on light backgrounds                    |
| `svg/corelearn-logo-on-dark.svg`  | On dark backgrounds                                          |
| `svg/corelearn-logo-on-green.svg` | On brand green                                               |
| `svg/corelearn-logo-stacked.svg`  | Square spaces: social avatars, auth screens                  |
| `svg/corelearn-logo-mono-*.svg`   | One-color print, embossing, watermarks                       |
| `svg/corelearn-mark.svg`          | Mark alone, 40 px and up                                     |
| `svg/corelearn-mark-small.svg`    | Mark alone, below 40 px (4 larger dots stay readable)        |
| `svg/corelearn-app-icon.svg`      | App stores and PWA (full-bleed; platforms round the corners) |
| `svg/corelearn-app-icon-ink.svg`  | Alternate app icon on ink                                    |
| `png/`                            | Raster versions for email, docs and slides                   |

## Next.js drop-in (`nextjs/`)

Copy into both `apps/webapp/src/app/` and `apps/web/src/app/`:

- `favicon.ico` (16, 32, 48 px), `icon.svg`, `apple-icon.png` (180 px): picked up automatically by the App Router.

Copy into each app's `public/` for the web app manifest:

- `icon-192.png`, `icon-512.png`

Put the SVG logos in `packages/ui/src/assets/brand/` so both apps share them.
