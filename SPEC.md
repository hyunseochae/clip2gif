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
│   │   ├── gifEncoder.worker.ts # gifenc 기반 백그라운드 GIF 인코딩 워커
│   │   ├── gifCrop.worker.ts    # 완성된 GIF 를 잘라 다시 기록하는 워커
│   │   └── gifText.worker.ts    # 완성된 GIF 의 모든 프레임에 텍스트 이미지를 덮는 워커
│   ├── utils/
│   │   ├── frameExtractor.ts    # <video> + <canvas> 기반 구간 프레임 추출기
│   │   ├── timeFormat.ts        # 초 -> MM:SS.s 포맷팅 유틸
│   │   ├── shareOrDownload.ts   # 파일 다운로드 및 Web Share API 래퍼
│   │   ├── camera.ts            # 카메라 촬영 지원 여부, 녹화 형식 선택, 오류 문구
│   │   ├── palette.ts           # 프레임별 팔레트 생성 정밀도 선택 (속도/화질)
│   │   ├── crop.ts              # 자르기 영역 계산 (이동, 크기 조절, 비율 고정)
│   │   ├── gifDecode.ts         # GIF 디코더 (LZW), 프레임 단위 스트리밍
│   │   ├── gifCrop.ts           # GIF 자르기 (디코딩 → 영역 추출 → 같은 팔레트로 재기록)
│   │   ├── textOverlay.ts       # 텍스트 줄바꿈·배치·위치 제한·픽셀 합성 (순수 함수)
│   │   ├── textRender.ts        # 텍스트를 canvas 에 그리기 (미리보기와 결과 공용)
│   │   ├── gifText.ts           # GIF 텍스트 넣기 (디코딩 → 합성 → 팔레트 재생성 → 기록)
│   │   └── gifJobClient.ts      # 자르기·텍스트 워커 공통 실행부 (진행률, 취소)
│   ├── hooks/
│   │   └── useGifConverter.ts   # 프레임 추출 + 워커 인코딩 상태 관리 훅
│   └── components/
│       ├── UploadZone.tsx       # 파일 업로드, [지금 만들기] 버튼, 라이브 포토 팁 안내
│       ├── CameraRecorder.tsx   # 카메라 촬영 화면 (getUserMedia + MediaRecorder)
│       ├── VideoPreview.tsx     # 선택 구간 자동 루프 비디오 플레이어
│       ├── TimelineTrimmer.tsx  # 듀얼 핸들 구간 선택 슬라이더 + ±0.1s 미세조정
│       ├── OptionsPanel.tsx     # FPS, 해상도, 속도, 재생 방식 설정 UI
│       ├── ResultModal.tsx      # 변환 결과 미리보기, 용량 표시, 자르기, 저장/공유
│       ├── GifCropper.tsx       # GIF 자르기 화면 (영역 선택, 비율 프리셋)
│       └── TextEditor.tsx       # 텍스트 넣기 화면 (입력, 색, 테두리, 크기, 끌어서 위치 이동)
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
   - `quantize`는 색 히스토그램 칸 수의 제곱에 비례해 느려지므로, 프레임의 색 종류(rgb565 기준)가 4,096개 이하면 `rgb565`, 넘으면 `rgb444` 히스토그램으로 팔레트를 생성(`pickQuantizeFormat`). 픽셀을 팔레트에 맞추는 `applyPalette`는 항상 `rgb565`로 수행. (노이즈가 많은 실제 촬영 영상에서 프레임당 0.5~1초 걸리던 것을 0.1초 이내로 유지)
   - 프레임 딜레이: `Math.round(1000 / fps)` ms.
   - 모든 프레임 완료 후 `gif.finish()` 호출하여 `Blob(type: 'image/gif')` 반환.

### 3.3. iOS Safari 대응 및 예외 처리
- **인라인 재생 필수:** `<video>` 태그에 반드시 `playsInline`, `muted` 속성을 추가하여 아이폰에서 전체 화면 플레이어로 강제 전환되는 현상 방지.
- **변환 취소:** `AbortController`를 사용해 변환 도중 취소 버튼 클릭 시 `seek` 루프 중단 및 Worker 종료.
- **공유 기능:** `navigator.canShare({ files: [gifFile] })` 지원 시 네이티브 공유 시트 호출, 미지원 환경에서는 일반 파일 다운로드로 폴백.
- **저장 위치 선택:** File System Access API(`window.showSaveFilePicker`, Chrome·Edge 데스크톱)를 지원하면 저장 대화상자로 위치와 이름을 고르고, 미지원(iOS Safari, Firefox, 대부분의 모바일)이면 `<a download>`로 폴백. 파일 이름 정리는 순수 함수 `sanitizeGifBaseName`으로 분리.

### 3.4. 지금 만들기 - 카메라 촬영 (`CameraRecorder` + `camera.ts`)
- **카메라 열기:** `navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal }, width: { ideal: 1280 }, height: { ideal: 720 } } })`. HTTPS(또는 localhost)에서만 동작하며, 미지원 환경에서는 버튼을 숨김(`isCameraSupported`).
- **미리보기:** `<video playsInline muted autoPlay>`에 `srcObject`로 연결. 전면 카메라·웹캠은 미리보기만 좌우 반전하고 녹화 결과는 반전하지 않음.
- **녹화:** `MediaRecorder` 사용. 형식은 `video/mp4` → `video/webm` 순으로 `isTypeSupported`를 확인해 선택하고, 코덱은 브라우저에 맡김. (MP4는 Safari의 기본 형식이며 Chrome에서도 길이 정보가 정확하고 seek가 빠름)
- **길이 제한:** 타이머로 경과 시간을 재서 `MAX_RECORD_SECONDS`(15초)에 자동 종료. 실수 방지를 위해 0.5초 이내에는 종료 불가.
- **결과 전달:** 녹화 Blob을 `File`로 감싸 기존 편집 파이프라인에 그대로 전달. 촬영 길이를 함께 넘겨, 브라우저가 `duration`을 `Infinity`로 보고할 때 대신 사용하고, 초기 구간은 `fullRange`(전체 선택)로 설정.
- **정리:** 화면을 닫거나 카메라를 전환하거나 촬영이 끝나면 `stream.getTracks().forEach(t => t.stop())`으로 카메라를 반드시 끔. 진행 중이던 녹화는 버림.
- **예외 처리:** 프레임이 담기지 않은 녹화(`MIN_RECORDING_BYTES` 미만)는 실패로 처리해 다시 촬영하도록 안내. `getUserMedia` 오류는 `cameraErrorMessage`로 사용자 문구로 변환.

### 3.5. GIF 자르기 (`GifCropper` + `crop.ts` + `gifDecode.ts` + `gifCrop.ts`)
- **방식:** 영상을 다시 변환하지 않고 완성된 GIF 바이트를 직접 처리. 프레임을 한 장씩 LZW 디코딩해 팔레트 인덱스 배열을 얻고, 선택 영역의 행만 잘라낸 뒤 **같은 팔레트**로 `gif.writeFrame`에 다시 기록. 색을 다시 줄이지 않으므로 화질 손실이 없고, 영상 seek가 없어 빠름.
- **메모리:** 디코더는 제너레이터로 프레임을 하나씩 내보내고 즉시 인코딩하므로 전체 프레임을 쌓아 두지 않음. 처리는 `gifCrop.worker.ts`에서 수행하고 GIF 버퍼는 Transferable로 전달.
- **대상 GIF:** 이 앱이 만든 GIF(프레임마다 전체 화면, 인터레이스 없음)만 다룸. 그 외 구조는 오류 처리.
- **영역 계산:** `moveCrop`, `resizeCrop`(반대쪽 모서리 고정, 최소 32px, 비율 고정 지원), `fitAspect`, `roundCrop`을 순수 함수로 분리해 단위 테스트. 화면 좌표 이동량은 표시 배율로 나눠 GIF 픽셀로 환산.
- **조작:** Pointer Events + `touch-action: none`. 모서리 핸들의 터치 영역은 44px.
- **상태:** `ResultModal`이 원본 결과와 현재(잘라낸) 결과를 따로 보관. 자르기는 항상 원본에서 다시 수행하므로 `다시 자르기`·`원본으로`가 가능. 진행 중 취소는 `AbortController`로 워커 종료.

### 3.6. 텍스트 넣기 (`TextEditor` + `textOverlay.ts` + `textRender.ts` + `gifText.ts`)
- **글자 그리기:** 메인 스레드의 `<canvas>`에 GIF 원래 크기로 글자를 그림(기기 글꼴로 한글 표시, `strokeText` 테두리 + `fillText`). 같은 함수(`drawTextOverlay`)로 편집 미리보기도 그리고, CSS로 확대·축소해 GIF 위에 겹쳐 보여주므로 보이는 그대로 저장됨.
- **합성:** `getImageData`로 얻은 텍스트 RGBA를 Transferable로 `gifText.worker.ts`에 넘김. 워커는 프레임을 하나씩 디코딩 → 팔레트 색으로 풀면서 텍스트를 알파 합성(`compositeOverlay`) → 글자 색이 원래 팔레트에 없을 수 있으므로 변환 때와 같은 방식(`quantize` + `pickQuantizeFormat`)으로 팔레트를 다시 만들어 기록. 프레임별 표시 시간은 유지.
- **배치 계산:** 줄바꿈(`wrapText`), 글 상자 크기(`layoutText`), 위치 제한(`clampTextCenter`)은 측정 함수를 주입받는 순수 함수로 분리해 단위 테스트. 위치·크기는 GIF 크기 대비 비율로 저장해 자르기로 크기가 바뀌어도 그대로 다시 적용.
- **상태:** 원본 → 자르기(`cropped`) → 텍스트(`current`) 순서로 항상 다시 만듦. 다시 자르면 넣어 둔 텍스트를 새 크기에 자동으로 다시 넣고, 진행률은 두 단계로 나눠 표시.
