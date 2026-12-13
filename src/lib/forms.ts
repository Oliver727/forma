import { useRef, useState } from 'react'
import { ZodError } from 'zod'

export function errorMessage(error: unknown) {
  if (error instanceof ZodError) {
    const issue = error.issues[0]
    return '请检查登记值。' + (issue?.message && /[\u4e00-\u9fff]/.test(issue.message) ? ' ' + issue.message : '')
  }
  return error instanceof Error ? error.message : '本地保存失败，请重试。'
}

export function useAction() {
  const running = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function run(action: () => Promise<unknown>) {
    if (running.current) return
    running.current = true
    setPending(true)
    setError('')
    try {
      await action()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      running.current = false
      setPending(false)
    }
  }

  return { pending, error, run, setError }
}

export function num(form: FormData, key: string) {
  return Number(form.get(key))
}

export function optionalNum(form: FormData, key: string) {
  const value = form.get(key)
  return value === '' || value == null ? undefined : Number(value)
}

export function text(form: FormData, key: string) {
  return String(form.get(key) ?? '').trim()
}
