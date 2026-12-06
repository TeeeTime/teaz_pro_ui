# teaz_pro_ui

Shared Vue 3 components and theme tokens for every Teaz app
(`@teeetime/teaz-pro-ui`). Started as the reusable parts of
`teaz_pro_portal`. House rules (sharp corners, Lucide icons, tokens only)
are in `teaz_pro/docs/STYLE_GUIDE.md`.

## Install

Distributed straight from GitHub, pinned to a tag:

```sh
npm install github:TeeeTime/teaz_pro_ui#v0.11.1
```

npm clones the repo and runs `prepare` (= `npm run build`), so `dist/` is
not committed. That needs `git` wherever `npm install` runs, e.g. in a
Docker build stage: `RUN apk add --no-cache git` on `node:*-alpine`.

## Use

```css
/* src/assets/main.css */
@import '@teeetime/teaz-pro-ui/themes.css'; /* color/shape tokens, required */
@import '@teeetime/teaz-pro-ui/base.css';   /* house reset + body styles, optional */
@import '@teeetime/teaz-pro-ui/controls.css'; /* .btn, .field, .label, .notice, ... */
```

```ts
// src/main.ts
import './assets/main.css'
import '@teeetime/teaz-pro-ui/style.css' // component styles
```

```vue
<script setup lang="ts">
import { TopBar, GridLayout, GridItem, AppTile, useTheme } from '@teeetime/teaz-pro-ui'

useTheme() // applies the saved/system theme to <html data-theme>
</script>

<template>
  <TopBar app-name="Inventory" home-url="https://portal.teaz.pro" user-name="Jane Doe" />
  <GridLayout :columns="4">
    <GridItem clickable aria-label="Docs">
      <AppTile icon="docs" name="Docs" compact />
    </GridItem>
  </GridLayout>
</template>
```

## Theme

One color scheme for every Teaz app in a browser: the **cookie
`teaz-theme`** on `Domain=teaz.pro`, read and written by every app and the
Keycloak login page. Locally it's host-only, which still spans all
`localhost` ports. The first `useTheme()` moves an app's old `localStorage`
copy into it. A tab picks up a change made in another app when it becomes
visible again. Each device has its own choice: there is no per-account copy.

Paint the right scheme before the app's JS loads, first thing in
`index.html`'s `<head>` (keep it in step with `useTheme.ts`):

```html
<script>
  // The Teaz color scheme before the first paint: see teaz_pro_ui's useTheme.ts.
  ;(function () {
    var m = document.cookie.match(/(?:^|; )teaz-theme=(light|dark|dark-blue)(?:;|$)/)
    var t = m && m[1]
    try {
      t = t || localStorage.getItem('teaz-theme')
    } catch (e) {}
    if (t !== 'light' && t !== 'dark' && t !== 'dark-blue') {
      t = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    }
    document.documentElement.setAttribute('data-theme', t)
  })()
</script>
```

## Contents

| Export | What |
| ------ | ---- |
| `GridLayout`, `GridItem` | Square-cell, container-query-driven grid, with an optional phone mode, tablet spans and an edit mode. Details: [`src/components/grid/README.md`](src/components/grid/README.md). |
| `useGridEditor`, `TileEditChrome`, `packDense` | Drag to move, drag to resize and keyboard editing for a dense-flow grid (iOS Control Center style); `packDense` predicts CSS dense placement in JS. |
| `Sheet` | Panel over the page: drawer from the right, bottom sheet on phones. |
| `controls.css` | Shared classes for plain markup: `.btn` (`--primary`, `--danger`, `--ghost`, `--small`, `--icon`, `--link`), `.field` (input, textarea, select; `--on-page` when it sits on the page background), `.label`, `.section-label`, `.hint`, `.form-row`, `.notice` (`--error`, `--working`), `.empty-state`, `.icon--spin`, `.visually-hidden`. Bigger targets and 16px fields on touch screens. |
| `Switch` | On/off switch with its label in the default slot, `v-model` boolean (a `role="switch"` checkbox underneath). |
| `SegmentedControl` | A few views or ranges side by side, `v-model` the value, `options` `{ value, label }[]`, `label` for screen readers. |
| `TopBar` | App header: `appName` (or slot) on the left, optional `homeUrl` home button, avatar menu with built-in theme cycling and optional `avatarUrl` picture, emits `select`. The default menu is Account / Sign out. |
| `Avatar`, `avatarUrl()`, `ACCOUNT_URL` | A user's profile picture with an initials fallback; `avatarUrl(id, size)` builds its URL at `account.teaz.pro` from the Keycloak user id. |
| `Icon` | `<Icon name="box" />`, name-based lookup over `@lucide/vue`. Add icons in `src/components/icons/Icon.vue`. |
| `AppTile`, `AgendaTile`, `StatSparklineTile`, `StatusListTile`, `ProgressListTile`, `SearchFieldTile` | Presentational tile contents for a `GridItem`. List tiles page through rows that don't fit. |
| `StatusListTile` `summary` | "4/5 operational" line for small tiles. |
| `NoAccessTile` | Stand-in when the user lacks an app's role; use in a non-clickable `GridItem`. |
| `useTheme()`, `THEMES`, `THEME_LABELS` | Shared theme state (`light` / `dark` / `dark-blue`), in the `teaz-theme` cookie shared by all Teaz apps. See [Theme](#theme). |
| `AppStat`, `AgendaEvent`, `ProgressRow`, `StatusRow`, `*Props` | Types. |
| `themes.css`, `base.css`, `style.css` | Tokens, base styles, compiled component styles. |

`src/styles/themes.css` is a copy of `teaz_pro/tokens/themes.css`. Change
the tokens there, copy the file here, then release a new version.

## Develop

```sh
npm install
npm run build       # dist/index.js, dist/style.css, dist/*.d.ts
npm run type-check
npm test            # vitest (packDense)
```

To try changes in an app before releasing, from the app's `frontend/`:
`npm install ../../teaz_pro_ui` (switch back to the GitHub spec afterwards).

## Release

1. Bump `version` in `package.json`, commit.
2. `git tag v<version> && git push --follow-tags`
3. In each app's `frontend/`: `npm install github:TeeeTime/teaz_pro_ui#v<version>`
   (a plain `npm install` after editing `package.json` keeps the old commit
   from the lock file).
