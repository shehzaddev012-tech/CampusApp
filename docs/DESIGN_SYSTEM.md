# IAC Campus design system

The single source of truth is `src/theme/tokens.ts`. Screens use tokens, never raw colours.

The identity comes from the official site, iac.edu.pk: the page, navigation and footer are IAC Navy
(`rgb(18,18,59)`), links and highlights are IAC Orange (`#FF6600`), light sections are `#F8F9FA`, and
the type is Roboto / Helvetica Neue Heavy. Corners are sharp.

| token | light | dark | use |
|---|---|---|---|
| background | `#F8F9FA` | `#0A0A28` | page |
| surface | `#FFFFFF` | `#12123B` (IAC Navy) | cards, inputs |
| surfaceAlt | `#ECEDF4` | `#1C1C50` | chips, quiet fills |
| text | `#12123B` (IAC Navy) | `#F5F5F8` | primary text |
| textSecondary | `#5B5D7A` | `#A9ABC9` | secondary text |
| primary | `#FF6600` (IAC Orange) | same | main actions, active states |
| onPrimary | `#12123B` | `#12123B` | text on orange (5.4:1; white on orange is only 3:1) |
| inverse | `#12123B` | `#05051A` | dark feature cards |

Category colours (muted, so they sit beside navy and orange): Tech sky `#6FA8E8`, Sports coral
`#EE5A45`, Cultural lavender `#A58AE6`, Career yellow `#F5B83D`, Social orange.

Type: Roboto 400 / 500 / 700 / 900 (Black stands in for Helvetica Neue Heavy). Radius: 4 / 6 / 8 / 8 / 12,
`pill` only for avatars and dots. Control sizes live in `sizes` (buttons 36 / 44 / 52, field 52).

Logo: the white seal tile (`UniversityLogo`) everywhere small; the official lockup from the site
(`src/assets/iac-logo-white.png`) on the sign-in hero.
