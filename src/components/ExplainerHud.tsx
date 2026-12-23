import type { RefObject } from 'react'
import type { ExplainerSegment } from '../types/domain.ts'

interface ExplainerHudProps {
  activeSeg: ExplainerSegment
  edgeTilt: number
  frontWeight: number
  backWeight: number
  isAcrossSlope: boolean
  dirLabelRef: RefObject<HTMLSpanElement | null>
  noseArrowRef: RefObject<SVGGElement | null>
  compareArrowRef: RefObject<SVGGElement | null>
}

export function ExplainerHud({
  activeSeg,
  edgeTilt,
  frontWeight,
  backWeight,
  isAcrossSlope,
  dirLabelRef,
  noseArrowRef,
  compareArrowRef,
}: ExplainerHudProps) {
  return (
    <div className="explainer-hud" aria-label="实时姿态示意">
      <div className="hud-card hud-card-edge">
        <div className="hud-label">
          <span>板刃状态</span>
          <span className="hud-sub">{isAcrossSlope ? '单刃' : '左脚在前'}</span>
        </div>
        <svg viewBox="0 0 180 76" className="hud-svg" aria-hidden="true">
          <line x1="14" y1="52" x2="166" y2="52" stroke="#5b7a96" strokeWidth="2" strokeDasharray="4 4" />
          <g transform={`translate(90 38) rotate(${(-edgeTilt).toFixed(1)})`}>
            <rect x="-48" y="-6" width="96" height="12" rx="6" fill="#e6f1fb" stroke="#1754df" strokeWidth="2.5" />
            <circle cx="-40" cy="0" r="4" fill={activeSeg.edge === 'heel' ? '#fc672b' : '#7b99b5'} />
            <circle cx="40" cy="0" r="4" fill={activeSeg.edge === 'toe' ? '#fc672b' : '#7b99b5'} />
          </g>
        </svg>
        <div className="hud-edge-pills">
          <span className={activeSeg.edge === 'heel' ? 'is-on' : undefined}>后刃</span>
          <span className={activeSeg.edge === 'flat' ? 'is-on is-flat' : undefined}>平板</span>
          <span className={activeSeg.edge === 'toe' ? 'is-on' : undefined}>前刃</span>
        </div>
      </div>

      <div className="hud-card hud-card-dir">
        <div className="hud-label">
          <span>{isAcrossSlope ? '滑行方向' : '板头朝向'}</span>
          <span className="hud-dir-tag" ref={dirLabelRef} />
        </div>
        <svg viewBox="0 0 180 60" className="hud-svg" aria-hidden="true">
          <path d="M26 10 A64 42 0 0 0 154 10" fill="none" stroke="#3c5a75" strokeWidth="1.5" />
          <line x1="90" y1="10" x2="90" y2="50" stroke="#5b7a96" strokeWidth="1.2" strokeDasharray="3 3" />
          <g ref={compareArrowRef} transform="translate(90 10) rotate(0)">
            <line x1="0" y1="0" x2="0" y2="36" stroke="#9bb3c8" strokeWidth="3" strokeDasharray="4 3" strokeLinecap="round" />
          </g>
          <g ref={noseArrowRef} transform="translate(90 10) rotate(0)">
            <line x1="0" y1="0" x2="0" y2="38" stroke="#4f8cff" strokeWidth="4" strokeLinecap="round" />
            <polygon points="0,44 -5,34 5,34" fill="#4f8cff" />
          </g>
          <circle cx="90" cy="10" r="3.5" fill="#ffffff" />
          <text x="14" y="14" fill="#9bb3c8" fontSize="9">坡侧</text>
          <text x="146" y="14" fill="#9bb3c8" fontSize="9">坡侧</text>
          <text x="90" y="58" fill="#9bb3c8" fontSize="8" textAnchor="middle">坡下 ↓</text>
        </svg>
      </div>

      <div className="hud-card hud-card-balance">
        <div className="hud-label">
          <span>重心分配</span>
          <span className="mono">{frontWeight}% / {backWeight}%</span>
        </div>
        <div className="hud-balance-track" aria-hidden="true">
          <div className="hud-balance-fill" style={{ width: `${frontWeight}%` }} />
          <div className="hud-balance-mid" />
        </div>
        <div className="hud-balance-ends">
          <span>前 / 左脚</span>
          <span>后 / 右脚</span>
        </div>
      </div>
    </div>
  )
}
