import { readonly, ref } from 'vue'

export const THEMES = ['light', 'dark', 'dark-blue'] as const
export type ThemeName = (typeof THEMES)[number]

export const THEME_LABELS: Record<ThemeName, string> = {
  light: 'Light',
  dark: 'Dark',
  'dark-blue': 'Dark Blue',
}

/*
 * The theme lives in a cookie on the parent domain (teaz.pro), so every app
 * and the Keycloak login page share it in this browser, readable before the
 * first paint. Locally (localhost) it's host-only, which still spans all dev
 * ports.
 *
 * The Keycloak login theme (teaz_pro/keycloak-themes/teaz/login/resources/js/theme.js)
 * and the <head> snippet in each app's index.html (see README) read the same
 * cookie: keep the name and attributes in step.
 */
export const THEME_COOKIE = 'teaz-theme'
/** Before the cookie, each app kept its own copy here; read once to migrate. */
const LEGACY_STORAGE_KEY = 'teaz-theme'
const PARENT_DOMAIN = 'teaz.pro'
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365

export function isThemeName(value: unknown): value is ThemeName {
  return THEMES.includes(value as ThemeName)
}

/** On teaz.pro and its subdomains, the cookie is shared by all of them. */
function onTeazDomain(hostname: string): boolean {
  return hostname === PARENT_DOMAIN || hostname.endsWith(`.${PARENT_DOMAIN}`)
}

export function readThemeCookie(cookie: string = document.cookie): ThemeName | null {
  for (const part of cookie.split(';')) {
    const [name, value] = part.trim().split('=')
    if (name === THEME_COOKIE && isThemeName(value)) return value
  }
  return null
}

export function themeCookie(theme: ThemeName, hostname: string = location.hostname): string {
  const domain = onTeazDomain(hostname) ? `; Domain=${PARENT_DOMAIN}` : ''
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  return `${THEME_COOKIE}=${theme}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${domain}${secure}`
}

function readLegacy(): ThemeName | null {
  try {
    const stored = localStorage.getItem(LEGACY_STORAGE_KEY)
    localStorage.removeItem(LEGACY_STORAGE_KEY)
    return isThemeName(stored) ? stored : null
  } catch {
    return null
  }
}

function resolveInitialTheme(): ThemeName {
  const fromCookie = readThemeCookie()
  // Read either way, so the old copy is gone and can't come back once the cookie expires.
  const legacy = readLegacy()
  if (fromCookie) return fromCookie
  if (legacy) return legacy
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const activeTheme = ref<ThemeName>('light')
let initialized = false

function applyTheme(theme: ThemeName) {
  document.documentElement.dataset.theme = theme
  document.cookie = themeCookie(theme)
  activeTheme.value = theme
}

/** Another app may have changed the cookie meanwhile: pick that up when this tab is shown again. */
function onVisible() {
  if (document.visibilityState !== 'visible') return
  const shared = readThemeCookie()
  if (shared && shared !== activeTheme.value) {
    document.documentElement.dataset.theme = shared
    activeTheme.value = shared
  }
}

/**
 * Shared theme state: every call site reads/writes the same active theme,
 * applied to <html data-theme="..."> for themes.css to pick up.
 */
export function useTheme() {
  if (!initialized) {
    initialized = true
    applyTheme(resolveInitialTheme())
    document.addEventListener('visibilitychange', onVisible)
  }

  function setTheme(theme: ThemeName) {
    applyTheme(theme)
  }

  function cycleTheme() {
    const currentIndex = THEMES.indexOf(activeTheme.value)
    const next = THEMES[(currentIndex + 1) % THEMES.length] ?? THEMES[0]
    setTheme(next)
  }

  return {
    theme: readonly(activeTheme),
    themes: THEMES,
    themeLabels: THEME_LABELS,
    setTheme,
    cycleTheme,
  }
}

/** Test hook: back to a fresh page load. */
export function resetThemeForTests() {
  if (initialized) document.removeEventListener('visibilitychange', onVisible)
  initialized = false
  activeTheme.value = 'light'
}
