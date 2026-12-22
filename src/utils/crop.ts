/** 자르기 영역. GIF 픽셀 좌표 기준. */
export interface CropRect {
  x: number
  y: number
  width: number
  height: number
}

export interface Size {
  width: number
  height: number
}

/** 모서리 핸들 (n/s = 위/아래, w/e = 왼쪽/오른쪽) */
export type CropHandle = 'nw' | 'ne' | 'sw' | 'se'

/** 자르기 영역의 최소 한 변 길이(px) */
export const MIN_CROP_SIZE = 32

/** 비율 프리셋. ratio 는 가로/세로, null 이면 자유 비율. */
export const ASPECT_PRESETS = [
  { id: 'free', label: '자유', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
] as const

export type AspectId = (typeof ASPECT_PRESETS)[number]['id']

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)

/** 원본이 아주 작은 경우까지 고려한 실제 최소 크기 */
export function minCropSize(bounds: Size): number {
  return Math.min(MIN_CROP_SIZE, bounds.width, bounds.height)
}

/** 전체 영역 */
export function fullCrop(bounds: Size): CropRect {
  return { x: 0, y: 0, width: bounds.width, height: bounds.height }
}

export function isFullCrop(rect: CropRect, bounds: Size): boolean {
  return rect.x === 0 && rect.y === 0 && rect.width === bounds.width && rect.height === bounds.height
}

/** 주어진 비율로 들어가는 가장 큰 영역을 가운데에 둔다 */
export function fitAspect(bounds: Size, ratio: number): CropRect {
  let width = bounds.width
  let height = width / ratio
  if (height > bounds.height) {
    height = bounds.height
    width = height * ratio
  }
  return { x: (bounds.width - width) / 2, y: (bounds.height - height) / 2, width, height }
}

/** 크기를 유지한 채 이동. 원본 밖으로 나가지 않는다. */
export function moveCrop(rect: CropRect, dx: number, dy: number, bounds: Size): CropRect {
  return {
    ...rect,
    x: clamp(rect.x + dx, 0, bounds.width - rect.width),
    y: clamp(rect.y + dy, 0, bounds.height - rect.height),
  }
}

/**
 * 모서리 핸들을 (dx, dy) 만큼 끌어 크기를 바꾼다. 반대쪽 모서리는 고정된다.
 * - 원본 밖으로 나가지 않고, 최소 크기보다 작아지지 않는다.
 * - ratio 가 주어지면 그 비율(가로/세로)을 유지한다.
 */
export function resizeCrop(
  rect: CropRect,
  handle: CropHandle,
  dx: number,
  dy: number,
  bounds: Size,
  ratio: number | null,
): CropRect {
  const west = handle.includes('w')
  const north = handle.includes('n')
  // 고정되는 반대쪽 모서리
  const anchorX = west ? rect.x + rect.width : rect.x
  const anchorY = north ? rect.y + rect.height : rect.y
  // 고정점에서 끄는 방향으로 늘어날 수 있는 최대 길이
  const maxWidth = west ? anchorX : bounds.width - anchorX
  const maxHeight = north ? anchorY : bounds.height - anchorY
  const min = minCropSize(bounds)

  let width = clamp(rect.width + (west ? -dx : dx), min, maxWidth)
  let height = clamp(rect.height + (north ? -dy : dy), min, maxHeight)

  if (ratio) {
    // 더 크게 끈 축을 기준으로 비율을 맞춘 뒤, 원본을 넘으면 줄인다
    width = Math.max(width, height * ratio)
    height = width / ratio
    const shrink = Math.min(1, maxWidth / width, maxHeight / height)
    width *= shrink
    height *= shrink
  }

  return {
    x: west ? anchorX - width : anchorX,
    y: north ? anchorY - height : anchorY,
    width,
    height,
  }
}

/** 드래그 중의 소수 좌표를 실제로 잘라낼 정수 픽셀 영역으로 바꾼다 */
export function roundCrop(rect: CropRect, bounds: Size): CropRect {
  const width = clamp(Math.round(rect.width), 1, bounds.width)
  const height = clamp(Math.round(rect.height), 1, bounds.height)
  return {
    x: clamp(Math.round(rect.x), 0, bounds.width - width),
    y: clamp(Math.round(rect.y), 0, bounds.height - height),
    width,
    height,
  }
}

/** 팔레트 인덱스 프레임(한 픽셀 = 1바이트)에서 rect 영역만 잘라낸다. rect 는 정수 좌표. */
export function cropIndexedFrame(index: Uint8Array, sourceWidth: number, rect: CropRect): Uint8Array {
  const out = new Uint8Array(rect.width * rect.height)
  for (let row = 0; row < rect.height; row++) {
    const from = (rect.y + row) * sourceWidth + rect.x
    out.set(index.subarray(from, from + rect.width), row * rect.width)
  }
  return out
}
