import { GIFEncoder, applyPalette, quantize } from 'gifenc'
import { decodeGifFrames, readGifInfo } from './gifDecode'
import { pickQuantizeFormat } from './palette'
import { compositeOverlay, flattenPalette } from './textOverlay'

export interface TextGifResult {
  bytes: Uint8Array<ArrayBuffer>
  frameCount: number
}

/**
 * 완성된 GIF 의 모든 프레임 위에 같은 오버레이(RGBA)를 덮어 새 GIF 를 만든다.
 * 글자 색은 원래 팔레트에 없을 수 있어 프레임마다 팔레트를 다시 만든다 (변환 때와 같은 방식).
 *
 * @param overlay GIF 와 같은 크기의 RGBA (width * height * 4)
 * @param onFrame 프레임 하나를 처리할 때마다 호출 (지금까지 처리한 프레임 수)
 */
export function overlayGifBytes(
  bytes: Uint8Array,
  overlay: Uint8Array | Uint8ClampedArray,
  onFrame?: (done: number) => void,
): TextGifResult {
  const { width, height } = readGifInfo(bytes)
  if (overlay.length !== width * height * 4) throw new Error('텍스트 이미지 크기가 GIF 와 다릅니다.')

  const gif = GIFEncoder()
  const rgba = new Uint8ClampedArray(width * height * 4)
  let frameCount = 0
  for (const frame of decodeGifFrames(bytes)) {
    if (frame.left !== 0 || frame.top !== 0 || frame.width !== width || frame.height !== height) {
      throw new Error('프레임이 화면 일부만 갱신하는 GIF 에는 텍스트를 넣을 수 없습니다.')
    }
    compositeOverlay(frame.index, flattenPalette(frame.palette), overlay, rgba)
    const palette = quantize(rgba, 256, { format: pickQuantizeFormat(rgba) })
    const index = applyPalette(rgba, palette, 'rgb565')
    gif.writeFrame(index, width, height, { palette, delay: frame.delay, repeat: 0 })
    frameCount += 1
    onFrame?.(frameCount)
  }
  if (frameCount === 0) throw new Error('GIF 에 프레임이 없습니다.')
  gif.finish()
  return { bytes: gif.bytes(), frameCount }
}
