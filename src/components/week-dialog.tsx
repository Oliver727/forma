import { Check, ChevronLeft, ChevronRight, ClipboardCopy, Download, FileUp, Timer } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { Data } from '@/data/database'
import { applyWeek, exportWeek, maxWeekBytes, offsetDay, parseWeek, recommendedWeek, weekChanges, weekResults } from '@/data/weekly-plan'
import { useAction } from '@/lib/forms'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { FormError } from './ui/fields'

type Templates = Pick<Data, 'plans' | 'movements'>
type Preview = { before: Templates; after: Templates; changes: ReturnType<typeof weekChanges> }

export function WeekDialog({ data, monday, close, suggest }: {
  data: Data; monday: string; close: () => void; suggest: boolean
}) {
  const [page, setPage] = useState<'export' | 'import' | 'rest'>(suggest ? 'rest' : 'export')
  const [start, setStart] = useState(monday)
  const [include, setInclude] = useState(true)
  const [results, setResults] = useState<{ start: string; items: Awaited<ReturnType<typeof weekResults>> }>()
  const [input, setInput] = useState('')
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  const [saved, setSaved] = useState(false)
  const { run, error, pending, setError } = useAction()
  const [review, setReview] = useState<Preview>()
  const [recommendation] = useState(() => {
    const after = recommendedWeek(data)
    return { before: data, after, changes: weekChanges(data, after) }
  })
  const preview = page === 'rest' ? recommendation : review
  const items = results?.start === start ? results.items : undefined
  const text = useMemo(() => page === 'export' ? exportWeek(data, start, include ? items : undefined) : '',
    [data, start, page, include, items])
  const waiting = include && !items
  useEffect(() => {
    if (!include || page !== 'export') return
    let current = true
    void weekResults(start).then(items => {
      if (current) setResults({ start, items })
    }).catch(() => { if (current) setError('无法读取训练实绩，可以取消勾选后仅导出计划。') })
    return () => { current = false }
  }, [start, include, page, setError])

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'forma-week-' + start + '.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch { setManual(true) }
  }

  function read() {
    void run(async () => {
      const after = parseWeek(input, data)
      const changes = weekChanges(data, after)
      if (!changes.length) throw new Error('和当前计划相同，没有需要更新的内容。')
      setReview({ before: data, after, changes })
    })
  }

  function save() {
    if (!preview) return
    void run(async () => {
      await applyWeek(preview.before, preview.after)
      setSaved(true)
    })
  }

  if (saved) return <Dialog title="周计划已更新" description="新开始的训练将使用更新后的计划。历史记录与正在进行的训练保持原样。" close={close}
    footer={<Button onClick={close}><Check size={17} />完成</Button>} />

  const title = page === 'rest' ? '按动作调整休息' : preview ? '核对计划变化' : 'GPT 周计划'
  return <Dialog title={title} close={close}
    description={preview ? '确认后将更新每周循环模板，下一次开始训练时生效。历史记录和当前会话不变。' : '复制计划给 GPT，拿到调整后的 JSON，再导入查看变化。'}
    footer={preview ? <><Button variant="outline" disabled={pending} onClick={() => {
      if (page === 'rest') close()
      else { setReview(undefined); setError('') }
    }}>{page === 'rest' ? '取消' : '返回修改'}</Button>
      <Button disabled={pending || !preview.changes.length} onClick={save}>确认更新计划</Button></>
      : page === 'export' ? <><Button variant="outline" disabled={waiting} onClick={download}><Download size={16} />下载 JSON</Button>
        <Button disabled={waiting} onClick={() => { void copy() }}><ClipboardCopy size={16} />{copied ? '已复制' : '复制给 GPT'}</Button></>
        : <Button disabled={pending || !input.trim()} onClick={read}>预览变化</Button>}>
    <div className="week-tools">
      {!preview && <div className="segmented" role="group" aria-label="周计划工具">
        {(['export', 'import'] as const).map(tab => <button key={tab} aria-pressed={tab === page} onClick={() => {
          setPage(tab); setError(''); setCopied(false)
        }}>{tab === 'export' ? '导出周计划' : '导入新计划'}</button>)}
      </div>}
      {!preview && page === 'export' && <>
        <div className="week-period">
          <Button size="icon" variant="ghost" aria-label="上一周" onClick={() => { setStart(offsetDay(start, -7)); setCopied(false) }}><ChevronLeft size={19} /></Button>
          <div><strong>{start === monday ? '本周' : start === offsetDay(monday, -7) ? '上周' : '训练周'}</strong>
            <small>{start} 至 {offsetDay(start, 6)}</small></div>
          <Button size="icon" variant="ghost" aria-label="下一周" disabled={start >= monday} onClick={() => { setStart(offsetDay(start, 7)); setCopied(false) }}><ChevronRight size={19} /></Button>
        </div>
        <div className="week-summary">
          <strong>当前循环模板</strong>
          <span>{data.plans.length} 个计划 · {data.plans.reduce((n, p) => n + p.exercises.length, 0)} 项动作</span>
          <p>包含训练日、组次、重量、左右侧、超级组、休息秒数、计划备注和 GPT 调整说明。</p>
          <label><input type="checkbox" checked={include} onChange={event => { setInclude(event.target.checked); setCopied(false); setError('') }} />
            附上所选周实绩{include && items && ' · ' + items.length + ' 次已完成训练'}</label>
          <p>实绩仅含所选周的动作与逐组数据，包括 RIR。不会导出训练日志备注或整库备份。</p>
        </div>
        {manual && <label className="field"><span>无法自动复制，请全选下方内容复制</span><textarea readOnly value={text} onFocus={e => e.target.select()} /></label>}
        <p>只在本机生成文件，你可以自行选择是否发给 GPT。导入前先核对动作和休息时间。</p>
      </>}
      {!preview && page === 'import' && <>
        <label className="week-file"><FileUp size={18} />选择周计划 JSON 文件
          <input type="file" aria-label="选择周计划 JSON 文件" accept=".json,application/json,text/plain" onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file) return
            setInput('')
            void run(async () => {
              if (file.size > maxWeekBytes) throw new Error('文件不能超过 2 MB。')
              setInput(await file.text())
            })
          }} /></label>
        <label className="field"><span>或粘贴 GPT 返回的 JSON</span>
          <textarea value={input} disabled={pending} spellCheck={false} autoCorrect="off" autoCapitalize="off"
            placeholder={'{ "format": "forma-week", "version": 1, … }'} onChange={event => { setInput(event.target.value); setError('') }} /></label>
        <p>同一计划的动作列表会整体替换。未列出的计划保持不变。实绩只供 GPT 参考，不会写入训练记录。</p>
      </>}
      {preview && <>
        {page === 'rest' && <p><Timer size={16} /> 建议起点为引体向上 180 秒、深蹲和单腿硬拉 150 秒、其他复合动作 120 秒、辅助和核心动作 60–90 秒。仅调整内置动作，按下方差异更新。</p>}
        <strong>{preview.changes.length ? preview.changes.length + ' 个计划有变化' : '已采用建议时长'}</strong>
        {preview.changes.map(({ plan, changes }) => <section className="week-diff" key={plan.id}>
          <h3>{plan.name}</h3>
          {changes.map((edit, index) => <div key={index}>
            <b>{edit.restOnly ? '休息' : !edit.old ? '新增' : !edit.next ? '移除' : '调整'}</b>
            <div>{edit.restOnly}{edit.old && <del>{edit.old}</del>}{edit.next && <span>{edit.next}</span>}</div>
          </div>)}
        </section>)}
      </>}
      <FormError error={error} />
    </div>
  </Dialog>
}
