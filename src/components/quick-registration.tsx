import { Check, Play, Plus, Undo2, X } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { deleteChallengeLog, type ChallengeReceipt } from '@/data/records'
import type { Challenge } from '@/data/schema'
import { useAction } from '@/lib/forms'
import { Button } from './ui/button'
import { FormError } from './ui/fields'

type Receipt = ChallengeReceipt & { name: string }
export type QuickChallenge = (id: string) => Promise<Receipt | undefined>

export function useQuickRegistration(register: QuickChallenge) {
  const { run, error, pending, setError } = useAction()
  const [receipt, setReceipt] = useState<Receipt>()
  const [message, setMessage] = useState('')
  return {
    pending, error, receipt, message,
    dismiss: () => { setReceipt(undefined); setMessage(''); setError('') },
    register: (id: string) => {
      void run(async () => {
        const saved = await register(id)
        if (saved) {
          setReceipt(saved)
          setMessage('已登记 ' + saved.name + ' 1 组')
        }
      })
    },
    undo: () => {
      if (!receipt) return
      void run(async () => {
        await deleteChallengeLog(receipt.id, receipt.wasResting)
        setReceipt(undefined)
        setMessage('已撤销 ' + receipt.name + ' 的登记')
      })
    },
  }
}

export function QuickFeedback({ entry }: { entry: ReturnType<typeof useQuickRegistration> }) {
  if (!entry.message && !entry.error) return null
  return createPortal(<div className="quick-feedback">
    {entry.error ? <FormError error={entry.error} /> : <p role="status"><Check size={17} />{entry.message}</p>}
    <div className="quick-feedback-actions">
      {entry.receipt && <Button variant="ghost" size="small" disabled={entry.pending} onClick={entry.undo}><Undo2 size={16} />撤销登记</Button>}
      <Button variant="ghost" size="icon" aria-label="关闭登记反馈" disabled={entry.pending} onClick={entry.dismiss}><X size={17} /></Button>
    </div>
  </div>, document.body)
}

export function QuickEntry({ item, entry, iconOnly }: {
  item: Challenge; entry: ReturnType<typeof useQuickRegistration>; iconOnly?: boolean
}) {
  const timed = item.unit === 'seconds'
  return <Button variant={iconOnly ? 'outline' : 'default'} size={iconOnly ? 'icon' : 'default'} className={iconOnly ? 'quick-entry' : ''}
    disabled={entry.pending} aria-label={item.name + (timed ? '快速开始计时' : '按目标登记一组')} title={iconOnly ? timed ? '开始计时' : '按目标登记 1 组' : undefined}
    onClick={() => entry.register(item.id)}>{timed ? <Play size={17} fill="currentColor" /> : iconOnly ? <Plus size={21} /> : <Check size={16} />}
    {!iconOnly && (timed ? '开始计时' : '按目标登记')}</Button>
}
