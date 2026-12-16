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

  if (!reference) return null
  const book = TEXTBOOKS[reference.book]

  return (
    <AppDialog
      open={open}
      title={reference.title}
      onClose={() => {
        setLinkOpened(false)
        onClose()
      }}
      id="reference-modal"
    >
      <div className="row" style={{ gap: 14, alignItems: 'center' }}>
        <span aria-hidden="true" className={`book-cover book-${book.code}`}>
          CASI<em>{book.code}</em>
        </span>
        <div>
          <strong style={{ display: 'block', fontSize: 15 }}>{book.fullTitle}</strong>
          <small style={{ display: 'block', marginTop: 2 }}>
            {book.edition} · 印刷页码第 {reference.pageLabel} 页
          </small>
          <small style={{ display: 'block' }}>{reference.chapter}</small>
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
        <>
          <div className="dialog-topic">原文来源</div>
          {isOnline ? (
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
                <small style={{ display: 'block', marginTop: 2 }}>
                  若浏览器未自动定位到第 {reference.pageNumber} 页，请按上方章节与印刷页码（第 {reference.pageLabel} 页）手动翻阅。
                </small>
              )}
            </div>
          ) : (
            <div className="callout-info" id="ref-offline-note">
              当前处于离线状态，无法打开外部在线链接。联网后可访问 {book.shortTitle} 第{' '}
              {reference.pageLabel} 页，或直接阅读上方摘要。
            </div>
          )}
        </>
      )}

      <p style={{ fontSize: 12, color: 'var(--quiet)', marginTop: 4 }}>
        {book.distributionNote}
      </p>
    </AppDialog>
  )
}
