// GIF 위에 올리는 텍스트: 배치 계산과 픽셀 합성 (DOM 없이 테스트할 수 있는 순수 함수)

export const TEXT_COLORS = [
  { id: 'white', label: '흰색', fill: '#ffffff', outline: '#000000' },
  { id: 'black', label: '검정', fill: '#111111', outline: '#ffffff' },
  { id: 'yellow', label: '노랑', fill: '#ffe14d', outline: '#000000' },
  { id: 'mint', label: '민트', fill: '#6cf2a8', outline: '#000000' },
  { id: 'pink', label: '분홍', fill: '#ff6b9a', outline: '#000000' },
] as const

export type TextColorId = (typeof TEXT_COLORS)[number]['id']

/** 글자 크기: GIF 가로 길이에 대한 비율 */
export const TEXT_SIZE_MIN = 0.05
export const TEXT_SIZE_MAX = 0.2
export const TEXT_SIZE_DEFAULT = 0.1
/** 최대 글자 수 */
export const MAX_TEXT_LENGTH = 80

export interface TextOverlay {
  text: string
  /** 글자 크기 (GIF 가로 대비 비율) */
  size: number
  color: TextColorId
  /** 글자 테두리 */
  outline: boolean
  /** 글 상자 가운데의 위치 (0..1, GIF 크기 대비) */
  x: number
  y: number
}

export const DEFAULT_TEXT_OVERLAY: TextOverlay = {
  text: '',
  size: TEXT_SIZE_DEFAULT,
  color: 'white',
  outline: true,
  x: 0.5,
  y: 0.85,
}

export function textColor(id: TextColorId) {
  return TEXT_COLORS.find((c) => c.id === id) ?? TEXT_COLORS[0]
}

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)

/** 실제 그릴 글자 크기(px). 아주 작은 GIF 에서도 읽을 수 있게 최소 8px. */
export function textFontPx(size: number, gifWidth: number): number {
  return Math.max(8, Math.round(clamp(size, TEXT_SIZE_MIN, TEXT_SIZE_MAX) * gifWidth))
}

/** 테두리 두께(px). 0 이면 테두리 없음. */
export function textOutlinePx(fontPx: number, outline: boolean): number {
  return outline ? Math.max(1, Math.round(fontPx * 0.09)) : 0
}

/**
 * maxWidth 를 넘지 않게 줄을 나눈다. 입력한 줄바꿈은 그대로 지킨다.
 * 띄어쓰기가 있으면 단어 단위로, 없으면(긴 한글 문장 등) 글자 단위로 나눈다.
 * @param measure 문자열의 그려질 폭(px)
 */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split(/\r?\n/)) {
    let line = ''
    for (const ch of Array.from(paragraph)) {
      if (line === '' && ch === ' ') continue // 줄 앞 공백은 버린다
      const next = line + ch
      if (line === '' || measure(next) <= maxWidth) {
        line = next
        continue
      }
      const space = line.lastIndexOf(' ')
      if (ch !== ' ' && space > 0) {
        // 마지막 단어를 다음 줄로 넘긴다
        lines.push(line.slice(0, space).trimEnd())
        line = line.slice(space + 1) + ch
      } else {
        lines.push(line.trimEnd())
        line = ch === ' ' ? '' : ch
      }
    }
    lines.push(line.trimEnd())
  }
  // 앞뒤의 빈 줄은 지운다
  while (lines.length && lines[0] === '') lines.shift()
  while (lines.length && lines[lines.length - 1] === '') lines.pop()
  return lines
}

export interface TextLayout {
  lines: string[]
  fontPx: number
  outlinePx: number
  lineHeight: number
  /** 테두리까지 포함한 글 상자 크기(px) */
  boxWidth: number
  boxHeight: number
}

/** 글 상자가 차지할 GIF 가로 폭의 최대 비율 */
export const TEXT_MAX_WIDTH_RATIO = 0.92

/**
 * 텍스트를 GIF 크기에 맞춰 줄을 나누고 글 상자 크기를 구한다.
 * @param measure 현재 글꼴(fontPx)로 문자열을 그렸을 때의 폭(px)
 */
export function layoutText(
  overlay: Pick<TextOverlay, 'text' | 'size' | 'outline'>,
  gifWidth: number,
  measure: (s: string) => number,
): TextLayout {
  const fontPx = textFontPx(overlay.size, gifWidth)
  const outlinePx = textOutlinePx(fontPx, overlay.outline)
  const maxWidth = Math.max(1, gifWidth * TEXT_MAX_WIDTH_RATIO - outlinePx * 2)
  const lines = wrapText(overlay.text, maxWidth, measure)
  const lineHeight = Math.round(fontPx * 1.2)
  const widest = lines.reduce((w, line) => Math.max(w, measure(line)), 0)
  return {
    lines,
    fontPx,
    outlinePx,
    lineHeight,
    boxWidth: Math.ceil(widest) + outlinePx * 2,
    boxHeight: lines.length * lineHeight + outlinePx * 2,
  }
}

/** 글 상자가 GIF 밖으로 나가지 않게 가운데 위치(0..1)를 제한한다. 상자가 더 크면 가운데에 둔다. */
export function clampTextCenter(
  x: number,
  y: number,
  box: { width: number; height: number },
  gif: { width: number; height: number },
): { x: number; y: number } {
  const axis = (c: number, size: number, total: number) => {
    if (size >= total) return 0.5
    const half = size / 2 / total
    return clamp(c, half, 1 - half)
  }
  return { x: axis(x, box.width, gif.width), y: axis(y, box.height, gif.height) }
}

/** GIF 팔레트([[r,g,b], ...])를 픽셀 합성에 쓰기 좋게 한 줄로 편다 */
export function flattenPalette(palette: number[][]): Uint8Array {
  const flat = new Uint8Array(palette.length * 3)
  palette.forEach((c, i) => flat.set([c[0], c[1], c[2]], i * 3))
  return flat
}

/**
 * 팔레트 인덱스 프레임을 RGBA 로 풀면서 그 위에 오버레이(RGBA, 알파 포함)를 덮는다.
 * @param out width*height*4 크기. 결과는 항상 불투명(알파 255).
 */
export function compositeOverlay(
  index: Uint8Array,
  palette: Uint8Array,
  overlay: Uint8Array | Uint8ClampedArray,
  out: Uint8Array | Uint8ClampedArray,
): void {
  for (let i = 0, o = 0; i < index.length; i++, o += 4) {
    const p = index[i] * 3
    const a = overlay[o + 3]
    if (a === 0) {
      out[o] = palette[p]
      out[o + 1] = palette[p + 1]
      out[o + 2] = palette[p + 2]
    } else if (a === 255) {
      out[o] = overlay[o]
      out[o + 1] = overlay[o + 1]
      out[o + 2] = overlay[o + 2]
    } else {
      const k = a / 255
      out[o] = Math.round(palette[p] + (overlay[o] - palette[p]) * k)
      out[o + 1] = Math.round(palette[p + 1] + (overlay[o + 1] - palette[p + 1]) * k)
      out[o + 2] = Math.round(palette[p + 2] + (overlay[o + 2] - palette[p + 2]) * k)
    }
    out[o + 3] = 255
  }
}
