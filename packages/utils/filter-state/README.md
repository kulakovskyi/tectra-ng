# Filter State

Filters of a list page that survive a reload and can be shared as a link: a signal of the filters, saved in local storage and, when asked, in the query string — only the values that differ from the initial ones. Back and forward restore the filters of that history entry. On the server and with blocked storage it falls back to memory, so nothing throws.

```ts
readonly filters = txFilterState({ key: 'orders-filters', initial: { search: '', status: [] as string[], page: 1 }, url: true });

readonly orders = httpResource(() => ({ url: '/api/orders', params: buildHttpParams(this.filters.value()) }));
```

```html
<input txInput [ngModel]="filters.value().search" (ngModelChange)="filters.patch({ search: $event, page: 1 })" />
<button txButton label="Reset" [disabled]="filters.isInitial()" (click)="filters.reset()"></button>
```

With `url: true` every change is a router navigation that only changes the query string. Add `provideTxScrolling()` from `@tectra-ng/utils/scrolling` next to `provideRouter` and keep `scrollPositionRestoration` at `'disabled'`: the router's `'enabled'` or `'top'` scrolls to the top on each of those navigations — on every page, sort or filter change — while `provideTxScrolling()` leaves the page in place, starts a new path at the top and restores the position on back and forward.

The query string belongs to the page that created the state: on another page it is left alone. When the router reuses that page for a new route param (`/items/a` → `/items/b`), the state follows it and writes and restores the query string of the new path.

Pages built on a base class keep their code: extend `TxUrlFilters<T>` (or `TxSaveFilters<T>` for storage only), set `localStorageKey` and `initialFilters()`, call `storeFilters()` / `getStoredFilters()`, override `applyUrlFilters()` to react to back and forward.

## Functions
| Name | Description |
|---|---|
| txFilterState({ key, initial, url?, storage? }) | Creates the state in an injection context; `url` (`false`) writes the query string, `storage` is `'local'` (default), `'session'`, `'memory'` or `false`. Start: URL → storage (merged over `initial`, so new keys get their defaults) → `initial` |
| injectStorage(kind?) | `localStorage` / `sessionStorage` when it works, a shared `TxMemoryStorage` on the server or when blocked |
| readJson(storage, key) / writeJson(storage, key, value) | JSON in a storage without throwing on broken data or a full quota |
| filtersToQueryParams(filters, initial) | Query params of the changed values, `null` for the rest (Angular removes them) |
| queryParamsToFilters(params, initial) | Filters from query params over `initial`, or `null` when the URL has none of their keys |
| encodeUrlFilterValue(value) / decodeUrlFilterValue(text) | Plain strings stay readable, everything else is JSON |

## Methods
| Name | Description |
|---|---|
| value | Signal of the current filters; keeps the same object while the values stay equal |
| isInitial | Signal: nothing differs from `initial` |
| changed | Signal: keys that differ from `initial` — for a "3 filters" badge |
| set(filters) | Replaces the filters and saves them; does nothing when every value equals the current one |
| patch(filters) | Changes some keys; does nothing when every patched value equals the current one, so a repeated patch never reloads a list |
| reset() | Back to `initial`; removes the stored copy and the query params |
