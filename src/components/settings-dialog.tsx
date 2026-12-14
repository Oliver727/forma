import { useState } from 'react'
import { Download, FileUp } from 'lucide-react'
import { exportBackup, restoreBackup, validateBackup, type Backup } from '@/data/backup'
import { useAction } from '@/lib/forms'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { Field, FormError } from './ui/fields'

export function BackupDialog({ close }: { close: () => void }) {
  const [backup, setBackup] = useState<Backup>()
  const [status, setStatus] = useState('')
  const { pending, error, run } = useAction()
  return <Dialog title="数据备份与恢复" description="JSON 包含此设备上的计划、设置、历史和未完成会话。备份文件由你保管。" close={close}
    footer={backup && <><Button variant="outline" onClick={() => setBackup(undefined)}>取消恢复</Button><Button disabled={pending} onClick={() => {
      void run(async () => { await restoreBackup(backup); window.location.reload() })
    }}>确认覆盖本地数据</Button></>}>
    <div className="record-form">
      <Button variant="outline" disabled={pending} onClick={() => {
        void run(async () => { await exportBackup(); setStatus('已生成 JSON 备份文件。') })
      }}><Download size={17} />导出 JSON 备份</Button>
      <label className="backup-file"><FileUp size={18} /><span>选择 JSON 备份文件</span>
        <input type="file" accept=".json,application/json" aria-label="选择 JSON 备份文件" disabled={pending} onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          setBackup(undefined)
          setStatus('')
          if (!file) return
          void run(async () => {
            let value: unknown
            try { value = JSON.parse(await file.text()) } catch { throw new Error('无法读取 JSON，请选择有效的 Forma 备份文件。') }
            setBackup(validateBackup(value))
          })
        }} />
      </label>
      <FormError error={error} />
      {status && <p className="field-hint" role="status">{status}</p>}
      {backup && <div className="progress-offer" role="status"><strong>已通过格式验证</strong>
        <p>含 {backup.data.plans.length} 个训练计划、{backup.data.movements.length} 个动作和 {backup.data.challenges.length} 项挑战。</p>
        <p>含 {backup.data.sessions.length} 个训练会话、{backup.data.challengeLogs.length} 组挑战和 {backup.data.walks.length} 次有氧。确认后覆盖此设备上的 Forma 数据。</p>
      </div>}
    </div>
  </Dialog>
}

export function SettingsInfo({ mode, installed, offlineReady, needRefresh, registrationFailed, activeTraining, checkForUpdate, update, close }: {
  mode: 'install' | 'version'; installed: boolean; offlineReady: boolean; needRefresh: boolean; registrationFailed: boolean
  activeTraining: boolean; checkForUpdate: () => Promise<void>; update: () => Promise<void>; close: () => void
}) {
  const { pending, error, run } = useAction()
  const [checked, setChecked] = useState(false)
  if (mode === 'install') return <Dialog title="安装 Forma" description={installed ? 'Forma 已通过浏览器安装或正在独立模式运行。' : '使用支持安装的浏览器打开正式构建版。'} close={close}>
    {!installed && <dl className="detail-list install-list"><div><dt>iPhone</dt><dd>Safari 分享菜单 → 添加到主屏幕 → 作为网页 App 打开。</dd></div>
      <div><dt>Android</dt><dd>Chrome 菜单 → 安装应用或添加到主屏幕。</dd></div><div><dt>Windows 11</dt><dd>从 Edge 或 Chrome 的地址栏或浏览器菜单安装。</dd></div></dl>}
  </Dialog>
  const status = import.meta.env.DEV ? '当前为开发预览。可在生产构建预览中使用离线缓存。' : offlineReady ? '离线缓存已就绪。'
    : registrationFailed ? '离线缓存准备失败，请重新载入。' : '正在准备离线缓存。'
  return <Dialog title="版本与更新" description={'Forma v' + __APP_VERSION__ + ' · 个人训练管理'} close={() => { if (!pending) close() }}
    footer={needRefresh ? <>
      <Button variant="outline" disabled={pending} onClick={close}>稍后更新</Button>
      <Button disabled={pending} onClick={() => { void run(update) }}>{activeTraining ? '保存会话并更新' : '应用更新'}</Button>
    </> : !import.meta.env.DEV && <Button variant="outline" disabled={pending} onClick={() => {
      setChecked(false)
      void run(async () => { await checkForUpdate(); setChecked(true) })
    }}>检查更新</Button>}>
    <p className="dialog-text" role="status">{needRefresh ? (pending ? '正在准备重新载入…' : activeTraining
      ? '新版本已就绪。训练仍在进行，可稍后更新。确认后会先保存草稿，再重新打开当前页。'
      : '新版本已就绪。确认后重新载入此页。') : status}</p>
    {checked && !needRefresh && <p className="field-hint" role="status">已检查。下载完成后将在这里显示更新提示。</p>}
    <FormError error={error} />
    <Field label="本地数据库" readOnly value="Dexie / IndexedDB · v2" />
  </Dialog>
}
