import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Icon } from './Icons.tsx'

interface AppDialogProps {
  open: boolean
  title: string
  onClose: () => void
  wide?: boolean
  id?: string
  children: ReactNode
}

export function AppDialog({ open, title, onClose, wide = false, id, children }: AppDialogProps) {
  const ref = useRef<HTMLDialogElement | null>(null)
  const titleId = useId()
  const openerRef = useRef<HTMLElement | null>(null)
  const scrollYRef = useRef<number>(0)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return

    if (open) {
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      scrollYRef.current = window.scrollY
      if (!dialog.open) {
        dialog.showModal()
      }
      dialog.scrollTop = 0
    } else if (dialog.open) {
      dialog.close()
      // Restore opener focus without jumping scroll position
      const opener = openerRef.current
      if (opener && opener.isConnected) {
        try {
          opener.focus({ preventScroll: true })
        } catch {
          opener.focus()
        }
      }
      if (Math.abs(window.scrollY - scrollYRef.current) > 4) {
        window.scrollTo({ top: scrollYRef.current, behavior: 'instant' as ScrollBehavior })
      }
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      id={id}
      className={`app-dialog${wide ? ' is-wide' : ''}`}
      aria-labelledby={open ? titleId : undefined}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        const dialog = ref.current
        if (!dialog || e.target !== dialog) return
        const rect = dialog.getBoundingClientRect()
        const outside =
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        if (outside) onClose()
      }}
    >
      {open && (
        <>
          <div className="dialog-head">
            <h2 id={titleId}>{title}</h2>
            <button
              type="button"
              className="dismiss-btn"
              aria-label="关闭弹窗"
              onClick={onClose}
            >
              <Icon name="close" />
            </button>
          </div>
          <div className="dialog-body">{children}</div>
        </>
      )}
    </dialog>
  )
}
