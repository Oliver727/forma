import { useEffect, useState } from 'react'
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
  const {
    offlineReady: [offlineReady],
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({ onRegisterError: () => setRegistrationFailed(true) })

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
