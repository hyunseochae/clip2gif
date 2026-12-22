import { describe, expect, it } from 'vitest'
import {
  cropIndexedFrame,
  fitAspect,
  fullCrop,
  isFullCrop,
  minCropSize,
  moveCrop,
  resizeCrop,
  roundCrop,
} from './crop'

const bounds = { width: 480, height: 270 }

describe('fitAspect', () => {
  it('가로로 긴 원본에서 1:1 은 세로를 꽉 채우고 가운데 정렬', () => {
    expect(fitAspect(bounds, 1)).toEqual({ x: 105, y: 0, width: 270, height: 270 })
  })
  it('세로로 긴 원본에서 16:9 는 가로를 꽉 채운다', () => {
    expect(fitAspect({ width: 270, height: 480 }, 16 / 9)).toEqual({
      x: 0,
      y: (480 - 270 / (16 / 9)) / 2,
      width: 270,
      height: 270 / (16 / 9),
    })
  })
  it('원본과 같은 비율이면 전체', () => {
    expect(fitAspect(bounds, 16 / 9)).toEqual(fullCrop(bounds))
  })
})

describe('moveCrop', () => {
  const rect = { x: 100, y: 50, width: 200, height: 100 }
  it('크기를 유지하며 이동', () => {
    expect(moveCrop(rect, 30, -20, bounds)).toEqual({ x: 130, y: 30, width: 200, height: 100 })
  })
  it('원본 밖으로 나가지 않는다', () => {
    expect(moveCrop(rect, 999, 999, bounds)).toEqual({ x: 280, y: 170, width: 200, height: 100 })
    expect(moveCrop(rect, -999, -999, bounds)).toEqual({ x: 0, y: 0, width: 200, height: 100 })
  })
})

describe('resizeCrop (자유 비율)', () => {
  const rect = { x: 100, y: 50, width: 200, height: 100 }
  it('오른쪽 아래 핸들: 왼쪽 위가 고정', () => {
    expect(resizeCrop(rect, 'se', 40, 20, bounds, null)).toEqual({ x: 100, y: 50, width: 240, height: 120 })
  })
  it('왼쪽 위 핸들: 오른쪽 아래가 고정', () => {
    expect(resizeCrop(rect, 'nw', -40, 10, bounds, null)).toEqual({ x: 60, y: 60, width: 240, height: 90 })
  })
  it('오른쪽 위 / 왼쪽 아래 핸들', () => {
    expect(resizeCrop(rect, 'ne', 10, -10, bounds, null)).toEqual({ x: 100, y: 40, width: 210, height: 110 })
    expect(resizeCrop(rect, 'sw', 10, -10, bounds, null)).toEqual({ x: 110, y: 50, width: 190, height: 90 })
  })
  it('원본 밖으로 늘어나지 않는다', () => {
    expect(resizeCrop(rect, 'se', 999, 999, bounds, null)).toEqual({ x: 100, y: 50, width: 380, height: 220 })
    expect(resizeCrop(rect, 'nw', -999, -999, bounds, null)).toEqual({ x: 0, y: 0, width: 300, height: 150 })
  })
  it('최소 크기보다 작아지지 않고, 반대쪽 모서리를 넘어가지 않는다', () => {
    expect(resizeCrop(rect, 'se', -999, -999, bounds, null)).toEqual({ x: 100, y: 50, width: 32, height: 32 })
    expect(resizeCrop(rect, 'nw', 999, 999, bounds, null)).toEqual({ x: 268, y: 118, width: 32, height: 32 })
  })
})

describe('resizeCrop (비율 고정)', () => {
  const square = { x: 100, y: 50, width: 100, height: 100 }
  it('비율을 유지하며 커진다', () => {
    const r = resizeCrop(square, 'se', 50, 10, bounds, 1)
    expect(r).toEqual({ x: 100, y: 50, width: 150, height: 150 })
  })
  it('원본에 닿으면 비율을 지킨 채 멈춘다', () => {
    const r = resizeCrop(square, 'se', 999, 999, bounds, 1)
    // 아래쪽 여유(220)가 오른쪽 여유(380)보다 작으므로 220 에서 멈춘다
    expect(r).toEqual({ x: 100, y: 50, width: 220, height: 220 })
  })
  it('왼쪽 위로 끌어도 비율 유지', () => {
    const r = resizeCrop(square, 'nw', -30, -5, bounds, 1)
    expect(r.width).toBeCloseTo(130)
    expect(r.height).toBeCloseTo(130)
    expect(r.x + r.width).toBeCloseTo(200)
    expect(r.y + r.height).toBeCloseTo(150)
  })
  it('16:9 비율', () => {
    const wide = { x: 0, y: 0, width: 160, height: 90 }
    const r = resizeCrop(wide, 'se', 160, 0, bounds, 16 / 9)
    expect(r.width).toBeCloseTo(320)
    expect(r.height).toBeCloseTo(180)
  })
})

describe('roundCrop / isFullCrop / minCropSize', () => {
  it('정수 픽셀로 반올림하고 범위 안에 둔다', () => {
    expect(roundCrop({ x: 10.4, y: 20.6, width: 100.5, height: 50.2 }, bounds)).toEqual({
      x: 10,
      y: 21,
      width: 101,
      height: 50,
    })
    expect(roundCrop({ x: 400.6, y: 0, width: 79.6, height: 270.4 }, bounds)).toEqual({
      x: 400,
      y: 0,
      width: 80,
      height: 270,
    })
  })
  it('전체 영역 판별', () => {
    expect(isFullCrop(fullCrop(bounds), bounds)).toBe(true)
    expect(isFullCrop({ x: 0, y: 0, width: 479, height: 270 }, bounds)).toBe(false)
  })
  it('원본이 아주 작으면 최소 크기도 줄어든다', () => {
    expect(minCropSize(bounds)).toBe(32)
    expect(minCropSize({ width: 20, height: 100 })).toBe(20)
  })
})

describe('cropIndexedFrame', () => {
  it('지정한 영역의 픽셀만 남긴다', () => {
    // 4x3 프레임
    const frame = Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    expect([...cropIndexedFrame(frame, 4, { x: 1, y: 1, width: 2, height: 2 })]).toEqual([5, 6, 9, 10])
    expect([...cropIndexedFrame(frame, 4, { x: 0, y: 0, width: 4, height: 3 })]).toEqual([...frame])
  })
})
