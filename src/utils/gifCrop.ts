import { GIFEncoder } from 'gifenc'
import { cropIndexedFrame, type CropRect } from './crop'
import { decodeGifFrames, readGifInfo } from './gifDecode'

export interface CropGifResult {
  bytes: Uint8Array<ArrayBuffer>
  frameCount: number
}

/**
 * 완성된 GIF 를 rect 영역으로 잘라 새 GIF 를 만든다.
 * 프레임을 한 장씩 풀어 팔레트 인덱스 상태에서 잘라내고 같은 팔레트로 다시 기록하므로,
 * 색을 다시 줄이는 과정이 없어 화질이 그대로 유지된다.
 *
 * @param rect 정수 픽셀 좌표 (roundCrop 결과)
 * @param onFrame 프레임 하나를 처리할 때마다 호출 (지금까지 처리한 프레임 수)
 */
export function cropGifBytes(
  bytes: Uint8Array,
  rect: CropRect,
  onFrame?: (done: number) => void,
): CropGifResult {
  const info = readGifInfo(bytes)
  if (
    rect.width < 1 ||
    rect.height < 1 ||
    rect.x < 0 ||
    rect.y < 0 ||
    rect.x + rect.width > info.width ||
    rect.y + rect.height > info.height
  ) {
    throw new Error('자르기 영역이 GIF 범위를 벗어났습니다.')
  }

  const gif = GIFEncoder()
  let frameCount = 0
  for (const frame of decodeGifFrames(bytes)) {
    if (frame.left !== 0 || frame.top !== 0 || frame.width !== info.width || frame.height !== info.height) {
      throw new Error('프레임이 화면 일부만 갱신하는 GIF 는 자를 수 없습니다.')
    }
    gif.writeFrame(cropIndexedFrame(frame.index, frame.width, rect), rect.width, rect.height, {
      palette: frame.palette,
      delay: frame.delay,
      repeat: 0,
    })
    frameCount += 1
    onFrame?.(frameCount)
  }
  if (frameCount === 0) throw new Error('GIF 에 프레임이 없습니다.')
  gif.finish()
  return { bytes: gif.bytes(), frameCount }
}
