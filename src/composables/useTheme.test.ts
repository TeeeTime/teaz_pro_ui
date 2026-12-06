import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readThemeCookie, resetThemeForTests, themeCookie, useTheme } from './useTheme'

/*
 * A minimal browser: one cookie jar (name=value only, like document.cookie
 * reads), localStorage, prefers-color-scheme and tab visibility.
 */
let jar: Map<string, string>
let lastCookieWrite: string
let storage: Map<string, string>
let prefersDark: boolean
let visibility: 'visible' | 'hidden'
let listeners: Map<string, () => void>

function browser(hostname: string) {
  vi.stubGlobal('location', { hostname, protocol: hostname === 'localhost' ? 'http:' : 'https:' })
  vi.stubGlobal('document', {
    documentElement: { dataset: {} as Record<string, string> },
    get cookie() {
      return [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
    },
    set cookie(value: string) {
      lastCookieWrite = value
      const [pair] = value.split(';')
      const [k, v] = pair!.split('=')
      jar.set(k!, v!)
    },
    get visibilityState() {
      return visibility
    },
    addEventListener: (type: string, fn: () => void) => listeners.set(type, fn),
    removeEventListener: (type: string) => listeners.delete(type),
  })
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
    removeItem: (k: string) => storage.delete(k),
  })
  vi.stubGlobal('window', { matchMedia: () => ({ matches: prefersDark }) })
}

const html = () => (document.documentElement.dataset as Record<string, string>).theme

beforeEach(() => {
  jar = new Map()
  lastCookieWrite = ''
  storage = new Map()
  prefersDark = false
  visibility = 'visible'
  listeners = new Map()
})

afterEach(() => {
  resetThemeForTests()
  vi.unstubAllGlobals()
})

describe('cookie', () => {
  it('is shared with every teaz.pro app, host-only elsewhere', () => {
    browser('study.teaz.pro')
    expect(themeCookie('dark')).toBe('teaz-theme=dark; Path=/; Max-Age=31536000; SameSite=Lax; Domain=teaz.pro; Secure')
    expect(themeCookie('dark', 'teaz.pro')).toContain('Domain=teaz.pro')
    expect(themeCookie('dark', 'teaz.pro.evil.example')).not.toContain('Domain')
    expect(themeCookie('dark', 'notteaz.pro')).not.toContain('Domain')
    browser('localhost')
    expect(themeCookie('light')).toBe('teaz-theme=light; Path=/; Max-Age=31536000; SameSite=Lax')
  })

  it('reads only known themes', () => {
    expect(readThemeCookie('a=1; teaz-theme=dark-blue; b=2')).toBe('dark-blue')
    expect(readThemeCookie('teaz-theme=pink')).toBeNull()
    expect(readThemeCookie('')).toBeNull()
  })
})

describe('first theme on a page', () => {
  it('comes from the cookie', () => {
    browser('portal.teaz.pro')
    jar.set('teaz-theme', 'dark-blue')
    expect(useTheme().theme.value).toBe('dark-blue')
    expect(html()).toBe('dark-blue')
  })

  it('migrates the old per-app copy once, and removes it', () => {
    browser('portal.teaz.pro')
    storage.set('teaz-theme', 'dark')
    expect(useTheme().theme.value).toBe('dark')
    expect(jar.get('teaz-theme')).toBe('dark')
    expect(lastCookieWrite).toContain('Domain=teaz.pro')
    expect(storage.has('teaz-theme')).toBe(false)
  })

  it('prefers the cookie over an old copy, and still removes the copy', () => {
    browser('portal.teaz.pro')
    jar.set('teaz-theme', 'light')
    storage.set('teaz-theme', 'dark')
    expect(useTheme().theme.value).toBe('light')
    expect(storage.has('teaz-theme')).toBe(false)
  })

  it('falls back to the system preference', () => {
    browser('portal.teaz.pro')
    prefersDark = true
    expect(useTheme().theme.value).toBe('dark')
  })
})

describe('changes', () => {
  it('are written to the shared cookie', () => {
    browser('portal.teaz.pro')
    useTheme().setTheme('dark-blue')
    expect(jar.get('teaz-theme')).toBe('dark-blue')
    expect(html()).toBe('dark-blue')
  })

  it('made in another app show when this tab is visible again', () => {
    browser('portal.teaz.pro')
    jar.set('teaz-theme', 'light')
    const { theme } = useTheme()

    jar.set('teaz-theme', 'dark') // switched in study meanwhile
    visibility = 'hidden'
    listeners.get('visibilitychange')!()
    expect(theme.value).toBe('light')

    visibility = 'visible'
    listeners.get('visibilitychange')!()
    expect(theme.value).toBe('dark')
    expect(html()).toBe('dark')
  })
})
