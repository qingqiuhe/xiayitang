import { useEffect } from 'react'

export interface ToastMessage {
  id: number
  text: string
  tone?: 'info' | 'warn'
  actionLabel?: string
  onAction?: () => void
}

interface ToastProps {
  toast: ToastMessage | null
  onDismiss: () => void
}

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(onDismiss, toast.tone === 'warn' ? 6000 : 4000)
    return () => window.clearTimeout(timer)
  }, [toast, onDismiss])

  if (!toast) return null

  return (
    <div
      id="app-toast"
      role="status"
      aria-live="polite"
      className={`toast${toast.tone === 'warn' ? ' is-warn' : ''}`}
    >
      <span>{toast.text}</span>
      {toast.actionLabel && toast.onAction && (
        <button
          type="button"
          onClick={() => {
            toast.onAction?.()
            onDismiss()
          }}
        >
          {toast.actionLabel}
        </button>
      )}
      <button type="button" aria-label="关闭提示" onClick={onDismiss}>
        知道了
      </button>
    </div>
  )
}
