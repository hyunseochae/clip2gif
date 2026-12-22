/** 기본 파일 이름(확장자 제외): clip2gif-20261222-103015 */
export function defaultGifBaseName(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  const stamp =
    `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}` +
    `-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`
  return `clip2gif-${stamp}`
}

/** 파일 이름(확장자 제외) 최대 길이 */
export const MAX_GIF_NAME_LENGTH = 100

/**
 * 사용자가 입력한 이름을 파일 이름으로 쓸 수 있게 다듬는다 (확장자 제외).
 * - 끝의 `.gif` 는 떼어 낸다 (나중에 한 번만 붙인다)
 * - Windows/macOS/Android 에서 쓸 수 없는 문자(\ / : * ? " < > | 와 제어 문자)는 `_` 로 바꾼다
 * - 앞뒤 공백과 끝의 점은 지운다
 * - 결과가 비면 fallback 을 쓴다
 */
export function sanitizeGifBaseName(input: string, fallback: string): string {
  let name = input
    .normalize('NFC')
    .trim()
    .replace(/\.gif$/i, '')
    // 탭·줄바꿈 같은 공백은 띄어쓰기 하나로 (아래 제어 문자 치환보다 먼저)
    .replace(/\s+/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '_')
    .trim()
  name = Array.from(name).slice(0, MAX_GIF_NAME_LENGTH).join('')
  name = name.replace(/[.\s]+$/, '').replace(/^\.+/, '')
  return name || fallback
}

/** 다듬은 이름 + `.gif` */
export function gifFileName(input: string, fallback: string): string {
  return `${sanitizeGifBaseName(input, fallback)}.gif`
}

export function toGifFile(blob: Blob, name: string): File {
  return new File([blob], name, { type: 'image/gif' })
}

/** Web Share API 로 파일 공유가 가능한 환경인지 */
export function canShareFile(file: File): boolean {
  try {
    return (
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    )
  } catch {
    return false
  }
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // 다운로드가 시작될 시간을 준 뒤 해제
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * 네이티브 공유 시트를 띄우고, 지원하지 않거나 실패하면 다운로드로 폴백한다.
 * @returns 'shared' | 'cancelled' | 'downloaded'
 */
export async function shareOrDownload(file: File): Promise<'shared' | 'cancelled' | 'downloaded'> {
  if (canShareFile(file)) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
    }
  }
  downloadBlob(file, file.name)
  return 'downloaded'
}

// File System Access API (Chrome·Edge 데스크톱 등). 아직 TS 기본 타입에 없어 필요한 만큼만 선언한다.
interface SaveFilePickerOptions {
  suggestedName?: string
  types?: { description?: string; accept: Record<string, string[]> }[]
  id?: string
  startIn?: 'desktop' | 'documents' | 'downloads' | 'pictures' | 'videos' | 'music'
}
type ShowSaveFilePicker = (options?: SaveFilePickerOptions) => Promise<FileSystemFileHandle>

function getSaveFilePicker(): ShowSaveFilePicker | null {
  if (typeof window === 'undefined') return null
  const picker = (window as unknown as { showSaveFilePicker?: ShowSaveFilePicker }).showSaveFilePicker
  // 크로스 오리진 iframe 안에서는 호출이 막히므로 최상위 창일 때만 쓴다
  return typeof picker === 'function' && window.self === window.top ? picker.bind(window) : null
}

/** 저장 위치를 직접 고르는 대화상자를 띄울 수 있는 환경인지 */
export function canPickSaveLocation(): boolean {
  return getSaveFilePicker() !== null
}

/**
 * 저장 위치 선택 대화상자로 저장한다. 지원하지 않는 브라우저에서는 일반 다운로드로 폴백한다.
 * 사용자 제스처(클릭) 안에서 바로 호출해야 한다.
 * @returns 'saved' | 'cancelled' | 'downloaded'
 */
export async function saveGif(file: File): Promise<'saved' | 'cancelled' | 'downloaded'> {
  const picker = getSaveFilePicker()
  if (picker) {
    try {
      const handle = await picker({
        suggestedName: file.name,
        id: 'clip2gif-save',
        startIn: 'pictures',
        types: [{ description: 'GIF 이미지', accept: { 'image/gif': ['.gif'] } }],
      })
      const writable = await handle.createWritable()
      await writable.write(file)
      await writable.close()
      return 'saved'
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
      // 권한·보안 오류 등은 일반 다운로드로 폴백
    }
  }
  downloadBlob(file, file.name)
  return 'downloaded'
}
