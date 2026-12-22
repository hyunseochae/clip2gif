import { describe, expect, it } from 'vitest'
import { pickQuantizeFormat } from './palette'

/** colors 가지 색이 반복되는 RGBA 프레임 */
function frameWithColors(colors: number, pixels = colors * 2) {
  const rgba = new Uint8ClampedArray(pixels * 4)
  for (let p = 0; p < pixels; p++) {
    const c = p % colors
    // rgb565 키가 서로 다르도록 상위 비트에 값을 넣는다
    rgba[p * 4] = (c & 0x1f) << 3
    rgba[p * 4 + 1] = ((c >> 5) & 0x1f) << 3
    rgba[p * 4 + 2] = ((c >> 10) & 0x1f) << 3
    rgba[p * 4 + 3] = 255
  }
  return rgba
}

describe('pickQuantizeFormat', () => {
  it('색 종류가 적으면 정밀한 rgb565', () => {
    expect(pickQuantizeFormat(frameWithColors(1))).toBe('rgb565')
    expect(pickQuantizeFormat(frameWithColors(300))).toBe('rgb565')
  })
  it('기준 개수까지는 rgb565, 하나라도 넘으면 rgb444', () => {
    expect(pickQuantizeFormat(frameWithColors(4096))).toBe('rgb565')
    expect(pickQuantizeFormat(frameWithColors(4097))).toBe('rgb444')
    expect(pickQuantizeFormat(frameWithColors(20000))).toBe('rgb444')
  })
  it('하위 비트만 다른 색은 같은 색으로 센다', () => {
    const rgba = new Uint8ClampedArray(8 * 4)
    for (let p = 0; p < 8; p++) rgba.set([200 + p, 96 + p, 48 + p, 255], p * 4) // 상위 5비트는 모두 같다
    expect(pickQuantizeFormat(rgba, 1)).toBe('rgb565')
  })
  it('기준 개수를 바꿀 수 있다', () => {
    expect(pickQuantizeFormat(frameWithColors(10), 9)).toBe('rgb444')
    expect(pickQuantizeFormat(frameWithColors(10), 10)).toBe('rgb565')
  })
})
