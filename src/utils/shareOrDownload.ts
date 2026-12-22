/** clip2gif-20261222-103015.gif */
export function gifFileName(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  const stamp =
    `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}` +
    `-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`
  return `clip2gif-${stamp}.gif`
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
