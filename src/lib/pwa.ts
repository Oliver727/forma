import { useEffect, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function usePwa() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(isStandalone)
  const [controlled, setControlled] = useState(() => Boolean(navigator.serviceWorker?.controller))
  const [registrationFailed, setRegistrationFailed] = useState(false)
  const applyPending = useRef(false)
  const {
    offlineReady: [offlineReady],
    needRefresh: [needRefresh],
  } = useRegisterSW({
    onRegisterError: () => setRegistrationFailed(true),
    onNeedReload: () => { /* Reload after the confirmed worker takes control. */ },
  })

  async function updateServiceWorker() {
    if (applyPending.current) return
    const container = navigator.serviceWorker
    const waiting = (await container?.getRegistration())?.waiting
    if (!waiting) { window.location.reload(); return }
    applyPending.current = true
    function onControllerChange() {
      if (container.controller === waiting) window.location.reload()
    }
    container.addEventListener('controllerchange', onControllerChange)
    waiting.postMessage({ type: 'SKIP_WAITING' })
    window.setTimeout(() => {
      container.removeEventListener('controllerchange', onControllerChange)
      applyPending.current = false
    }, 10000)
  }

  useEffect(() => {
    const worker = navigator.serviceWorker
    const onControllerChange = () => setControlled(Boolean(worker?.controller))
    worker?.addEventListener('controllerchange', onControllerChange)
    return () => worker?.removeEventListener('controllerchange', onControllerChange)
  }, [])

  useEffect(() => {
    const capture = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as InstallPromptEvent)
    }
    const markInstalled = () => {
      setInstalled(true)
      setInstallPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('appinstalled', markInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', capture)
      window.removeEventListener('appinstalled', markInstalled)
    }
  }, [])

  async function install() {
    if (!installPrompt) return false
    setInstallPrompt(null)
    try {
      await installPrompt.prompt()
      if ((await installPrompt.userChoice).outcome === 'accepted') setInstalled(true)
      return true
    } catch {
      return false
    }
  }

  return { install, installed, offlineReady: offlineReady || controlled, registrationFailed, needRefresh, updateServiceWorker }
}
