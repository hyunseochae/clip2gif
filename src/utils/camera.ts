import { MAX_DURATION } from './trim'

/** 한 번에 촬영할 수 있는 최대 길이(초). GIF 구간 제한과 같다. */
export const MAX_RECORD_SECONDS = MAX_DURATION
/** 실수로 두 번 눌러 바로 끝나는 것을 막기 위한 최소 촬영 길이(초) */
export const MIN_RECORD_SECONDS = 0.5
/** 이보다 작은 녹화 결과는 프레임이 담기지 않은 것으로 본다 */
export const MIN_RECORDING_BYTES = 1024

/**
 * 녹화 형식 후보 (앞에 있을수록 우선).
 * MP4 는 Safari 의 기본 형식이고, Chrome 에서도 길이 정보가 정확하고 탐색(seek)이 빠르다.
 * 코덱은 지정하지 않고 브라우저가 가장 잘 지원하는 것을 고르게 둔다.
 */
export const RECORDER_MIME_CANDIDATES = ['video/mp4', 'video/webm'] as const

/** 지원하는 첫 번째 녹화 형식. 없으면 undefined (브라우저 기본값 사용). */
export function pickRecorderMimeType(isSupported: (type: string) => boolean): string | undefined {
  return RECORDER_MIME_CANDIDATES.find((type) => {
    try {
      return isSupported(type)
    } catch {
      return false
    }
  })
}

/** "video/mp4;codecs=avc1" -> "video/mp4" */
export function baseMimeType(mimeType: string): string {
  return mimeType.split(';')[0].trim().toLowerCase()
}

export function extensionForMime(mimeType: string): 'mp4' | 'webm' {
  return baseMimeType(mimeType).includes('mp4') ? 'mp4' : 'webm'
}

/** 카메라 촬영(getUserMedia + MediaRecorder)을 쓸 수 있는 환경인지 */
export function isCameraSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof MediaRecorder !== 'undefined'
  )
}

/** getUserMedia 실패 원인을 사용자에게 보여줄 문장으로 바꾼다 */
export function cameraErrorMessage(err: unknown): string {
  const name =
    typeof err === 'object' && err !== null && 'name' in err ? String((err as { name: unknown }).name) : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return '카메라 권한이 필요해요. 브라우저 설정에서 카메라 접근을 허용한 뒤 다시 시도해 주세요.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return '사용할 수 있는 카메라를 찾지 못했어요.'
    case 'NotReadableError':
    case 'AbortError':
      return '카메라를 사용할 수 없어요. 다른 앱이 카메라를 쓰고 있지 않은지 확인해 주세요.'
    default:
      return '카메라를 여는 중 문제가 생겼어요. 다시 시도해 주세요.'
  }
}
