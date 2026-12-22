import { GIFEncoder } from 'gifenc'
import { describe, expect, it } from 'vitest'
import { decodeGifFrames } from './gifDecode'
import { overlayGifBytes } from './gifText'

const W = 40
const H = 30
const BLUE = [20, 60, 200]
const GREEN = [30, 180, 60]

/** 프레임마다 단색인 GIF */
function makeGif(colors: number[][], delays: number[]) {
  const gif = GIFEncoder()
  colors.forEach((color, f) => {
    gif.writeFrame(new Uint8Array(W * H), W, H, { palette: [color, [0, 0, 0]], delay: delays[f], repeat: 0 })
  })
  gif.finish()
  return gif.bytes()
}

/** 가운데 10x6 영역에 불투명한 흰 사각형 */
function makeOverlay() {
  const overlay = new Uint8ClampedArray(W * H * 4)
  for (let y = 12; y < 18; y++) {
    for (let x = 15; x < 25; x++) overlay.set([255, 255, 255, 255], (y * W + x) * 4)
  }
  return overlay
}

function pixel(frame: ReturnType<typeof decodeGifFrames> extends Generator<infer F> ? F : never, x: number, y: number) {
  return frame.palette[frame.index[y * W + x]]
}

describe('overlayGifBytes', () => {
  it('모든 프레임에 오버레이를 덮고, 프레임 수와 표시 시간은 그대로 둔다', () => {
    const source = makeGif([BLUE, GREEN, BLUE], [100, 200, 300])
    const progress: number[] = []
    const { bytes, frameCount } = overlayGifBytes(source, makeOverlay(), (done) => progress.push(done))

    expect(frameCount).toBe(3)
    expect(progress).toEqual([1, 2, 3])

    const frames = [...decodeGifFrames(bytes)]
    expect(frames.map((f) => f.delay)).toEqual([100, 200, 300])
    frames.forEach((frame, f) => {
      const background = f === 1 ? GREEN : BLUE
      expect(frame.width).toBe(W)
      expect(frame.height).toBe(H)
      // 오버레이 밖은 원래 색 (팔레트를 다시 만들어 아주 약간 달라질 수 있음)
      for (const [x, y] of [[0, 0], [39, 29], [14, 15]]) {
        pixel(frame, x, y).forEach((v, i) => expect(Math.abs(v - background[i])).toBeLessThanOrEqual(8))
      }
      // 오버레이 안은 흰색
      for (const [x, y] of [[15, 12], [24, 17], [20, 15]]) {
        pixel(frame, x, y).forEach((v) => expect(v).toBeGreaterThanOrEqual(247))
      }
    })
  })

  it('오버레이 크기가 다르면 거부한다', () => {
    expect(() => overlayGifBytes(makeGif([BLUE], [100]), new Uint8ClampedArray(4))).toThrow()
  })
})
