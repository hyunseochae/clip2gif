import { describe, expect, it } from 'vitest'
import { fullRange, initialRange, moveEnd, moveRange, moveStart } from './trim'

describe('initialRange', () => {
  it('긴 영상은 0~5초', () => {
    expect(initialRange(180)).toEqual({ start: 0, end: 5 })
  })
  it('5초보다 짧으면 전체', () => {
    expect(initialRange(3.2)).toEqual({ start: 0, end: 3.2 })
  })
})

describe('fullRange', () => {
  it('15초 이하면 영상 전체', () => {
    expect(fullRange(8.42)).toEqual({ start: 0, end: 8.42 })
  })
  it('15초를 넘으면 앞에서부터 15초', () => {
    expect(fullRange(15.04)).toEqual({ start: 0, end: 15 })
  })
})

describe('moveStart', () => {
  it('일반 이동', () => {
    expect(moveStart({ start: 0, end: 5 }, 2, 60)).toEqual({ start: 2, end: 5 })
  })
  it('0 미만으로 내려가지 않는다', () => {
    expect(moveStart({ start: 1, end: 5 }, -3, 60)).toEqual({ start: 0, end: 5 })
  })
  it('종료 지점을 넘지 못한다 (최소 0.1초)', () => {
    expect(moveStart({ start: 0, end: 5 }, 9, 60)).toEqual({ start: 4.9, end: 5 })
  })
  it('15초를 넘으면 종료 핸들을 끌고 온다', () => {
    expect(moveStart({ start: 20, end: 30 }, 10, 60)).toEqual({ start: 10, end: 25 })
  })
  it('0.1초 미세 조정에서 부동소수 오차가 쌓이지 않는다', () => {
    let r = { start: 0, end: 5 }
    for (let i = 0; i < 3; i++) r = moveStart(r, r.start + 0.1, 60)
    expect(r.start).toBe(0.3)
  })
})

describe('moveEnd', () => {
  it('일반 이동', () => {
    expect(moveEnd({ start: 0, end: 5 }, 8, 60)).toEqual({ start: 0, end: 8 })
  })
  it('영상 길이를 넘지 않는다', () => {
    expect(moveEnd({ start: 50, end: 55 }, 99, 60)).toEqual({ start: 50, end: 60 })
  })
  it('시작 지점 앞으로 가지 못한다 (최소 0.1초)', () => {
    expect(moveEnd({ start: 3, end: 5 }, 1, 60)).toEqual({ start: 3, end: 3.1 })
  })
  it('15초를 넘으면 시작 핸들을 밀어낸다', () => {
    expect(moveEnd({ start: 0, end: 5 }, 40, 60)).toEqual({ start: 25, end: 40 })
  })
  it('정확히 15초는 허용', () => {
    expect(moveEnd({ start: 0, end: 5 }, 15, 60)).toEqual({ start: 0, end: 15 })
  })
})

describe('moveRange', () => {
  it('길이를 유지하며 이동', () => {
    expect(moveRange({ start: 0, end: 5 }, 10, 60)).toEqual({ start: 10, end: 15 })
  })
  it('양 끝에서 멈춘다', () => {
    expect(moveRange({ start: 10, end: 15 }, 58, 60)).toEqual({ start: 55, end: 60 })
    expect(moveRange({ start: 10, end: 15 }, -4, 60)).toEqual({ start: 0, end: 5 })
  })
})
