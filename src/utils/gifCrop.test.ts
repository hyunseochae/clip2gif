import { GIFEncoder } from 'gifenc'
import { describe, expect, it } from 'vitest'
import { cropIndexedFrame } from './crop'
import { cropGifBytes } from './gifCrop'
import { decodeGifFrames, readGifInfo } from './gifDecode'

/** 재현 가능한 난수 (테스트가 매번 같은 데이터를 쓰도록) */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

function makePalette(size: number, random: () => number) {
  return Array.from({ length: size }, () => [
    Math.floor(random() * 256),
    Math.floor(random() * 256),
    Math.floor(random() * 256),
  ])
}

/** 큰 배열은 toEqual 이 느려서 직접 비교한다 */
function sameBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

interface TestFrame {
  index: Uint8Array
  palette: number[][]
  delay: number
}

/** kind: noise = 압축이 거의 안 되는 무작위 / flat = 같은 색이 길게 이어짐 / bands = 반복 무늬 */
function makeFrames(
  width: number,
  height: number,
  count: number,
  paletteSize: number,
  kind: 'noise' | 'flat' | 'bands',
  seed = 1,
): TestFrame[] {
  const random = rng(seed)
  return Array.from({ length: count }, (_, f) => {
    const index = new Uint8Array(width * height)
    for (let i = 0; i < index.length; i++) {
      if (kind === 'noise') index[i] = Math.floor(random() * paletteSize)
      else if (kind === 'flat') index[i] = f % paletteSize
      else index[i] = (Math.floor((i % width) / 7) + Math.floor(i / width / 5) + f) % paletteSize
    }
    return { index, palette: makePalette(paletteSize, random), delay: 70 + f * 10 }
  })
}

function encode(width: number, height: number, frames: TestFrame[]) {
  const gif = GIFEncoder()
  for (const frame of frames) {
    gif.writeFrame(frame.index, width, height, { palette: frame.palette, delay: frame.delay, repeat: 0 })
  }
  gif.finish()
  return gif.bytes()
}

describe('decodeGifFrames (gifenc 로 만든 GIF 를 그대로 복원)', () => {
  const cases = [
    { name: '무작위 256색 (LZW 표가 여러 번 초기화됨)', w: 160, h: 120, n: 3, colors: 256, kind: 'noise' },
    { name: '단색 (아주 긴 반복)', w: 200, h: 150, n: 2, colors: 256, kind: 'flat' },
    { name: '반복 무늬', w: 97, h: 61, n: 4, colors: 64, kind: 'bands' },
    { name: '2색 팔레트', w: 50, h: 40, n: 2, colors: 2, kind: 'noise' },
    { name: '16색 팔레트', w: 33, h: 17, n: 3, colors: 16, kind: 'noise' },
    { name: '1x1', w: 1, h: 1, n: 2, colors: 4, kind: 'noise' },
  ] as const

  for (const c of cases) {
    it(c.name, () => {
      const frames = makeFrames(c.w, c.h, c.n, c.colors, c.kind)
      const bytes = encode(c.w, c.h, frames)
      expect(readGifInfo(bytes)).toEqual({ width: c.w, height: c.h })

      const decoded = [...decodeGifFrames(bytes)]
      expect(decoded).toHaveLength(c.n)
      decoded.forEach((frame, i) => {
        expect(frame.width).toBe(c.w)
        expect(frame.height).toBe(c.h)
        expect(frame.left).toBe(0)
        expect(frame.top).toBe(0)
        expect(frame.delay).toBe(frames[i].delay)
        expect(frame.palette.slice(0, c.colors)).toEqual(frames[i].palette)
        expect(sameBytes(frame.index, frames[i].index)).toBe(true)
      })
    })
  }

  it('GIF 가 아니면 오류', () => {
    expect(() => readGifInfo(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]))).toThrow()
  })
})

describe('cropGifBytes', () => {
  const W = 120
  const H = 90
  const frames = makeFrames(W, H, 5, 256, 'noise', 7)
  const source = encode(W, H, frames)
  const rect = { x: 17, y: 9, width: 64, height: 48 }

  it('잘라낸 GIF 는 원본의 해당 영역과 픽셀·팔레트·딜레이가 정확히 같다', () => {
    const progress: number[] = []
    const { bytes, frameCount } = cropGifBytes(source, rect, (done) => progress.push(done))
    expect(frameCount).toBe(5)
    expect(progress).toEqual([1, 2, 3, 4, 5])
    expect(readGifInfo(bytes)).toEqual({ width: 64, height: 48 })

    const decoded = [...decodeGifFrames(bytes)]
    expect(decoded).toHaveLength(5)
    decoded.forEach((frame, i) => {
      const expected = cropIndexedFrame(frames[i].index, W, rect)
      expect(sameBytes(frame.index, expected)).toBe(true)
      expect(frame.palette).toEqual(frames[i].palette)
      expect(frame.delay).toBe(frames[i].delay)
    })
  })

  it('전체 영역으로 자르면 내용이 그대로다', () => {
    const { bytes } = cropGifBytes(source, { x: 0, y: 0, width: W, height: H })
    const decoded = [...decodeGifFrames(bytes)]
    decoded.forEach((frame, i) => {
      expect(sameBytes(frame.index, frames[i].index)).toBe(true)
    })
  })

  it('자른 결과를 다시 잘라도 정확하다', () => {
    const once = cropGifBytes(source, rect).bytes
    const twice = cropGifBytes(once, { x: 4, y: 6, width: 20, height: 10 }).bytes
    const direct = cropGifBytes(source, { x: 21, y: 15, width: 20, height: 10 }).bytes
    expect(sameBytes(twice, direct)).toBe(true)
  })

  it('범위를 벗어난 영역은 오류', () => {
    expect(() => cropGifBytes(source, { x: 100, y: 0, width: 64, height: 48 })).toThrow()
    expect(() => cropGifBytes(source, { x: 0, y: 0, width: 0, height: 10 })).toThrow()
  })
})
