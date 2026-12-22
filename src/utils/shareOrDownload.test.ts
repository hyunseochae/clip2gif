import { describe, expect, it } from 'vitest'
import { MAX_GIF_NAME_LENGTH, defaultGifBaseName, gifFileName, sanitizeGifBaseName } from './shareOrDownload'

const FB = 'clip2gif-20261222-103015'

describe('defaultGifBaseName', () => {
  it('날짜·시각으로 이름을 만든다', () => {
    expect(defaultGifBaseName(new Date(2026, 11, 2, 9, 5, 7))).toBe('clip2gif-20261202-090507')
  })
})

describe('sanitizeGifBaseName', () => {
  it('평범한 이름(한글 포함)은 그대로 둔다', () => {
    expect(sanitizeGifBaseName('우리 강아지 점프', FB)).toBe('우리 강아지 점프')
  })

  it('끝의 .gif 는 떼어 낸다', () => {
    expect(sanitizeGifBaseName('cat.GIF', FB)).toBe('cat')
  })

  it('쓸 수 없는 문자는 _ 로 바꾼다', () => {
    expect(sanitizeGifBaseName('a/b\\c:d*e?f"g<h>i|j', FB)).toBe('a_b_c_d_e_f_g_h_i_j')
    expect(sanitizeGifBaseName('tab\there', FB)).toBe('tab here')
  })

  it('앞뒤 공백, 끝의 점, 앞의 점을 지운다', () => {
    expect(sanitizeGifBaseName('  hello...  ', FB)).toBe('hello')
    expect(sanitizeGifBaseName('.hidden', FB)).toBe('hidden')
  })

  it('비거나 쓸 글자가 없으면 기본 이름을 쓴다', () => {
    expect(sanitizeGifBaseName('', FB)).toBe(FB)
    expect(sanitizeGifBaseName('   ', FB)).toBe(FB)
    expect(sanitizeGifBaseName('.gif', FB)).toBe(FB)
    expect(sanitizeGifBaseName('...', FB)).toBe(FB)
  })

  it('최대 길이로 자른다 (글자 단위)', () => {
    expect(Array.from(sanitizeGifBaseName('가'.repeat(300), FB))).toHaveLength(MAX_GIF_NAME_LENGTH)
    expect(sanitizeGifBaseName('😀'.repeat(150), FB)).toBe('😀'.repeat(MAX_GIF_NAME_LENGTH))
  })
})

describe('gifFileName', () => {
  it('.gif 를 한 번만 붙인다', () => {
    expect(gifFileName('cat.gif', FB)).toBe('cat.gif')
    expect(gifFileName('', FB)).toBe(`${FB}.gif`)
  })
})
