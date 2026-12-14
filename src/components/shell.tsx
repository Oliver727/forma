import {
  Activity, ChartNoAxesCombined, ChevronRight, Database, Dumbbell, House,
  Monitor, Moon, Settings, Sun, Target,
} from 'lucide-react'
import { useEffect, useRef, type PropsWithChildren } from 'react'
import type { Theme } from '@/data/schema'
import type { Page } from '@/lib/navigation'
import { themeLabels } from '@/lib/theme'
import { Button } from './ui/button'

const navigation = [
  { id: 'today', title: '今日', icon: House },
  { id: 'training', title: '训练', icon: Dumbbell },
  { id: 'challenges', title: '挑战', icon: Target },
  { id: 'trends', title: '趋势', icon: ChartNoAxesCombined },
  { id: 'settings', title: '设置', icon: Settings },
] as const

const themeIcons = { light: Sun, dark: Moon, system: Monitor }
const nextTheme: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' }

interface ShellProps extends PropsWithChildren {
  page: Page
  theme: Theme
  setTheme: (theme: Theme) => void

  showUpdate: boolean
  update: () => void
}

function Brand() {
  return (
    <a className="brand" href="#today" aria-label="Forma 首页">
      <img src={import.meta.env.BASE_URL + 'icon-192.png'} alt="" width={39} height={39} />
      <span>Forma<span className="brand-period">.</span></span>
    </a>
  )
}

function Navigation({ page, mobile }: { page: Page; mobile?: boolean }) {
  return (
    <nav className={mobile ? 'mobile-nav' : 'side-nav'} aria-label={mobile ? '移动端主导航' : '主导航'}>
      {navigation.map(({ id, title, icon: Icon }) => (
        <a key={id} href={'#' + id} aria-current={page === id ? 'page' : undefined} onClick={(event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || window.location.hash !== '#' + id) return
          event.preventDefault()
          window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
        }}>
          <Icon size={19} strokeWidth={1.85} aria-hidden="true" />
          <span>{title}</span>
          {!mobile && page === id && <span className="nav-dot" />}
        </a>
      ))}
    </nav>
  )
}

export function Shell({ page, theme, setTheme, showUpdate, update, children }: ShellProps) {
  const ThemeIcon = themeIcons[theme]
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const viewport = window.visualViewport
    const container = body.current
    if (!viewport || !container) return
    const reflectKeyboard = () => {
      const open = viewport.scale === 1 && window.innerHeight - viewport.height > 120
      container.toggleAttribute('data-keyboard', open)
    }
    viewport.addEventListener('resize', reflectKeyboard)
    reflectKeyboard()
    return () => viewport.removeEventListener('resize', reflectKeyboard)
  }, [])
  return (
    <>
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault()
        document.getElementById('main-content')?.focus()
      }}>跳至主要内容</a>
      <aside className="sidebar">
        <div className="side-brand"><Brand /><span>个人训练日志</span></div>
        <Navigation page={page} />
        <div className="side-footer">
          <div className="local-status"><Database size={15} /><span>本地模式</span><i /></div>
          <span className="side-version">Forma v{__APP_VERSION__}</span>
        </div>
      </aside>
      <div className="app-body" ref={body}>
        <header className="topbar">
          <div className="desktop-crumb"><Activity size={16} /><span>训练空间</span><ChevronRight size={13} /><span>{navigation.find(({ id }) => page === id)?.title}</span></div>
          <div className="mobile-brand"><Brand /></div>
          <div className="top-actions">
            {showUpdate && <Button onClick={update} size="small">更新应用</Button>}
            <span className="local-badge"><Database size={14} />本地记录</span>
            <span className="top-divider" />
            <Button variant="outline" size="icon" className="theme-shortcut" onClick={() => setTheme(nextTheme[theme])} aria-label={'主题：' + themeLabels[theme] + '，切换到' + themeLabels[nextTheme[theme]]} title={'主题：' + themeLabels[theme]}><ThemeIcon size={17} /></Button>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="page-content">{children}</main>
      </div>
      <Navigation page={page} mobile />
    </>
  )
}


