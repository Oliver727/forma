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
  const [offlineReady, setOfflineReady] = useState(() => navigator.serviceWorker?.controller?.state === 'activated')
  const [registrationFailed, setRegistrationFailed] = useState(false)
  const [updatedInAnotherTab, setUpdatedInAnotherTab] = useState(false)
  const registration = useRef<ServiceWorkerRegistration | undefined>(undefined)
  const initialController = useRef(navigator.serviceWorker?.controller)
  const {
    needRefresh: [needRefresh],
  } = useRegisterSW({
    onRegisteredSW: (_url, current) => { registration.current = current },
    onRegisterError: () => setRegistrationFailed(true),
    onNeedReload: () => { /* Reload after the confirmed worker takes control. */ },
  })

  async function checkForUpdate() {
    if (!navigator.onLine) throw new Error('当前处于离线状态。联网后可检查更新。')
    const current = registration.current
    if (!current) throw new Error('离线组件尚未就绪，请稍后再试。')
    await current.update()
  }

  async function updateServiceWorker() {
    const container = navigator.serviceWorker
    const waiting = registration.current?.waiting
    if (!waiting) {
      if (container?.controller && container.controller !== initialController.current) {
        window.location.reload()
        return
      }
      throw new Error('更新仍在准备，请稍后重试。')
    }
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        container.removeEventListener('controllerchange', onControllerChange)
        reject(new Error('更新等待超时，请稍后重试。'))
      }, 10000)
      function onControllerChange() {
        if (container.controller !== waiting) return
        window.clearTimeout(timer)
        container.removeEventListener('controllerchange', onControllerChange)
        resolve()
      }
      container.addEventListener('controllerchange', onControllerChange)
      waiting.postMessage({ type: 'SKIP_WAITING' })
    })
    window.location.reload()
  }

  useEffect(() => {
    const worker = navigator.serviceWorker
    let controller: ServiceWorker | null | undefined
    const reflectActivation = () => setOfflineReady(controller?.state === 'activated')
    const onControllerChange = () => {
      controller?.removeEventListener('statechange', reflectActivation)
      controller = worker?.controller
      controller?.addEventListener('statechange', reflectActivation)
      reflectActivation()
      if (!initialController.current) initialController.current = controller
      else if (controller && controller !== initialController.current) setUpdatedInAnotherTab(true)
    }
    worker?.addEventListener('controllerchange', onControllerChange)
    onControllerChange()
    return () => {
      controller?.removeEventListener('statechange', reflectActivation)
      worker?.removeEventListener('controllerchange', onControllerChange)
    }
  }, [])

  useEffect(() => {
    let lastCheck = Date.now()
    function refreshWhenVisible() {
      if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - lastCheck < 300000) return
      lastCheck = Date.now()
      void registration.current?.update().catch(() => undefined)
    }
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => document.removeEventListener('visibilitychange', refreshWhenVisible)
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

  return { install, installed, offlineReady, registrationFailed, needRefresh: needRefresh || updatedInAnotherTab,
    checkForUpdate, updateServiceWorker }
}
