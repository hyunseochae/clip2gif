export type PlaybackMode = 'normal' | 'reverse' | 'boomerang'

export const FPS_OPTIONS = [10, 15, 20] as const
export const WIDTH_OPTIONS = [320, 480, 640] as const
export const SPEED_OPTIONS = [0.5, 1, 1.5, 2] as const

export type Fps = (typeof FPS_OPTIONS)[number]
export type TargetWidth = (typeof WIDTH_OPTIONS)[number]
export type PlaybackSpeed = (typeof SPEED_OPTIONS)[number]

export interface GifOptions {
  fps: Fps
  width: TargetWidth
  speed: PlaybackSpeed
  mode: PlaybackMode
}

export const DEFAULT_GIF_OPTIONS: GifOptions = {
  fps: 15,
  width: 480,
  speed: 1,
  mode: 'normal',
}

/** 선택 구간 (초 단위) */
export interface TrimRange {
  start: number
  end: number
}

export interface VideoMeta {
  duration: number
  width: number
  height: number
}

export interface ConversionProgress {
  /** 인코딩까지 끝난 프레임 수 */
  done: number
  total: number
  /** 0..1 */
  ratio: number
}

export interface GifResult {
  blob: Blob
  width: number
  height: number
  frameCount: number
}

// ---- Worker 메시지 프로토콜 ----
export type EncoderRequest =
  | { type: 'init'; width: number; height: number; delay: number }
  | { type: 'frame'; index: number; buffer: ArrayBuffer }
  | { type: 'finish' }

export type EncoderResponse =
  | { type: 'progress'; encoded: number }
  | { type: 'done'; buffer: ArrayBuffer }
  | { type: 'error'; message: string }
