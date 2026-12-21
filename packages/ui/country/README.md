# Country

A country as a flag and its name. The name comes from `Intl.DisplayNames` in the current tectra locale, so it follows `setLocale`. Unknown values are shown as plain text. Also exports the ISO 3166-1 code list (`TX_COUNTRY_CODES`), the region codes (`TX_REGION_CODES`), `countryName`, `countryEmoji` and `isCountryCode`.

Flags are emoji by default — no assets to load. To draw them as images, provide a resolver once. The tectra flag set, loaded flag by flag on demand:

```ts
import { loadTxFlag } from '@tectra-ng/flags';

provideTxFlags(txFlagImages(loadTxFlag))
```

Other sources:

```ts
provideTxFlags(txFlagImages((code, shape) => `/assets/flags/${shape}/${code}.svg`)) // your own images; the function may return a Promise
provideTxFlags(txFlagIcons)                                                        // CSS classes fi fi-ua (+ fis for circles) of a flag stylesheet you include
```

While an async flag loads, its box is already there (the `loading-background` token), so the row does not move; a missing flag falls back to the emoji.

## Inputs
| Name | Description |
|---|---|
| country | ISO 3166-1 alpha-2 code, any case (`ua`, `PL`); other text is shown as it is |
| name | Own name instead of the localized one |
| showName | Shows the name next to the flag (on by default); without it the flag is an image named by the country |
| size | `small` (follows the text, 1em), `medium` (17.5px), `large` (28px) |
| shape | `rectangle` or `circle` (image and class flags) |
| dt | Design tokens of this instance (`country`) |
| pt | Classes and styles of the parts: `root`, `flag`, `name` |
| ptOptions | How `pt` merges with the global pass-through |
| unstyled | Removes the tectra styles |

## Constants
| Name | Description |
|---|---|
| TX_COUNTRY_CODES | ISO 3166-1 alpha-2 codes of every country, plus `XK` (Kosovo) |
| TX_REGION_CODES | Codes with a name and a flag that are not countries: `EU` (European Union), `UN` (United Nations); add them with `[...TX_COUNTRY_CODES, ...TX_REGION_CODES]` |

## Functions
| Name | Description |
|---|---|
| countryName(code, locale) | Localized name (`PL` → `Poland`); other text comes back as it is; a locale `Intl` does not accept falls back to `en-US` |
| countryEmoji(code) | Emoji flag of a two-letter code, an empty string otherwise |
| isCountryCode(code) | Whether the text is two letters, as a country code looks |

## Accessibility

With the name shown the flag is decorative and hidden; a flag on its own becomes an `img` named after the country, so it is never silent.
