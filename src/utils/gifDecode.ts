// GIF 디코더 (자르기 전용).
// 이 앱이 gifenc 로 만든 GIF 처럼 "프레임마다 전체 화면을 그리는, 인터레이스 없는" GIF 를 대상으로 한다.
// 프레임을 한 장씩 꺼내 주므로(제너레이터) 전체 프레임을 메모리에 쌓지 않는다.

export type GifPalette = number[][]

export interface GifInfo {
  width: number
  height: number
}

export interface DecodedGifFrame {
  /** 픽셀당 1바이트 팔레트 인덱스 (width * height) */
  index: Uint8Array
  palette: GifPalette
  /** 프레임 표시 시간(ms) */
  delay: number
  left: number
  top: number
  width: number
  height: number
}

const MAX_CODES = 4096

function assertGif(bytes: Uint8Array) {
  const signature = String.fromCharCode(...bytes.subarray(0, 6))
  if (signature !== 'GIF89a' && signature !== 'GIF87a') throw new Error('GIF 파일이 아닙니다.')
}

const u16 = (bytes: Uint8Array, at: number) => bytes[at] | (bytes[at + 1] << 8)

export function readGifInfo(bytes: Uint8Array): GifInfo {
  assertGif(bytes)
  return { width: u16(bytes, 6), height: u16(bytes, 8) }
}

/** GIF 의 프레임을 순서대로 하나씩 디코딩한다 */
export function* decodeGifFrames(bytes: Uint8Array): Generator<DecodedGifFrame> {
  assertGif(bytes)
  let p = 6

  const readPalette = (size: number): GifPalette => {
    const palette: GifPalette = new Array(size)
    for (let i = 0; i < size; i++, p += 3) palette[i] = [bytes[p], bytes[p + 1], bytes[p + 2]]
    return palette
  }
  /** 길이가 붙은 서브 블록들을 건너뛴다 */
  const skipSubBlocks = () => {
    for (let size = bytes[p++]; size > 0; size = bytes[p++]) p += size
  }
  /** 길이가 붙은 서브 블록들을 하나로 이어 붙인다 */
  const readSubBlocks = (): Uint8Array => {
    let total = 0
    for (let q = p, size = bytes[q]; size > 0; q += size + 1, size = bytes[q]) total += size
    const data = new Uint8Array(total)
    let offset = 0
    for (let size = bytes[p++]; size > 0; size = bytes[p++]) {
      data.set(bytes.subarray(p, p + size), offset)
      offset += size
      p += size
    }
    return data
  }

  // Logical Screen Descriptor
  const screenFlags = bytes[p + 4]
  p += 7
  const globalPalette = screenFlags & 0x80 ? readPalette(2 << (screenFlags & 7)) : null

  let delay = 0
  while (p < bytes.length) {
    const block = bytes[p++]
    if (block === 0x3b) return // trailer

    if (block === 0x21) {
      const label = bytes[p++]
      if (label === 0xf9) {
        // Graphic Control Extension: [size=4][flags][delay lo][delay hi][transparent index][0]
        delay = u16(bytes, p + 2) * 10
        p += 6
      } else {
        skipSubBlocks()
      }
      continue
    }

    if (block !== 0x2c) throw new Error('지원하지 않는 GIF 구조입니다.')

    // Image Descriptor
    const left = u16(bytes, p)
    const top = u16(bytes, p + 2)
    const width = u16(bytes, p + 4)
    const height = u16(bytes, p + 6)
    const imageFlags = bytes[p + 8]
    p += 9
    if (imageFlags & 0x40) throw new Error('인터레이스 GIF 는 지원하지 않습니다.')
    const palette = imageFlags & 0x80 ? readPalette(2 << (imageFlags & 7)) : globalPalette
    if (!palette) throw new Error('GIF 에 색상표가 없습니다.')

    const minCodeSize = bytes[p++]
    const index = lzwDecode(minCodeSize, readSubBlocks(), width * height)
    yield { index, palette, delay, left, top, width, height }
    delay = 0
  }
}

/** GIF 방식의 가변 길이 LZW 압축을 푼다 */
export function lzwDecode(minCodeSize: number, data: Uint8Array, pixelCount: number): Uint8Array {
  const out = new Uint8Array(pixelCount)
  const clearCode = 1 << minCodeSize
  const endCode = clearCode + 1

  const prefix = new Uint16Array(MAX_CODES)
  const suffix = new Uint8Array(MAX_CODES)
  const stack = new Uint8Array(MAX_CODES + 1)
  for (let code = 0; code < clearCode; code++) suffix[code] = code

  let codeSize = minCodeSize + 1
  let codeMask = (1 << codeSize) - 1
  let available = clearCode + 2
  let previous = -1
  let first = 0

  let bitBuffer = 0
  let bitCount = 0
  let read = 0
  let written = 0
  let top = 0

  while (written < pixelCount) {
    while (bitCount < codeSize && read < data.length) {
      bitBuffer |= data[read++] << bitCount
      bitCount += 8
    }
    if (bitCount < codeSize) break // 데이터가 끝남

    let code = bitBuffer & codeMask
    bitBuffer >>= codeSize
    bitCount -= codeSize

    if (code === clearCode) {
      codeSize = minCodeSize + 1
      codeMask = (1 << codeSize) - 1
      available = clearCode + 2
      previous = -1
      continue
    }
    if (code === endCode) break

    if (previous === -1) {
      // clear 직후의 첫 코드는 항상 단일 색상
      out[written++] = suffix[code]
      previous = code
      first = code
      continue
    }

    const incoming = code
    if (code >= available) {
      // 아직 표에 없는 코드(KwKwK): 직전 문자열 + 그 첫 글자
      stack[top++] = first
      code = previous
    }
    while (code >= clearCode) {
      stack[top++] = suffix[code]
      code = prefix[code]
    }
    first = suffix[code]
    stack[top++] = first

    if (available < MAX_CODES) {
      prefix[available] = previous
      suffix[available] = first
      available++
      if ((available & codeMask) === 0 && available < MAX_CODES) {
        codeSize++
        codeMask = (1 << codeSize) - 1
      }
    }
    previous = incoming

    while (top > 0 && written < pixelCount) out[written++] = stack[--top]
    top = 0
  }
  return out
}
