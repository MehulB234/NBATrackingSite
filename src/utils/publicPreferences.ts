import type { ThemePreference } from '../data/appData'

export const PUBLIC_THEME_STORAGE_KEY = 'courtside-iq:public-theme:v1'

export function loadPublicTheme(storage: Storage): ThemePreference {
  try {
    const saved = storage.getItem(PUBLIC_THEME_STORAGE_KEY)
    return saved === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function savePublicTheme(storage: Storage, theme: ThemePreference): void {
  storage.setItem(PUBLIC_THEME_STORAGE_KEY, theme)
}
