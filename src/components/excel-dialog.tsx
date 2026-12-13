import { Download } from 'lucide-react'
import { useState } from 'react'
import { analysisRange } from '@/data/analysis'
import type { Data } from '@/data/database'
import { historyMarks } from '@/data/history'
import { localDay } from '@/data/schema'
import { text, useAction } from '@/lib/forms'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { Field, FormError } from './ui/fields'

export function ExcelDialog({ data, today, close }: { data: Data; today: string; close: () => void }) {
  const first = [...historyMarks(data).keys()].reduce((earliest, day) => day < earliest ? day : earliest, today)
  const [from, setFrom] = useState(analysisRange(30, today, first).from)
  const [to, setTo] = useState(today)
  const [saved, setSaved] = useState(false)
  const { pending, error, run } = useAction()
  return <Dialog title="导出 Excel" description="下载 .xlsx 工作簿。历史记录按日期筛选，当前周计划模板单独标注。" close={close}
    footer={<><Button variant="outline" onClick={close}>关闭</Button><Button form="excel-export" type="submit" disabled={pending}><Download size={17} />{pending ? '正在生成' : '下载 Excel'}</Button></>}>
    <form id="excel-export" className="record-form" onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      setSaved(false)
      void run(async () => {
        const range = { from: localDay.parse(text(form, 'from')), to: localDay.parse(text(form, 'to')) }
        if (range.from > range.to || range.to > today) throw new Error('请选择有效的起止日期。')
        const { downloadExcel } = await import('@/data/excel')
        await downloadExcel(range)
        setSaved(true)
      })
    }}>
      <div className="form-grid">
        <Field label="导出开始日期" name="from" type="date" max={today} value={from} onChange={(event) => setFrom(event.target.value)} required />
        <Field label="导出结束日期" name="to" type="date" max={today} value={to} onChange={(event) => setTo(event.target.value)} required />
      </div>
      <Button type="button" size="small" variant="outline" onClick={() => { setFrom(first); setTo(today) }}>全部已保存日期</Button>
      <FormError error={error} />
      {saved && <p className="field-hint" role="status">已生成包含六个工作表的工作簿。</p>}
    </form>
  </Dialog>
}
