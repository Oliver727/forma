import { Archive, Check, ChevronRight, Download, Dumbbell, HeartPulse, Info, Monitor, Moon, Mountain, Sheet, Sun } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Theme } from '@/data/schema'
import { themeLabels } from '@/lib/theme'

export type SettingsAction = 'install' | 'version' | 'backup' | 'walk-defaults' | 'excel'
const themeOptions = [{ id: 'light', icon: Sun }, { id: 'dark', icon: Moon }, { id: 'system', icon: Monitor }] as const

function SettingRow({ icon: Icon, title, detail, action, href }: { icon: LucideIcon; title: string; detail: string; action?: () => void; href?: string }) {
  const contents = <><span className="task-icon"><Icon size={18} /></span><span className="setting-label"><strong>{title}</strong><small>{detail}</small></span><ChevronRight size={16} className="muted" /></>
  return href ? <a href={href} className="setting-row">{contents}</a> : <button type="button" className="setting-row" onClick={action}>{contents}</button>
}

interface SettingsProps {
  theme: Theme
  setTheme: (theme: Theme) => void
  installed: boolean
  open: (action: SettingsAction) => void
}

export function Settings({ theme, setTheme, installed, open }: SettingsProps) {
  return (
    <div className="page-enter">
      <div className="page-heading"><div><h1>设置<span className="heading-period">.</span></h1><p>管理显示偏好，以及此设备上的 Forma 应用。</p></div></div>
      <div className="settings-grid">
        <section className="panel settings-panel">
          <div className="panel-top"><div><h2>外观</h2><p>主题偏好会保存在此设备。</p></div></div>
          <div className="theme-options" role="group" aria-label="应用主题">
            {themeOptions.map(({ id, icon: Icon }) => (
              <button type="button" key={id} aria-pressed={theme === id} onClick={() => setTheme(id)}>
                <span className={'theme-sample sample-' + id}><Icon size={23} />{theme === id && <span className="theme-active" aria-hidden="true"><Check size={14} /></span>}</span><span>{themeLabels[id]}</span>
              </button>
            ))}
          </div>
        </section>
        <section className="panel settings-panel">
          <div className="panel-top"><h2>训练与挑战</h2></div>
          <SettingRow icon={Dumbbell} title="训练计划" detail="编辑动作、训练目标与每周日期" href="#training" />
          <SettingRow icon={HeartPulse} title="每日挑战规则" detail="调整单组目标、阶段目标与间隔" href="#challenges" />
          <SettingRow icon={Mountain} title="坡度走计划" detail="调整常规、下肢与恢复日默认目标" action={() => open('walk-defaults')} />
        </section>
        <section className="panel settings-panel">
          <div className="panel-top"><h2>数据管理</h2></div>
          <SettingRow icon={Archive} title="数据备份与恢复" detail="导出完整 JSON 或验证并恢复" action={() => open('backup')} />
          <SettingRow icon={Sheet} title="导出 Excel" detail="按日期导出六张训练工作表" action={() => open('excel')} />
        </section>
        <section className="panel settings-panel">
          <div className="panel-top"><h2>应用</h2></div>
          <SettingRow icon={Download} title="安装 Forma" detail={installed ? '已从独立应用打开或完成安装' : '添加到桌面或主屏幕'} action={() => open('install')} />
          <SettingRow icon={Info} title="版本与更新" detail={'v' + __APP_VERSION__} action={() => open('version')} />
        </section>
      </div>
    </div>
  )
}

