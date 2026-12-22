// 여러 컴포넌트가 함께 쓰는 Tailwind 클래스 묶음 (로고의 글래스 + 네온 톤)

/** 키보드 포커스 링 */
export const focusRing =
  'outline-none focus-visible:ring-2 focus-visible:ring-neon-aqua focus-visible:ring-offset-2 focus-visible:ring-offset-ink-850'

/** 글래스 패널 */
export const panel = 'rounded-3xl border border-white/10 bg-white/[0.04] shadow-glass'

/** 보조 버튼 (글래스) */
export const ghostButton = `border border-white/10 bg-white/[0.06] text-slate-100 shadow-glass transition-colors hover:bg-white/[0.1] active:bg-white/[0.14] disabled:opacity-40 ${focusRing}`

/** 주요 액션 버튼 (네온) */
export const primaryButton = `bg-neon font-bold text-ink-950 shadow-glow-lg transition hover:brightness-110 active:brightness-95 disabled:opacity-40 disabled:shadow-none ${focusRing}`
