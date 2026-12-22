import type { TrimRange } from '../types/gif'

/** 선택 가능한 최대 구간 길이(초) */
export const MAX_DURATION = 15
/** 선택 가능한 최소 구간 길이(초) */
export const MIN_DURATION = 0.1
/** 영상 로드 직후 기본 구간 길이(초) */
export const DEFAULT_DURATION = 5
/** 미세 조정 단위(초) */
export const NUDGE_STEP = 0.1

const round = (v: number) => Math.round(v * 1000) / 1000
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)

/** 영상 로드 시 기본 구간: 0 ~ min(duration, 5) */
export function initialRange(duration: number): TrimRange {
  return { start: 0, end: round(Math.min(duration, DEFAULT_DURATION)) }
}

/** 직접 촬영한 영상처럼 전체를 바로 쓰는 경우의 기본 구간: 0 ~ min(duration, 15) */
export function fullRange(duration: number): TrimRange {
  return { start: 0, end: round(Math.min(duration, MAX_DURATION)) }
}

/** 영상이 최소 구간보다 짧은 경우까지 고려한 실제 최소 간격 */
function minGap(duration: number) {
  return Math.min(MIN_DURATION, duration)
}

/**
 * 시작 핸들을 이동한다.
 * - 종료 지점을 넘지 못한다(최소 간격 유지).
 * - 구간이 15초를 넘으면 종료 핸들을 함께 끌고 온다.
 */
export function moveStart(range: TrimRange, nextStart: number, duration: number): TrimRange {
  const start = clamp(nextStart, 0, Math.max(0, range.end - minGap(duration)))
  const end = Math.min(range.end, start + MAX_DURATION)
  return { start: round(start), end: round(end) }
}

/**
 * 종료 핸들을 이동한다.
 * - 시작 지점 앞으로 가지 못한다(최소 간격 유지).
 * - 구간이 15초를 넘으면 시작 핸들을 함께 밀어낸다.
 */
export function moveEnd(range: TrimRange, nextEnd: number, duration: number): TrimRange {
  const end = clamp(nextEnd, Math.min(duration, range.start + minGap(duration)), duration)
  const start = Math.max(range.start, end - MAX_DURATION)
  return { start: round(start), end: round(end) }
}

/** 구간 길이를 유지한 채 전체를 이동한다(선택 영역 드래그). */
export function moveRange(range: TrimRange, nextStart: number, duration: number): TrimRange {
  const length = range.end - range.start
  const start = clamp(nextStart, 0, Math.max(0, duration - length))
  return { start: round(start), end: round(start + length) }
}
