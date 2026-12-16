import { useRef, useState } from 'react'
import { TEXTBOOKS } from '../data/textbooks.ts'
import type { LessonReference, TextbookCode } from '../types/domain.ts'
import { AppDialog } from './AppDialog.tsx'
import { Icon } from './Icons.tsx'

interface ReferenceModalProps {
  open: boolean
  reference: LessonReference | null
  isOnline: boolean
  localPdfUrls: Partial<Record<TextbookCode, { url: string; filename: string }>>
  onSelectLocalPdf: (code: TextbookCode, file: File) => void
  onClose: () => void
}

export function ReferenceModal({
  open,
  reference,
  isOnline,
  localPdfUrls,
  onSelectLocalPdf,
  onClose,
}: ReferenceModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [linkWarning, setLinkWarning] = useState(false)

  if (!reference) return null
  const book = TEXTBOOKS[reference.book]
  const localPdf = localPdfUrls[reference.book]

  return (
    <AppDialog
      open={open}
      title={reference.title}
      onClose={() => {
        setLinkWarning(false)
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

      <div className="dialog-topic">查阅原文</div>
      <div className="stack-sm">
        {reference.onlineUrl && (
          <div>
            {isOnline ? (
              <a
                href={reference.onlineUrl}
                target="_blank"
                rel="noopener noreferrer"
                id="ref-online-link"
                className="link-btn"
                onClick={() => setLinkWarning(true)}
              >
                <span>在线查阅第 {reference.pageNumber} 页</span>
                <Icon name="external" />
              </a>
            ) : (
              <div className="callout-info" id="ref-offline-note">
                当前处于离线状态，无法打开在线 PDF 链接。联网后可访问 {book.shortTitle} 第{' '}
                {reference.pageLabel} 页，或直接阅读上方摘要。
              </div>
            )}
            {linkWarning && isOnline && (
              <small style={{ display: 'block', marginTop: 2 }}>
                若外部链接无法打开或浏览器未自动定位到第 {reference.pageNumber} 页，请在 PDF 中手动翻至{' '}
                {reference.chapter} · 第 {reference.pageLabel} 页。
              </small>
            )}
          </div>
        )}

        {localPdf ? (
          <div className="row" style={{ flexWrap: 'wrap', gap: 10 }}>
            <a
              href={`${localPdf.url}#page=${reference.pageNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="link-btn"
            >
              <span>打开本机 PDF 第 {reference.pageNumber} 页</span>
              <Icon name="external" />
            </a>
            <button
              type="button"
              className="link-btn"
              onClick={() => inputRef.current?.click()}
            >
              更换本机 PDF
            </button>
          </div>
        ) : (
          <button
            type="button"
            id="ref-choose-local-pdf"
            className="link-btn"
            onClick={() => inputRef.current?.click()}
          >
            选择本机持有的 {book.shortTitle} PDF（仅本机查看）
          </button>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onSelectLocalPdf(reference.book, file)
            e.target.value = ''
          }}
        />
      </div>

      <p style={{ fontSize: 12, color: 'var(--quiet)', marginTop: 4 }}>
        {book.distributionNote}
      </p>
    </AppDialog>
  )
}
