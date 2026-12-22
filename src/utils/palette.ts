// 프레임마다 256색 팔레트를 만들 때 쓸 히스토그램 정밀도를 고른다.
//
// gifenc 의 quantize 는 색 히스토그램의 칸 수에 대해 제곱에 비례하는 시간이 걸린다.
// - rgb565(칸 최대 65,536개): 정밀하지만, 실제 촬영 영상처럼 노이즈로 색 종류가 많은 프레임에서는
//   프레임당 0.5~1초까지 느려진다.
// - rgb444(칸 최대 4,096개): 항상 빠르지만, 색 종류가 적고 매끈한 화면(그라데이션, 화면 녹화 등)에서는
//   팔레트가 거칠어져 띠(밴딩)가 생길 수 있다.
// 그래서 색 종류가 적으면 rgb565, 많으면 rgb444 를 쓴다. 어느 쪽이든 칸 수는 4,096개 이하로 묶인다.

export type QuantizeFormat = 'rgb565' | 'rgb444'

/** rgb565 기준 색 종류가 이 값 이하일 때만 정밀한 방식을 쓴다 (rgb444 의 최대 칸 수와 같게 맞춤) */
export const FINE_QUANTIZE_MAX_COLORS = 4096

export function pickQuantizeFormat(
  rgba: Uint8Array | Uint8ClampedArray,
  maxColors = FINE_QUANTIZE_MAX_COLORS,
): QuantizeFormat {
  const seen = new Uint8Array(65536)
  let count = 0
  for (let i = 0; i < rgba.length; i += 4) {
    // gifenc 의 rgb565 키와 같은 방식
    const key = ((rgba[i] << 8) & 0xf800) | ((rgba[i + 1] << 2) & 0x03e0) | (rgba[i + 2] >> 3)
    if (seen[key] === 0) {
      seen[key] = 1
      count += 1
      if (count > maxColors) return 'rgb444'
    }
  }
  return 'rgb565'
}
