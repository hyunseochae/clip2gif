// 텍스트를 canvas 에 그린다. 편집 화면의 미리보기와 GIF 에 넣을 이미지를 같은 함수로 그려서
// 보이는 그대로 저장되게 한다.
import {
  clampTextCenter,
  layoutText,
  textColor,
  textFontPx,
  type TextLayout,
  type TextOverlay,
} from './textOverlay'

export const TEXT_FONT_FAMILY =
  '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", "Segoe UI", system-ui, sans-serif'

export interface DrawnText {
  layout: TextLayout
  /** 실제로 그려진 글 상자의 가운데 (GIF 밖으로 나가지 않게 제한된 값, 0..1) */
  center: { x: number; y: number }
}

/** canvas 크기를 GIF 크기로 맞추고 텍스트를 그린다 */
export function drawTextOverlay(
  canvas: HTMLCanvasElement,
  overlay: TextOverlay,
  width: number,
  height: number,
): DrawnText | null {
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.clearRect(0, 0, width, height)

  ctx.font = `800 ${textFontPx(overlay.size, width)}px ${TEXT_FONT_FAMILY}`
  const layout = layoutText(overlay, width, (s) => ctx.measureText(s).width)
  const center = clampTextCenter(
    overlay.x,
    overlay.y,
    { width: layout.boxWidth, height: layout.boxHeight },
    { width, height },
  )
  if (layout.lines.length === 0) return { layout, center }

  const color = textColor(overlay.color)
  const cx = center.x * width
  const top = center.y * height - layout.boxHeight / 2 + layout.outlinePx
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2
  ctx.fillStyle = color.fill
  ctx.strokeStyle = color.outline
  ctx.lineWidth = layout.outlinePx * 2
  layout.lines.forEach((line, i) => {
    const y = top + layout.lineHeight * (i + 0.5)
    if (layout.outlinePx > 0) ctx.strokeText(line, cx, y)
    ctx.fillText(line, cx, y)
  })
  return { layout, center }
}

/** GIF 에 덮을 텍스트 이미지(RGBA, width*height*4) */
export function renderTextOverlay(overlay: TextOverlay, width: number, height: number): Uint8ClampedArray {
  const canvas = document.createElement('canvas')
  drawTextOverlay(canvas, overlay, width, height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas 를 사용할 수 없습니다.')
  const data = ctx.getImageData(0, 0, width, height).data
  // iOS Safari 의 canvas 메모리를 바로 돌려준다
  canvas.width = 0
  canvas.height = 0
  return data
}
