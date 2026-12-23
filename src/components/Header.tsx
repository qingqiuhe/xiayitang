import type { PageRoute } from '../types/domain.ts'
import { BrandLogo, Icon, type IconName } from './Icons.tsx'

interface HeaderProps {
  route: PageRoute
  onNavigate: (route: PageRoute) => void
  isOnline: boolean
  isPaused: boolean
}

const NAV_ITEMS: ReadonlyArray<{ route: PageRoute; label: string; mobileLabel: string; icon: IconName }> = [
  { route: 'home', label: '首页', mobileLabel: '首页', icon: 'home' },
  { route: 'learn', label: '动作拆解', mobileLabel: '拆解', icon: 'layers' },
  { route: 'snow', label: '雪场卡', mobileLabel: '雪场卡', icon: 'card' },
  { route: 'log', label: '复盘记录', mobileLabel: '记录', icon: 'log' },
]

export function Header({ route, onNavigate, isOnline, isPaused }: HeaderProps) {
  return (
    <>
      <header
        className="site-header"
        data-online={String(isOnline)}
        data-paused={String(isPaused)}
      >
        <div className="wrap header-inner">
          <button
            type="button"
            id="nav-brand-home"
            className="brand-btn"
            aria-label="下一趟，返回首页"
            onClick={() => onNavigate('home')}
          >
            <BrandLogo />
            <span className="brand-name">下一趟</span>
          </button>

          <div className="header-right">
            <div className="status-tags" aria-live="polite">
              {isPaused && (
                <span className="badge badge-danger" id="header-pause-badge">
                  <Icon name="shield" className="ico" />
                  <span>先暂停</span>
                </span>
              )}
              {!isOnline && (
                <span className="badge badge-warn" id="header-offline-badge">
                  <Icon name="offline" className="ico" />
                  <span>离线</span>
                </span>
              )}
            </div>

            <nav className="desktop-nav" aria-label="主导航">
              {NAV_ITEMS.map((item) => {
                const active = route === item.route
                return (
                  <button
                    key={item.route}
                    type="button"
                    id={`nav-desktop-${item.route}`}
                    className={active ? 'is-active' : undefined}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => onNavigate(item.route)}
                  >
                    {item.label}
                  </button>
                )
              })}
            </nav>
          </div>
        </div>
      </header>

      <nav className="mobile-nav" aria-label="底部导航">
        {NAV_ITEMS.map((item) => {
          const active = route === item.route
          return (
            <button
              key={item.route}
              type="button"
              id={`nav-mobile-${item.route}`}
              className={active ? 'is-active' : undefined}
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigate(item.route)}
            >
              <Icon name={item.icon} />
              <span>{item.mobileLabel}</span>
            </button>
          )
        })}
      </nav>
    </>
  )
}
