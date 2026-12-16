import { useId } from 'react'

export function BrandLogo() {
  return (
    <svg width="38" height="38" viewBox="0 0 42 42" aria-hidden="true">
      <rect width="42" height="42" rx="12" fill="#1754df" />
      <path
        d="M5 29 17 10l4 6 3-5 13 20H24c10-8-15-6-2-14-18 7 10 10-8 14H5Z"
        fill="#ffffff"
      />
    </svg>
  )
}

export type IconName =
  | 'arrow'
  | 'next'
  | 'close'
  | 'play'
  | 'pause'
  | 'slope'
  | 'down'
  | 'search'
  | 'home'
  | 'layers'
  | 'card'
  | 'log'
  | 'download'
  | 'check'
  | 'shield'
  | 'offline'
  | 'refresh'
  | 'external'
  | 'volume'
  | 'volumeOff'

export function Icon({ name, className = 'ico' }: { name: IconName; className?: string }) {
  switch (name) {
    case 'arrow':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 12h16m-6-6 6 6-6 6" />
        </svg>
      )
    case 'next':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="m9 5 7 7-7 7" />
        </svg>
      )
    case 'close':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="m6 6 12 12m0-12L6 18" />
        </svg>
      )
    case 'play':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" stroke="none" d="M7 4.5 20 12 7 19.5Z" />
        </svg>
      )
    case 'pause':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" stroke="none" d="M6 5h4v14H6zm8 0h4v14h-4Z" />
        </svg>
      )
    case 'slope':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="m1 19 9-15 6 10 3-5 4 10Zm6-10 3 2 3-2" />
        </svg>
      )
    case 'down':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2v19m6-6-6 6-6-6" />
        </svg>
      )
    case 'search':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      )
    case 'home':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
        </svg>
      )
    case 'layers':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="m12 3 9 4.5-9 4.5-9-4.5Z" />
          <path d="m3 12 9 4.5 9-4.5" />
          <path d="m3 16.5 9 4.5 9-4.5" />
        </svg>
      )
    case 'card':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="4" y="3" width="16" height="18" rx="3" />
          <path d="M8 8h8M8 12h8M8 16h5" />
        </svg>
      )
    case 'log':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 6h11M9 12h11M9 18h11" />
          <circle cx="4.5" cy="6" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="4.5" cy="12" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="4.5" cy="18" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'download':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 19h16" />
        </svg>
      )
    case 'check':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      )
    case 'shield':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3 4 6.5V12c0 4.8 3.4 8.2 8 9.5 4.6-1.3 8-4.7 8-9.5V6.5Z" />
          <path d="M12 8.5v4.5M12 16h.01" />
        </svg>
      )
    case 'offline':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 8.5a15.5 15.5 0 0 1 20 0M6 12.5a10 10 0 0 1 12 0M10 16.5a4 4 0 0 1 4 0" />
          <path d="M3 3 21 21" />
        </svg>
      )
    case 'refresh':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 11a8 8 0 1 0 2 5.3M20 4v7h-7" />
        </svg>
      )
    case 'external':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M14 4h6v6M10 14 20 4M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
        </svg>
      )
    case 'volume':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M11 5 6 9H3v6h3l5 4Z" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
        </svg>
      )
    case 'volumeOff':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M11 5 6 9H3v6h3l5 4Z" />
          <path d="m16 9 6 6m0-6-6 6" />
        </svg>
      )
  }
}

/**
 * Original vector schematic thumbnail for the built-in interactive explainer trigger row.
 */
export function VideoThumbArt({ hasClip }: { hasClip: boolean }) {
  const gradId = `vtBg-${useId().replace(/:/g, '')}`
  return (
    <svg className="thumb-art" viewBox="0 0 160 100" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={hasClip ? '#102b43' : '#2c465c'} />
          <stop offset="1" stopColor={hasClip ? '#1c4f82' : '#436078'} />
        </linearGradient>
      </defs>
      <rect width="160" height="100" fill={`url(#${gradId})`} />
      <path d="M0 78 Q42 64 82 72 T160 66 L160 100 L0 100 Z" fill="#ffffff" opacity="0.09" />
      <rect x="14" y="16" width="60" height="44" rx="5" fill="#ffffff" opacity="0.14" stroke="#9ce3ff" strokeOpacity="0.35" />
      {hasClip ? (
        <>
          <path d="M34 22 C50 30 50 38 34 46 C22 52 24 56 34 58" fill="none" stroke="#9ce3ff" strokeWidth="2.4" strokeDasharray="3 3" strokeLinecap="round" />
          <path d="M52 22 C66 28 66 42 52 46 C40 50 42 56 54 58" fill="none" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="118" cy="36" r="10" fill="#fc672b" opacity="0.88" />
          <rect x="98" y="54" width="40" height="8" rx="4" fill="#ffffff" opacity="0.85" />
        </>
      ) : (
        <>
          <line x1="24" y1="30" x2="64" y2="30" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="24" y1="40" x2="54" y2="40" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="24" y1="50" x2="46" y2="50" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}
