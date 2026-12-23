import { useState } from 'react'
import { TEXTBOOKS } from '../data/textbooks.ts'
import type { LessonReference } from '../types/domain.ts'
import { AppDialog } from './AppDialog.tsx'
import { Icon } from './Icons.tsx'

interface ReferenceModalProps {
  open: boolean
  reference: LessonReference | null
  isOnline: boolean
  onClose: () => void
}

export function ReferenceModal({
  open,
  reference,
  isOnline,
  onClose,
}: ReferenceModalProps) {
  const [linkOpened, setLinkOpened] = useState(false)
  const book = reference ? TEXTBOOKS[reference.book] : null

  return (
    <AppDialog
      open={open && Boolean(reference && book)}
      title={reference?.title ?? ''}
      onClose={() => {
        setLinkOpened(false)
        onClose()
      }}
      id="reference-modal"
    >
      {open && reference && book && (
        <>
          <div className="row gap-md">
            <span aria-hidden="true" className={`book-cover book-${book.code}`}>
              CASI<em>{book.code}</em>
            </span>
            <div>
              <strong className="dialog-summary-strong">{book.fullTitle}</strong>
              <small className="block mt-xs">
                {book.edition} · 印刷页码第 {reference.pageLabel} 页
              </small>
              <small className="block">{reference.chapter}</small>
            </div>
          </div>

          <div className="dialog-topic mono">{reference.englishTerm}</div>
          <p>{reference.summary}</p>

          <div className="dialog-topic">放到这一趟</div>
          <p>{reference.application}</p>

          {reference.authorCueNote && (
            <div className="callout-warn">{reference.authorCueNote}</div>
          )}

          {reference.onlineUrl && (
            isOnline ? (
              <div>
                <a
                  href={reference.onlineUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  id="ref-online-link"
                  className="link-btn"
                  onClick={() => setLinkOpened(true)}
                >
                  <span>在 CASI 官网查阅第 {reference.pageNumber} 页</span>
                  <Icon name="external" />
                </a>
                {linkOpened && (
                  <small className="block mt-xs">
                    若未自动定位到第 {reference.pageNumber} 页，请按印刷页码第 {reference.pageLabel} 页翻阅。
                  </small>
                )}
              </div>
            ) : (
              <div className="callout-info" id="ref-offline-note">
                当前离线，联网后可查阅 {book.shortTitle} 第 {reference.pageLabel} 页。
              </div>
            )
          )}

          <p className="dialog-foot-note">{book.distributionNote}</p>
        </>
      )}
    </AppDialog>
  )
}
