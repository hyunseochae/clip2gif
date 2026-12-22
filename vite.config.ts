import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // 상대 경로 base: GitHub Pages 같은 하위 경로 배포에서도 그대로 동작
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // 매니페스트는 public/manifest.webmanifest 를 그대로 사용
      manifest: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,webp,webmanifest}'],
        // 홈 화면 설치용 큰 아이콘은 앱 실행에 필요 없으므로 오프라인 캐시에서 제외
        globIgnores: ['**/icons/icon-*.png', '**/icons/apple-touch-icon.png'],
      },
    }),
  ],
  worker: { format: 'es' },
  // 워커 안에서만 쓰이는 gifenc 를 미리 번들링해 둔다.
  // (그러지 않으면 dev 서버가 첫 변환 시점에 뒤늦게 발견하고 페이지를 새로고침해 선택한 영상이 사라진다)
  optimizeDeps: { include: ['gifenc'] },
})
