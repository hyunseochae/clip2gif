import type { PlaybackMode, TrimRange } from '../types/gif'

const EPS = 1e-6

/**
 * 선택 구간에서 추출할 프레임 시각 목록을 만든다.
 * - interval = speed / fps (GIF 는 항상 1/fps 간격으로 재생되므로, 원본을 speed 배 간격으로 샘플링)
 * - reverse: 역순
 * - boomerang: 정방향 + (양 끝 프레임 중복을 제외한) 역방향
 */
export function buildTimestamps(
  range: TrimRange,
  fps: number,
  speed: number,
  mode: PlaybackMode,
): number[] {
  const length = range.end - range.start
  if (!(length > 0) || !(fps > 0) || !(speed > 0)) return []

  const interval = speed / fps
  // 부동소수 오차로 마지막 프레임이 빠지거나 end 를 넘지 않도록 개수를 먼저 확정
  const count = Math.max(1, Math.ceil(length / interval - EPS))
  const forward = Array.from({ length: count }, (_, i) =>
    Math.round((range.start + i * interval) * 1e4) / 1e4,
  )

  switch (mode) {
    case 'reverse':
      return forward.reverse()
    case 'boomerang':
      return forward.concat(forward.slice(1, -1).reverse())
    default:
      return forward
  }
}

/** GIF 프레임 딜레이(ms) */
export function frameDelay(fps: number): number {
  return Math.round(1000 / fps)
}

/** 비율을 유지한 출력 크기. 원본보다 크게 확대하지는 않는다. */
export function outputSize(
  srcWidth: number,
  srcHeight: number,
  targetWidth: number,
): { width: number; height: number } {
  const width = Math.max(1, Math.min(targetWidth, srcWidth))
  const height = Math.max(1, Math.round((width * srcHeight) / srcWidth))
  return { width, height }
}
