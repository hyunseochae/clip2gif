import { describe, expect, it } from 'vitest'
import { buildTimestamps, frameDelay, outputSize } from './timestamps'

describe('buildTimestamps', () => {
  it('정방향: start 부터 1/fps 간격, end 는 포함하지 않는다', () => {
    expect(buildTimestamps({ start: 0, end: 0.5 }, 10, 1, 'normal')).toEqual([0, 0.1, 0.2, 0.3, 0.4])
  })
  it('프레임 수 = 구간 길이 * fps / speed', () => {
    expect(buildTimestamps({ start: 2, end: 7 }, 15, 1, 'normal')).toHaveLength(75)
    expect(buildTimestamps({ start: 2, end: 7 }, 15, 2, 'normal')).toHaveLength(38)
    expect(buildTimestamps({ start: 2, end: 7 }, 15, 0.5, 'normal')).toHaveLength(150)
  })
  it('속도 2x 는 간격이 두 배', () => {
    expect(buildTimestamps({ start: 1, end: 2 }, 10, 2, 'normal')).toEqual([1, 1.2, 1.4, 1.6, 1.8])
  })
  it('모든 시각은 [start, end) 범위 안', () => {
    const ts = buildTimestamps({ start: 3.3, end: 18.3 }, 20, 0.5, 'normal')
    expect(ts).toHaveLength(600)
    expect(Math.min(...ts)).toBe(3.3)
    expect(Math.max(...ts)).toBeLessThan(18.3)
  })
  it('역방향: 정방향의 역순', () => {
    expect(buildTimestamps({ start: 0, end: 0.4 }, 10, 1, 'reverse')).toEqual([0.3, 0.2, 0.1, 0])
  })
  it('부메랑: 양 끝 프레임을 중복하지 않는다', () => {
    expect(buildTimestamps({ start: 0, end: 0.4 }, 10, 1, 'boomerang')).toEqual([
      0, 0.1, 0.2, 0.3, 0.2, 0.1,
    ])
  })
  it('부메랑: 프레임이 2장 이하면 정방향과 같다', () => {
    expect(buildTimestamps({ start: 0, end: 0.2 }, 10, 1, 'boomerang')).toEqual([0, 0.1])
  })
  it('아주 짧은 구간도 최소 1프레임', () => {
    expect(buildTimestamps({ start: 4, end: 4.01 }, 10, 1, 'normal')).toEqual([4])
  })
  it('잘못된 구간은 빈 배열', () => {
    expect(buildTimestamps({ start: 5, end: 5 }, 10, 1, 'normal')).toEqual([])
  })
})

describe('frameDelay', () => {
  it('1000 / fps 반올림', () => {
    expect(frameDelay(10)).toBe(100)
    expect(frameDelay(15)).toBe(67)
    expect(frameDelay(20)).toBe(50)
  })
})

describe('outputSize', () => {
  it('비율 유지', () => {
    expect(outputSize(1920, 1080, 480)).toEqual({ width: 480, height: 270 })
    expect(outputSize(1080, 1920, 320)).toEqual({ width: 320, height: 569 })
  })
  it('원본보다 확대하지 않는다', () => {
    expect(outputSize(240, 160, 640)).toEqual({ width: 240, height: 160 })
  })
})
