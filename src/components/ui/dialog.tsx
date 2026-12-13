import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useEffect, useState, type PropsWithChildren, type ReactNode } from 'react'
import { Button } from './button'

interface DialogProps extends PropsWithChildren {
  title: string
  description: string
  close: () => void
  footer?: ReactNode
}

export function Dialog({ title, description, close, children, footer }: DialogProps) {
  const [opener] = useState(() => document.activeElement)
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport || !content) return
    const update = () => {
      const keyboardOffset = viewport.scale === 1 ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0
      content.style.setProperty('--sheet-offset', Math.round(keyboardOffset) + 'px')
      content.style.setProperty('--sheet-height', Math.round(viewport.height) + 'px')
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [content])
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) close() }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="dialog-overlay" />
        <DialogPrimitive.Content ref={setContent} className="dialog-content" onCloseAutoFocus={(event) => {
          if (opener instanceof HTMLElement && opener.isConnected) {
            event.preventDefault()
            opener.focus()
          }
        }}>
          <div className="dialog-header">
            <DialogPrimitive.Title>{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="关闭"><X size={19} /></Button>
            </DialogPrimitive.Close>
          </div>
          <div className="dialog-body">
            <DialogPrimitive.Description className="muted dialog-description">{description}</DialogPrimitive.Description>
            {children}
          </div>
          {footer && <div className="dialog-footer">{footer}</div>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
