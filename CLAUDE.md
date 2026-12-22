# CLAUDE.md - Clip2GIF Web App (PWA)

이 파일은 Claude Code가 **Clip2GIF** 웹앱을 일관되고 안정적으로 개발하기 위한 가이드입니다.

## 1. 프로젝트 요약
- 긴 동영상에서 원하는 구간(최대 15초)만 잘라 브라우저 내부에서 직접 GIF로 변환하는 모바일 최적화 웹앱(PWA)입니다.
- 기능 요구사항은 `prd.md`, 기술 스택과 아키텍처는 `spec.md`를 항상 기준으로 삼으세요.

## 2. 기술 스택 및 핵심 제약
- **Stack:** React, TypeScript, Vite, Tailwind CSS, `gifenc`, `lucide-react`
- **No Backend:** 모든 영상 처리와 GIF 인코딩은 100% 클라이언트 사이드에서 실행되어야 합니다.
- **No `ffmpeg.wasm`:** 번들 크기, COOP/COEP 헤더 이슈, 아이폰 Safari 메모리 제한(OOM)을 피하기 위해 `ffmpeg.wasm`을 사용하지 말고 `<video>` + `<canvas>` + `gifenc` (Web Worker) 파이프라인을 사용하세요.

## 3. 코딩 컨벤션 및 주의사항
- **iOS Safari 호환성 (최우선):**
  - 모든 `<video>` 요소에는 `playsInline`, `muted` 속성을 반드시 포함하세요.
  - 터치 드래그(`TimelineTrimmer`) 구현 시 마우스 이벤트와 터치 이벤트를 모두 지원하는 **Pointer Events (`onPointerDown`, `onPointerMove`, `onPointerUp`)**와 `touch-action: none`을 사용하세요.
- **메모리 누수 방지:**
  - `URL.createObjectURL`로 생성한 모든 URL은 사용이 끝나거나 언마운트될 때 반드시 `URL.revokeObjectURL`로 해제하세요.
  - Worker로 프레임 데이터를 넘길 때는 `postMessage(payload, [buffer])` 형태로 Transferable 객체를 사용하여 메모리 복사를 방지하세요.
- **UI/UX:**
  - 모바일 한 손 조작이 편하도록 주요 액션 버튼(변환하기, 다운로드)은 화면 하단에 배치하세요.
  - Tailwind CSS를 사용하고, 불필요한 커스텀 CSS 파일 작성은 지양하세요.

## 4. 작업 워크플로우
1. 새로운 컴포넌트나 유틸을 작성하기 전에 `prd.md`와 `spec.md`의 스펙을 확인하세요.
2. 타임스탬프 계산(정방향/역방향/부메랑, 속도 조절) 및 구간 길이 제한(Clamping) 로직은 순수 함수로 분리하고, Vitest 등으로 단위 테스트가 가능하도록 작성하세요.
3. 구현 완료 후 `npm run build`를 실행해 TypeScript 타입 에러와 번들링 오류가 없는지 검증하세요.