import { describe, expect, it } from 'vitest'
import {
  TEXT_SIZE_MAX,
  TEXT_SIZE_MIN,
  clampTextCenter,
  compositeOverlay,
  flattenPalette,
  layoutText,
  textFontPx,
  textOutlinePx,
  wrapText,
} from './textOverlay'

/** 한 글자 = 10px 로 재는 가짜 측정 함수 */
const measure = (s: string) => Array.from(s).length * 10

describe('wrapText', () => {
  it('폭 안에 들어가면 한 줄', () => {
    expect(wrapText('hello', 100, measure)).toEqual(['hello'])
  })

  it('띄어쓰기가 있으면 단어 단위로 나눈다', () => {
    expect(wrapText('aaa bbb ccc', 70, measure)).toEqual(['aaa bbb', 'ccc'])
  })

  it('띄어쓰기가 없으면 글자 단위로 나눈다', () => {
    expect(wrapText('가나다라마바', 30, measure)).toEqual(['가나다', '라마바'])
  })

  it('입력한 줄바꿈은 지키고, 앞뒤 빈 줄은 지운다', () => {
    expect(wrapText('\n첫 줄\n\n셋째 줄\n', 1000, measure)).toEqual(['첫 줄', '', '셋째 줄'])
  })

  it('비어 있으면 줄이 없다', () => {
    expect(wrapText('   ', 100, measure)).toEqual([])
    expect(wrapText('', 100, measure)).toEqual([])
  })

  it('한 글자도 안 들어가는 좁은 폭에서도 멈추지 않는다', () => {
    expect(wrapText('abc', 1, measure)).toEqual(['a', 'b', 'c'])
  })
})

describe('textFontPx / textOutlinePx', () => {
  it('GIF 가로에 비례하고, 범위를 벗어난 크기는 제한한다', () => {
    expect(textFontPx(0.1, 480)).toBe(48)
    expect(textFontPx(1, 480)).toBe(Math.round(TEXT_SIZE_MAX * 480))
    expect(textFontPx(0, 480)).toBe(Math.round(TEXT_SIZE_MIN * 480))
    expect(textFontPx(0.05, 40)).toBe(8)
  })

  it('테두리를 끄면 0', () => {
    expect(textOutlinePx(48, false)).toBe(0)
    expect(textOutlinePx(48, true)).toBeGreaterThan(0)
  })
})

describe('layoutText', () => {
  it('줄 수와 가장 긴 줄로 글 상자 크기를 구한다', () => {
    const layout = layoutText({ text: 'ab\nabcd', size: 0.1, outline: false }, 200, measure)
    expect(layout.lines).toEqual(['ab', 'abcd'])
    expect(layout.fontPx).toBe(20)
    expect(layout.boxWidth).toBe(40)
    expect(layout.boxHeight).toBe(2 * layout.lineHeight)
  })

  it('테두리 두께만큼 상자가 커진다', () => {
    const plain = layoutText({ text: 'ab', size: 0.1, outline: false }, 200, measure)
    const outlined = layoutText({ text: 'ab', size: 0.1, outline: true }, 200, measure)
    expect(outlined.boxWidth - plain.boxWidth).toBe(outlined.outlinePx * 2)
  })
})

describe('clampTextCenter', () => {
  const gif = { width: 200, height: 100 }

  it('안쪽이면 그대로', () => {
    expect(clampTextCenter(0.5, 0.5, { width: 40, height: 20 }, gif)).toEqual({ x: 0.5, y: 0.5 })
  })

  it('글 상자가 밖으로 나가지 않게 막는다', () => {
    expect(clampTextCenter(0, 1, { width: 40, height: 20 }, gif)).toEqual({ x: 0.1, y: 0.9 })
  })

  it('상자가 GIF 보다 크면 가운데', () => {
    expect(clampTextCenter(0.1, 0.1, { width: 300, height: 100 }, gif)).toEqual({ x: 0.5, y: 0.5 })
  })
})

describe('compositeOverlay', () => {
  it('투명한 곳은 팔레트 색, 불투명한 곳은 오버레이 색, 반투명은 섞는다', () => {
    const palette = flattenPalette([
      [0, 0, 0],
      [200, 100, 50],
    ])
    const index = new Uint8Array([0, 1, 1])
    const overlay = new Uint8ClampedArray([
      255, 255, 255, 0, // 투명
      10, 20, 30, 255, // 불투명
      0, 0, 0, 128, // 반투명 검정
    ])
    const out = new Uint8ClampedArray(12)
    compositeOverlay(index, palette, overlay, out)
    expect(Array.from(out)).toEqual([0, 0, 0, 255, 10, 20, 30, 255, 100, 50, 25, 255])
  })
})
