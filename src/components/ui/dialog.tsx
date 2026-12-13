import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useState, type PropsWithChildren, type ReactNode } from 'react'
import { Button } from './button'

interface DialogProps extends PropsWithChildren {
  title: string
  description: string
  close: () => void
  footer?: ReactNode
}

export function Dialog({ title, description, close, children, footer }: DialogProps) {
  const [opener] = useState(() => document.activeElement)
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) close() }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="dialog-overlay" />
        <DialogPrimitive.Content className="dialog-content" onCloseAutoFocus={(event) => {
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
          <DialogPrimitive.Description className="muted dialog-description">{description}</DialogPrimitive.Description>
          {children}
          {footer && <div className="dialog-footer">{footer}</div>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
