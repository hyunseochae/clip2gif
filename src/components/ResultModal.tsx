import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CircleCheck, Crop, Download, FolderDown, Share2, Type, Undo2, X } from 'lucide-react'
import type { GifResult } from '../types/gif'
import { isFullCrop, type CropRect } from '../utils/crop'
import { cropGif } from '../utils/gifCropClient'
import { addTextToGif } from '../utils/gifTextClient'
import type { TextOverlay } from '../utils/textOverlay'
import {
  MAX_GIF_NAME_LENGTH,
  canPickSaveLocation,
  canShareFile,
  defaultGifBaseName,
  gifFileName,
  saveGif,
  shareOrDownload,
  toGifFile,
} from '../utils/shareOrDownload'
import { formatBytes } from '../utils/timeFormat'
import GifCropper from './GifCropper'
import TextEditor from './TextEditor'
import { ghostButton, primaryButton } from './ui'

interface Props {
  result: GifResult
  onClose: () => void
}

type Editor = 'crop' | 'text'

export default function ResultModal({ result, onClose }: Props) {
  // 편집은 항상 원본에서 다시 만든다: 원본 → 자르기(cropped) → 텍스트(current)
  // → 자르기와 텍스트를 어떤 순서로든 몇 번이고 고칠 수 있다
  /** 자르기까지 적용한 GIF (자르지 않았으면 원본) */
  const [cropped, setCropped] = useState(result)
  /** 지금 보여주고 저장·공유하는 GIF (자르기 + 텍스트) */
  const [current, setCurrent] = useState(result)
  /** 원본 기준으로 적용된 자르기 영역 (자르지 않았으면 null) */
  const [cropRect, setCropRect] = useState<CropRect | null>(null)
  /** 넣은 텍스트 (없으면 null) */
  const [textOverlay, setTextOverlay] = useState<TextOverlay | null>(null)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [jobProgress, setJobProgress] = useState<number | null>(null)
  const [jobError, setJobError] = useState<string | null>(null)
  const jobAbortRef = useRef<AbortController | null>(null)

  /** 이름을 비워 두면 쓰는 기본 이름 (확장자 제외) */
  const [defaultName] = useState(() => defaultGifBaseName())
  const [nameInput, setNameInput] = useState(defaultName)
  const fileName = gifFileName(nameInput, defaultName)
  const [saveNotice, setSaveNotice] = useState<string | null>(null)

  const shareable = useMemo(() => canShareFile(toGifFile(current.blob, 'clip.gif')), [current])
  const pickable = useMemo(() => canPickSaveLocation(), [])
  const [url, setUrl] = useState<string | null>(null)

  // 미리보기 URL 은 GIF 내용에만 묶는다 (이름을 칠 때마다 다시 만들지 않도록)
  useEffect(() => {
    const objectUrl = URL.createObjectURL(current.blob)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [current])

  const handleSave = async () => {
    setSaveNotice(null)
    const outcome = await saveGif(toGifFile(current.blob, fileName))
    if (outcome === 'saved') setSaveNotice(`${fileName} 저장 완료`)
  }

  const handleShare = () => void shareOrDownload(toGifFile(current.blob, fileName))

  // 닫힐 때 진행 중인 작업(워커)을 중단
  useEffect(() => () => jobAbortRef.current?.abort(), [])

  const closeEditor = useCallback(() => {
    jobAbortRef.current?.abort()
    jobAbortRef.current = null
    setJobProgress(null)
    setJobError(null)
    setEditor(null)
  }, [])

  const resetAll = () => {
    setCropped(result)
    setCurrent(result)
    setCropRect(null)
    setTextOverlay(null)
  }

  /** 워커 작업을 실행한다. 실패하면 편집 화면에 오류를 보여 주고 null 을 돌려준다. */
  const runJob = async <T,>(work: (signal: AbortSignal) => Promise<T>, errorMessage: string) => {
    const ac = new AbortController()
    jobAbortRef.current = ac
    setJobError(null)
    setJobProgress(0)
    try {
      const value = await work(ac.signal)
      if (ac.signal.aborted) return null
      setJobProgress(null)
      setEditor(null)
      return { value }
    } catch {
      if (!ac.signal.aborted) {
        setJobProgress(null)
        setJobError(errorMessage)
      }
      return null
    }
  }

  // 자르기는 항상 원본 GIF 에서 다시 잘라내고, 넣어 둔 텍스트가 있으면 새 크기에 다시 넣는다
  const applyCrop = async (rect: CropRect) => {
    const full = isFullCrop(rect, result)
    if (full && !cropRect) {
      closeEditor()
      return
    }
    // 텍스트까지 다시 넣어야 하면 진행률을 반씩 나눠 쓴다
    const steps = (full ? 0 : 1) + (textOverlay ? 1 : 0)
    const done = await runJob(async (signal) => {
      const base = full
        ? result
        : await cropGif(result, rect, (p) => setJobProgress(p / steps), signal)
      const final = textOverlay
        ? await addTextToGif(base, textOverlay, (p) => setJobProgress((steps - 1 + p) / steps), signal)
        : base
      return { base, final }
    }, 'GIF를 자르지 못했어요. 다시 시도해 주세요.')
    if (!done) return
    setCropped(done.value.base)
    setCurrent(done.value.final)
    setCropRect(full ? null : rect)
  }

  const applyText = async (overlay: TextOverlay | null) => {
    if (!overlay) {
      setTextOverlay(null)
      setCurrent(cropped)
      closeEditor()
      return
    }
    const done = await runJob(
      (signal) => addTextToGif(cropped, overlay, setJobProgress, signal),
      '텍스트를 넣지 못했어요. 다시 시도해 주세요.',
    )
    if (!done) return
    setTextOverlay(overlay)
    setCurrent(done.value)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (editor) closeEditor()
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editor, closeEditor, onClose])

  const action = 'flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl text-base'
  const chip = `flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium ${ghostButton}`

  return (
    // 모바일: 전체 화면 시트 (버튼은 하단) / 데스크톱: 가운데 뜨는 대화상자
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editor === 'crop' ? 'GIF 자르기' : editor === 'text' ? '텍스트 넣기' : '변환 결과'}
      onClick={(e) => {
        // 대화상자 바깥(어두운 배경)을 누르면 닫는다. 편집 중에는 실수로 닫히지 않게 한다.
        if (e.target === e.currentTarget && !editor) onClose()
      }}
      className="fixed inset-0 z-50 flex flex-col bg-ink-950/90 backdrop-blur-xl lg:items-center lg:justify-center lg:p-8"
    >
      <div className="flex min-h-0 w-full flex-1 flex-col lg:max-h-full lg:w-auto lg:min-w-[30rem] lg:max-w-3xl lg:flex-none lg:rounded-3xl lg:border lg:border-white/10 lg:bg-ink-850 lg:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)]">
        {editor === 'crop' ? (
          <GifCropper
            source={result}
            initialRect={cropRect}
            progress={jobProgress}
            error={jobError}
            onApply={(rect) => void applyCrop(rect)}
            onCancel={closeEditor}
          />
        ) : editor === 'text' ? (
          <TextEditor
            source={cropped}
            initial={textOverlay}
            progress={jobProgress}
            error={jobError}
            onApply={(overlay) => void applyText(overlay)}
            onCancel={closeEditor}
          />
        ) : (
          <>
            <header className="mx-auto flex w-full max-w-xl items-center justify-between px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] lg:max-w-none lg:px-6 lg:pt-5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-50 lg:text-lg">
                <CircleCheck className="h-5 w-5 text-neon-mint" aria-hidden />
                GIF 완성!
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="닫기"
                className={`flex h-10 w-10 items-center justify-center rounded-full ${ghostButton}`}
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="flex min-h-0 flex-1 items-center justify-center px-4 py-2 lg:px-6 lg:py-3">
              {url && (
                <img
                  src={url}
                  alt="변환된 GIF 미리보기"
                  className="max-h-full max-w-full rounded-2xl object-contain shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_0_48px_-12px_rgba(108,242,168,0.5)] lg:max-h-[58vh]"
                />
              )}
            </div>

            <footer className="mx-auto w-full max-w-xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 lg:px-6 lg:pb-6">
              <p className="mb-3 text-center text-sm tabular-nums text-slate-400">
                <span className="font-semibold text-neon-mint">{formatBytes(current.blob.size)}</span> ·{' '}
                {current.width}×{current.height} · {current.frameCount}프레임
              </p>
              <div className="mb-3 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => setEditor('crop')} className={chip}>
                  <Crop className="h-4 w-4 text-neon-mint" aria-hidden />
                  {cropRect ? '다시 자르기' : '자르기'}
                </button>
                <button type="button" onClick={() => setEditor('text')} className={chip}>
                  <Type className="h-4 w-4 text-neon-mint" aria-hidden />
                  {textOverlay ? '텍스트 수정' : '텍스트'}
                </button>
                {(cropRect || textOverlay) && (
                  <button type="button" onClick={resetAll} className={chip}>
                    <Undo2 className="h-4 w-4 text-neon-mint" aria-hidden />
                    원본으로
                  </button>
                )}
              </div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400" htmlFor="gif-name">
                파일 이름
              </label>
              <div className="mb-1.5 flex h-12 items-center rounded-2xl border border-white/10 bg-white/[0.04] pr-4 focus-within:ring-2 focus-within:ring-neon-aqua">
                <input
                  id="gif-name"
                  type="text"
                  value={nameInput}
                  maxLength={MAX_GIF_NAME_LENGTH + 4}
                  placeholder={defaultName}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  onChange={(e) => {
                    setNameInput(e.target.value)
                    setSaveNotice(null)
                  }}
                  onFocus={(e) => e.currentTarget.select()}
                  onBlur={() => setNameInput(gifFileName(nameInput, defaultName).slice(0, -4))}
                  onKeyDown={(e) => {
                    // Enter 는 입력 마침, Esc 는 대화상자를 닫지 않고 입력에서만 빠져나온다
                    if (e.key === 'Enter' || e.key === 'Escape') {
                      e.preventDefault()
                      e.stopPropagation()
                      e.currentTarget.blur()
                    }
                  }}
                  // iOS Safari 의 입력 시 화면 확대를 막으려면 16px(text-base) 이상이어야 한다
                  className="h-full min-w-0 flex-1 bg-transparent pl-4 text-base text-slate-50 outline-none placeholder:text-slate-500"
                />
                <span className="shrink-0 text-base text-slate-400">.gif</span>
              </div>
              <p className="mb-3 min-h-[1rem] text-xs text-slate-500" aria-live="polite">
                {saveNotice ? (
                  <span className="text-neon-mint">{saveNotice}</span>
                ) : pickable ? (
                  '저장할 때 위치를 고를 수 있어요.'
                ) : shareable ? (
                  "저장 위치를 고르려면 공유하기 → '파일에 저장'을 이용하세요."
                ) : (
                  '브라우저의 다운로드 폴더에 저장돼요.'
                )}
              </p>
              <div className="flex gap-3">
                {shareable && (
                  <button type="button" onClick={handleShare} className={`${action} font-semibold ${ghostButton}`}>
                    <Share2 className="h-5 w-5" />
                    공유하기
                  </button>
                )}
                <button type="button" onClick={() => void handleSave()} className={`${action} ${primaryButton}`}>
                  {pickable ? <FolderDown className="h-5 w-5" /> : <Download className="h-5 w-5" />}
                  {pickable ? 'GIF 저장' : 'GIF 다운로드'}
                </button>
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  )
}
