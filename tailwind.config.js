/** @type {import('tailwindcss').Config} */
export default {
  // hover 스타일은 마우스처럼 hover 가 가능한 기기에서만 적용 (터치 기기에서 눌린 채 남는 현상 방지)
  future: { hoverOnlyWhenSupported: true },
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // 로고(design/logo-source.png)에서 추출한 팔레트
      colors: {
        // 글래스 타일의 슬레이트 톤
        ink: {
          950: '#0b1117',
          900: '#10171e',
          850: '#151d26',
          800: '#1a232c',
          700: '#232e39',
          600: '#2f3c47',
          500: '#3f4e5b',
        },
        // 네온 글로우
        neon: {
          mint: '#6cf2a8',
          aqua: '#63e6dc',
        },
      },
      backgroundImage: {
        // 로고 배경처럼 좌상단에서 빛이 드는 슬레이트 그라데이션
        app: 'radial-gradient(130% 70% at 20% -10%, #33414c 0%, #212c37 40%, #151d26 78%, #10171e 100%)',
        // 민트 → 아쿠아 네온
        neon: 'linear-gradient(100deg, #6cf2a8 0%, #63e6dc 100%)',
        // 타임라인의 프레임 눈금
        frames:
          'repeating-linear-gradient(90deg, rgba(255,255,255,0.08) 0, rgba(255,255,255,0.08) 1px, transparent 1px, transparent 12px)',
      },
      boxShadow: {
        // 글래스 패널: 위쪽 하이라이트 + 깊은 그림자
        glass: 'inset 0 1px 0 0 rgba(255,255,255,0.07), 0 16px 32px -20px rgba(0,0,0,0.7)',
        // 네온 외곽선
        glow: '0 0 0 1px rgba(108,242,168,0.6), 0 0 18px -2px rgba(108,242,168,0.45)',
        // 주요 버튼의 번지는 빛
        'glow-lg': '0 0 30px -6px rgba(108,242,168,0.6), 0 10px 28px -14px rgba(99,230,220,0.55)',
      },
    },
  },
  plugins: [],
}
