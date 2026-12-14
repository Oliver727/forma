import { useEffect, useRef, useState } from 'react'
import { preferences } from '@/data/database'
import type { Theme } from '@/data/schema'

export const themeLabels: Record<Theme, string> = { light: '浅色', dark: '深色', system: '跟随系统' }

export function useTheme() {
  const [theme, setCurrentTheme] = useState<Theme>('system')
  const [themeError, setThemeError] = useState(false)
  const changed = useRef(false)

  useEffect(() => {
    let active = true
    void preferences.getTheme().then((saved) => {
      if (active && saved && !changed.current) setCurrentTheme(saved)
    }).catch(() => undefined)
    return () => { active = false }
  }, [])

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    function apply() {
      const dark = theme === 'dark' || (theme === 'system' && media.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0e1014' : '#f4f5f7')
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])

  function setTheme(value: Theme) {
    changed.current = true
    // The visible selection must survive a reload as soon as it changes.
    void preferences.setTheme(value).then(() => {
      setCurrentTheme(value)
      setThemeError(false)
    }).catch(() => setThemeError(true))
  }

  return { theme, setTheme, themeError }
}

