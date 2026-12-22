import { describe, expect, it } from 'vitest'
import {
  baseMimeType,
  cameraErrorMessage,
  extensionForMime,
  pickRecorderMimeType,
} from './camera'

describe('pickRecorderMimeType', () => {
  it('MP4 를 지원하면 MP4 를 고른다', () => {
    expect(pickRecorderMimeType(() => true)).toBe('video/mp4')
  })
  it('MP4 를 지원하지 않으면 WebM', () => {
    expect(pickRecorderMimeType((t) => t === 'video/webm')).toBe('video/webm')
  })
  it('아무것도 지원하지 않으면 undefined (브라우저 기본값에 맡긴다)', () => {
    expect(pickRecorderMimeType(() => false)).toBeUndefined()
  })
  it('지원 여부 확인이 예외를 던져도 다음 후보로 넘어간다', () => {
    const isSupported = (t: string) => {
      if (t === 'video/mp4') throw new Error('boom')
      return true
    }
    expect(pickRecorderMimeType(isSupported)).toBe('video/webm')
  })
})

describe('baseMimeType / extensionForMime', () => {
  it('코덱 정보를 떼어낸다', () => {
    expect(baseMimeType('video/mp4;codecs=avc1.42E01E')).toBe('video/mp4')
    expect(baseMimeType('video/webm; codecs="vp9"')).toBe('video/webm')
    expect(baseMimeType('Video/WebM')).toBe('video/webm')
  })
  it('형식에 맞는 확장자', () => {
    expect(extensionForMime('video/mp4;codecs=vp9')).toBe('mp4')
    expect(extensionForMime('video/webm;codecs=vp8')).toBe('webm')
    expect(extensionForMime('')).toBe('webm')
  })
})

describe('cameraErrorMessage', () => {
  it('권한 거부', () => {
    expect(cameraErrorMessage({ name: 'NotAllowedError' })).toContain('권한')
  })
  it('카메라 없음', () => {
    expect(cameraErrorMessage({ name: 'NotFoundError' })).toContain('찾지 못했어요')
  })
  it('다른 앱이 사용 중', () => {
    expect(cameraErrorMessage({ name: 'NotReadableError' })).toContain('다른 앱')
  })
  it('알 수 없는 오류', () => {
    expect(cameraErrorMessage(new Error('?'))).toContain('다시 시도')
    expect(cameraErrorMessage(null)).toContain('다시 시도')
  })
})
