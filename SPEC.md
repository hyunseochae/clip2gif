# Technical Specification: Clip2GIF (Web / PWA)

## 1. 기술 스택 (Tech Stack)
- **Framework:** React 18+ with TypeScript
- **Build Tool:** Vite (정적 사이트 배포 용이: Vercel, Cloudflare Pages, GitHub Pages)
- **Styling:** Tailwind CSS (모바일 우선 반응형, 다크 모드 기본 지원)
- **Icons:** `lucide-react`
- **GIF Encoding:** `gifenc` (초경량, 고속 256색 팔레트 양자화 지원, COOP/COEP 헤더 불필요)
- **PWA:** `vite-plugin-pwa`

> **왜 `ffmpeg.wasm` 대신 `<video>` + `<canvas>` + `gifenc`인가?**
> 1. `ffmpeg.wasm`은 멀티스레드 구동 시 `SharedArrayBuffer`를 위한 COOP/COEP 서버 헤더가 필수적이며, 30MB 이상의 WASM 로딩과 모바일 Safari 메모리 초과(OOM) 위험이 큼.
> 2. 브라우저 네이티브 `<video>` 디코더로 선택된 구간의 타임스탬프만 `seek`하여 리사이징된 `<canvas>`에서 프레임을 뽑고, `Web Worker` 내의 `gifenc`로 인코딩하면 **긴 영상(수백 MB)도 메모리 부담 없이 매우 빠르게 변환** 가능.

---

## 2. 디렉토리 구조 (Project Structure)
```text
clip2gif/
├── public/
│   ├── manifest.webmanifest
│   └── icons/                   # PWA 아이콘 (192x192, 512x512)
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── types/
│   │   └── gif.ts               # GifOptions, TrimRange, ConversionProgress 타입
│   ├── workers/
│   │   └── gifEncoder.worker.ts # gifenc 기반 백그라운드 GIF 인코딩 워커
│   ├── utils/
│   │   ├── frameExtractor.ts    # <video> + <canvas> 기반 구간 프레임 추출기
│   │   ├── timeFormat.ts        # 초 -> MM:SS.s 포맷팅 유틸
│   │   └── shareOrDownload.ts   # 파일 다운로드 및 Web Share API 래퍼
│   ├── hooks/
│   │   └── useGifConverter.ts   # 프레임 추출 + 워커 인코딩 상태 관리 훅
│   └── components/
│       ├── UploadZone.tsx       # 파일 업로드 및 라이브 포토 팁 안내
│       ├── VideoPreview.tsx     # 선택 구간 자동 루프 비디오 플레이어
│       ├── TimelineTrimmer.tsx  # 듀얼 핸들 구간 선택 슬라이더 + ±0.1s 미세조정
│       ├── OptionsPanel.tsx     # FPS, 해상도, 속도, 재생 방식 설정 UI
│       └── ResultModal.tsx      # 변환 결과 미리보기, 용량 표시, 저장/공유
├── index.html
├── package.json
├── tailwind.config.js
└── vite.config.ts
```

---

## 3. 핵심 기술 구현 상세

### 3.1. 긴 영상 구간 선택 및 미리보기 (`TimelineTrimmer` & `VideoPreview`)
- **메모리 효율적 로드:** `URL.createObjectURL(file)`을 사용하여 파일을 메모리에 복사하지 않고 브라우저가 직접 스트리밍 디코딩하도록 처리. 컴포넌트 언마운트 또는 새 파일 선택 시 반드시 `URL.revokeObjectURL()` 호출.
- **최대 길이 제약 (`MAX_DURATION = 15`초):**
  - 영상 로드 시 `end = Math.min(duration, 5)`로 초기 구간 설정.
  - 사용자가 종료 핸들을 드래그해 `end - start > 15`가 되면, 시작 핸들을 함께 밀어내거나 15초에서 고정(Clamping).
- **구간 루프 재생:** `<video>`의 `timeupdate` 이벤트에서 `video.currentTime >= end`가 되면 즉시 `video.currentTime = start`로 되돌려 선택 구간만 반복 재생.

### 3.2. 프레임 추출 및 GIF 인코딩 파이프라인 (`frameExtractor.ts` + `gifEncoder.worker.ts`)
1. **타임스탬프 배열 생성:**
   - 선택 구간(`[start, end]`), `fps`, `playbackSpeed`를 기반으로 추출할 시간 목록(`timestamps: number[]`) 계산.
   - `interval = playbackSpeed / fps`
   - `Reverse`: 배열 역순 정렬.
   - `Boomerang`: 정방향 배열 + 끝/시작 중복을 제외한 역방향 배열 결합.
2. **프레임 추출 (메인 스레드):**
   - 숨겨진 `<video>` 요소(또는 오프스크린 복제본)를 `timestamps[i]`로 `seek`하고 `seeked` 이벤트 대기.
   - 목표 해상도(`targetWidth`, 비율 유지된 `targetHeight`)로 설정된 `<canvas>`에 `drawImage` 수행.
   - `ctx.getImageData(0, 0, width, height)`로 RGBA 픽셀 데이터 획득.
3. **인코딩 (Web Worker - `gifenc`):**
   - 추출된 `Uint8ClampedArray` 버퍼를 `Transferable`로 Worker에 전달 (메모리 복사 비용 제로).
   - Worker 내부에서 `quantize(data, 256)`로 팔레트 생성 후 `applyPalette`, `gif.writeFrame(...)` 호출.
   - 프레임 딜레이: `Math.round(1000 / fps)` ms.
   - 모든 프레임 완료 후 `gif.finish()` 호출하여 `Blob(type: 'image/gif')` 반환.

### 3.3. iOS Safari 대응 및 예외 처리
- **인라인 재생 필수:** `<video>` 태그에 반드시 `playsInline`, `muted` 속성을 추가하여 아이폰에서 전체 화면 플레이어로 강제 전환되는 현상 방지.
- **변환 취소:** `AbortController`를 사용해 변환 도중 취소 버튼 클릭 시 `seek` 루프 중단 및 Worker 종료.
- **공유 기능:** `navigator.canShare({ files: [gifFile] })` 지원 시 네이티브 공유 시트 호출, 미지원 환경에서는 일반 파일 다운로드로 폴백.