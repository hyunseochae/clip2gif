<p align="center">
  <img src="public/icons/icon-192.png" width="96" height="96" alt="Clip2GIF 로고" />
</p>

<h1 align="center">Clip2GIF</h1>

<p align="center">
  긴 동영상에서 원하는 구간만 잘라 브라우저 안에서 바로 GIF로 변환하는 웹앱(PWA)
  <br />
  <a href="https://hyunseochae.github.io/clip2gif/"><b>바로 사용하기 →</b></a>
</p>

## 특징

- **지금 만들기** — 카메라로 그 자리에서 찍은 영상을 곧바로 GIF로 만들 수 있습니다.
- **GIF 자르기** — 완성된 GIF에서 원하는 영역만 남겨 프레임 크기를 바꿀 수 있습니다. (화질 손실 없음)
- **텍스트 넣기** — 완성된 GIF 위에 글자를 올릴 수 있습니다. 색·테두리·크기를 고르고 끌어서 위치를 옮깁니다.
- **업로드 없음** — 영상은 서버로 전송되지 않고, 변환 전 과정이 내 기기의 브라우저 안에서 끝납니다.
- **설치·로그인·워터마크 없음** — 주소만 열면 바로 쓸 수 있습니다.
- **긴 영상도 가볍게** — 영상 전체를 메모리에 올리지 않고, 선택한 구간의 프레임만 한 장씩 뽑아 인코딩합니다.
- **홈 화면에 추가** — 휴대폰에서 홈 화면에 추가하면 앱처럼 전체 화면으로 열리고, 오프라인에서도 동작합니다.
- **반응형** — 휴대폰에서는 한 손 조작용 1단 화면, 컴퓨터에서는 넓은 2단 화면으로 표시됩니다.

## 사용 방법

1. 동영상을 선택하거나 화면에 끌어다 놓습니다. (MP4, MOV, WebM 등 브라우저가 재생할 수 있는 형식)
   - 또는 **지금 만들기**를 눌러 카메라로 바로 촬영합니다. (최대 15초, 소리는 녹음하지 않습니다)
2. 타임라인의 양쪽 핸들을 끌어 구간을 고릅니다. 최대 15초까지 선택할 수 있습니다.
   - `−` / `+` 버튼으로 시작·종료 지점을 0.1초씩 조정할 수 있습니다.
   - 선택 영역 가운데를 끌면 길이를 유지한 채 구간이 통째로 이동합니다.
3. 옵션을 고릅니다.

   | 옵션 | 선택지 (굵은 글씨가 기본값) |
   | --- | --- |
   | 프레임 속도 | 10 / **15** / 20 FPS |
   | 해상도 (가로) | 320px / **480px** / 640px |
   | 재생 속도 | 0.5x / **1.0x** / 1.5x / 2.0x |
   | 재생 방식 | **정방향** / 역방향 / 부메랑 |

4. **GIF로 변환하기**를 누르고, 완성된 GIF를 다운로드하거나 공유합니다.
   - 결과 화면의 **자르기**로 원하는 영역만 남길 수 있습니다. 비율은 자유 / 1:1 / 4:3 / 16:9 / 9:16 중에서 고르고, **원본으로** 되돌릴 수도 있습니다.
   - **텍스트**로 GIF 위에 글자를 넣을 수 있습니다. 미리보기를 끌어 위치를 옮기고, 넣은 뒤에 다시 잘라도 글자는 그대로 따라옵니다.
   - 저장 전에 **파일 이름**을 바꿀 수 있고, Chrome·Edge 데스크톱에서는 저장할 위치도 고를 수 있습니다.

> 아이폰 라이브 포토는 사진 앱에서 `···` → `비디오로 저장` 후 선택해 주세요.

## 동작 원리

`ffmpeg.wasm` 없이 브라우저 기본 기능만으로 변환합니다.

1. 선택 구간·FPS·재생 속도·재생 방식으로 추출할 프레임 시각 목록을 계산합니다.
2. 숨겨진 `<video>`를 각 시각으로 이동(seek)시키고, 목표 해상도의 `<canvas>`에 그려 픽셀을 읽습니다.
3. 픽셀 버퍼를 복사 없이(Transferable) Web Worker로 넘기고, [`gifenc`](https://github.com/mattdesl/gifenc)로 256색 양자화 후 GIF에 한 프레임씩 기록합니다.

이 방식은 수십 MB짜리 WASM을 내려받을 필요가 없고, 특별한 서버 헤더(COOP/COEP) 없이 정적 호스팅만으로 동작하며, 모바일 브라우저의 메모리 한도에도 잘 걸리지 않습니다.

## 개발

Node.js LTS 버전(22.12 이상, 24, 26)이 필요합니다.

```bash
npm install
npm run dev      # 개발 서버 (http://localhost:5173)
npm test         # 단위 테스트
npm run build    # 타입 체크 + 프로덕션 빌드 (dist/)
npm run preview  # 빌드 결과 미리보기
npm run icons    # design/logo-source.png 에서 로고·아이콘 다시 생성
```

- `tailwind.config.js`를 수정한 뒤에는 개발 서버를 재시작해야 반영됩니다.
- Windows에서는 테스트를 `npx vitest`가 아닌 `npm test`로 실행하세요. (드라이브 문자 대소문자 문제를 피하는 래퍼를 거칩니다.)

### 기술 스택

React · TypeScript · Vite · Tailwind CSS · gifenc · lucide-react · vite-plugin-pwa · Vitest

### 구조

```text
src/
├── App.tsx                      # 화면 구성과 상태
├── components/                  # 업로드, 카메라 촬영, 미리보기, 타임라인, 옵션, 결과·자르기·텍스트 화면
├── hooks/useGifConverter.ts     # 프레임 추출 + 워커 인코딩 진행 관리 (진행률, 취소)
├── workers/                     # GIF 인코딩 워커, GIF 자르기 워커, 텍스트 넣기 워커
└── utils/
    ├── timestamps.ts            # 프레임 시각 계산 (정방향/역방향/부메랑, 속도)
    ├── trim.ts                  # 구간 길이 제한 로직
    ├── frameExtractor.ts        # <video> + <canvas> 프레임 추출
    ├── camera.ts                # 카메라 촬영 지원 여부, 녹화 형식 선택
    ├── crop.ts                  # 자르기 영역 계산
    ├── gifDecode.ts / gifCrop.ts # GIF 디코딩과 무손실 자르기
    ├── textOverlay.ts / textRender.ts / gifText.ts # 텍스트 배치, 그리기, GIF 에 넣기
    └── shareOrDownload.ts       # 파일 이름, 저장 위치 선택, 다운로드 / Web Share API
```

기능 요구사항은 [PRD.md](PRD.md), 기술 설계는 [SPEC.md](SPEC.md)에 있습니다.

## 배포

`main` 브랜치에 push하면 GitHub Actions가 테스트와 빌드를 거쳐 GitHub Pages에 자동 배포합니다. ([.github/workflows/deploy.yml](.github/workflows/deploy.yml))

모든 경로가 상대 경로라서 다른 정적 호스팅(Vercel, Cloudflare Pages 등)에도 `dist/` 폴더를 그대로 올리면 됩니다.

## 알려진 제한

- 카메라 촬영은 HTTPS 주소(또는 localhost)에서만 동작하며, 브라우저의 카메라 권한이 필요합니다.
- 브라우저가 재생하지 못하는 코덱의 영상은 변환할 수 없습니다. (예: 일부 데스크톱 브라우저의 HEVC 영상)
- GIF는 용량이 큰 형식입니다. 640px · 20 FPS · 15초처럼 프레임이 많은 설정은 결과물이 수십 MB가 될 수 있습니다.
- 데스크톱·모바일 크기의 Chromium에서 검증했으며, iOS Safari 실기기 검증은 아직 진행하지 않았습니다.
