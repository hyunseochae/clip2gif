import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import logoUrl from './assets/logo.webp'
import CameraRecorder from './components/CameraRecorder'
import OptionsPanel from './components/OptionsPanel'
import ResultModal from './components/ResultModal'
import TimelineTrimmer, { type TrimPhase, type TrimTarget } from './components/TimelineTrimmer'
import UploadZone from './components/UploadZone'
import VideoPreview from './components/VideoPreview'
import { ghostButton, primaryButton } from './components/ui'
import { useGifConverter } from './hooks/useGifConverter'
import { DEFAULT_GIF_OPTIONS, type GifOptions, type TrimRange, type VideoMeta } from './types/gif'
import { isCameraSupported } from './utils/camera'
import { buildTimestamps, outputSize } from './utils/timestamps'
import { fullRange, initialRange } from './utils/trim'

/** 종료 지점을 조정한 뒤에는 끝나기 직전부터 재생해 잘리는 위치를 바로 확인할 수 있게 한다 */
const END_PREROLL = 1

function Wordmark() {
  return (
    <>
      Clip<span className="bg-neon bg-clip-text text-transparent">2GIF</span>
    </>
  )
}

export default function App() {
  const [file, setFile] = useState<File | null>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [meta, setMeta] = useState<VideoMeta | null>(null)
  const [range, setRange] = useState<TrimRange | null>(null)
  const [options, setOptions] = useState<GifOptions>(DEFAULT_GIF_OPTIONS)
  const [loadError, setLoadError] = useState<string | null>(null)
  /** 카메라로 직접 찍은 영상이면 촬영 길이(초), 불러온 파일이면 null */
  const [recordedDuration, setRecordedDuration] = useState<number | null>(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const cameraSupported = useMemo(() => isCameraSupported(), [])
  const videoRef = useRef<HTMLVideoElement>(null)
  const converter = useGifConverter()
  const { status, progress, result, error, convert, cancel, reset } = converter
  const converting = status === 'converting'

  // 파일을 메모리에 복사하지 않고 object URL 로 스트리밍 디코딩. 교체/언마운트 시 반드시 해제.
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setSrc(url)
    return () => {
      URL.revokeObjectURL(url)
      setSrc(null)
    }
  }, [file])

  const selectFile = useCallback(
    (next: File | null, recorded: number | null = null) => {
      cancel()
      reset()
      setMeta(null)
      setRange(null)
      setLoadError(null)
      setRecordedDuration(recorded)
      setFile(next)
    },
    [cancel, reset],
  )

  const handleCapture = useCallback(
    (captured: File, duration: number) => {
      setCameraOpen(false)
      selectFile(captured, duration)
    },
    [selectFile],
  )

  const closeCamera = useCallback(() => setCameraOpen(false), [])

  const handleMeta = useCallback(
    (m: VideoMeta) => {
      setMeta(m)
      // 방금 찍은 영상은 바로 GIF 로 만들 수 있게 전체 구간을 선택해 둔다
      setRange(recordedDuration !== null ? fullRange(m.duration) : initialRange(m.duration))
    },
    [recordedDuration],
  )

  const handleVideoError = useCallback(() => {
    setFile(null)
    setMeta(null)
    setRange(null)
    setLoadError(
      recordedDuration !== null
        ? '촬영한 영상을 불러오지 못했어요. 다시 촬영해 주세요.'
        : '이 브라우저에서 재생할 수 없는 영상이에요. MP4(H.264)로 변환한 뒤 다시 시도해 주세요.',
    )
    setRecordedDuration(null)
  }, [recordedDuration])

  const handleTrim = useCallback((next: TrimRange, target: TrimTarget, phase: TrimPhase) => {
    setRange(next)
    const video = videoRef.current
    if (!video) return
    if (phase === 'drag') {
      // 드래그 중에는 움직이는 핸들 위치의 프레임을 보여준다
      video.pause()
      video.currentTime = target === 'end' ? next.end : next.start
    } else {
      video.currentTime =
        target === 'end' ? Math.max(next.start, next.end - END_PREROLL) : next.start
      void video.play().catch(() => {})
    }
  }, [])

  const estimate = useMemo(() => {
    if (!meta || !range) return null
    const frames = buildTimestamps(range, options.fps, options.speed, options.mode).length
    return { frames, ...outputSize(meta.width, meta.height, options.width) }
  }, [meta, range, options])

  const startConvert = () => {
    if (src && meta && range) void convert(src, meta, range, options)
  }

  const percent = Math.round(progress.ratio * 100)

  return (
    // 휴대폰·태블릿: 한 손 조작용 1단 웹앱 / 데스크톱(lg 이상): 넓은 2단 레이아웃
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-xl flex-col lg:max-w-6xl lg:px-6">
      {/* 로고 배경과 같은 톤의 고정 배경 */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-app" />

      {!src ? (
        <main className="flex flex-1 flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))] lg:grid lg:grid-cols-2 lg:items-center lg:gap-16 lg:py-12">
          <div className="mb-8 flex flex-col items-center text-center lg:mb-0 lg:items-start lg:text-left">
            <div className="relative">
              <div
                aria-hidden
                className="absolute inset-0 scale-110 rounded-full bg-neon-mint/25 blur-3xl"
              />
              <img
                src={logoUrl}
                alt=""
                width={112}
                height={112}
                className="relative h-28 w-28 drop-shadow-[0_18px_28px_rgba(0,0,0,0.5)] lg:h-36 lg:w-36"
              />
            </div>
            <h1 className="mt-6 text-3xl font-bold tracking-tight text-slate-50 lg:mt-8 lg:text-6xl">
              <Wordmark />
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-400 lg:mt-5 lg:text-xl lg:leading-relaxed">
              긴 영상에서 원하는 장면만 골라 움짤로.
              <br />
              설치·로그인·워터마크 없이 바로 만들어요.
            </p>
          </div>
          <UploadZone
            onFile={selectFile}
            onRecord={cameraSupported ? () => setCameraOpen(true) : undefined}
            error={loadError}
          />
        </main>
      ) : (
        <>
          <header className="flex items-center justify-between px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] lg:pb-5 lg:pt-6">
            <h1 className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-50 lg:gap-3 lg:text-2xl">
              <img
                src={logoUrl}
                alt=""
                width={40}
                height={40}
                className="h-10 w-10 drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)] lg:h-12 lg:w-12"
              />
              <span>
                <Wordmark />
              </span>
            </h1>
            <button
              type="button"
              onClick={() => selectFile(null)}
              disabled={converting}
              className={`flex h-10 items-center gap-1.5 rounded-full px-4 text-sm ${ghostButton}`}
            >
              <RefreshCw className="h-4 w-4 text-neon-mint" aria-hidden />
              다른 영상
            </button>
          </header>

          {/* 모바일: 하단 고정 액션 바 높이만큼 여백 / 데스크톱: 왼쪽 미리보기·타임라인 + 오른쪽 설정 */}
          <main className="flex flex-1 flex-col gap-3 px-4 pb-36 lg:grid lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start lg:gap-5 lg:pb-10">
            <div className="flex min-w-0 flex-col gap-3 lg:gap-5">
              <VideoPreview
                key={src}
                videoRef={videoRef}
                src={src}
                range={range}
                speed={options.speed}
                suspended={converting || status === 'done'}
                durationHint={recordedDuration}
                onMeta={handleMeta}
                onError={handleVideoError}
              />
              {meta && range ? (
                <TimelineTrimmer
                  duration={meta.duration}
                  range={range}
                  disabled={converting}
                  videoRef={videoRef}
                  onChange={handleTrim}
                />
              ) : (
                <p className="py-8 text-center text-sm text-slate-400">영상을 불러오는 중…</p>
              )}
            </div>

            <aside className="flex flex-col gap-3 lg:sticky lg:top-6 lg:gap-5">
              {meta && range && (
                <OptionsPanel options={options} disabled={converting} onChange={setOptions} />
              )}

              {/* 모바일에서는 화면 하단에 고정, 데스크톱에서는 설정 아래 카드 */}
              <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-ink-900/80 backdrop-blur-xl lg:static lg:z-auto lg:rounded-3xl lg:border lg:bg-white/[0.04] lg:shadow-glass lg:backdrop-blur-none">
                <div className="mx-auto w-full max-w-xl px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:max-w-none lg:p-4">
                  {status === 'error' && error && (
                    <p role="alert" className="mb-2 text-center text-xs text-rose-300">
                      {error}
                    </p>
                  )}
                  {converting ? (
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex justify-between text-xs tabular-nums text-slate-300">
                          <span>
                            변환 중… {progress.done}/{progress.total} 프레임
                          </span>
                          <span className="font-semibold text-neon-mint">{percent}%</span>
                        </div>
                        <div
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={percent}
                          className="h-3 rounded-full bg-ink-950/70 ring-1 ring-inset ring-white/10"
                        >
                          <div
                            className="h-full rounded-full bg-neon shadow-[0_0_14px_rgba(108,242,168,0.7)] transition-[width] duration-150"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={cancel}
                        className={`flex h-14 shrink-0 items-center gap-1.5 rounded-2xl px-5 text-sm font-semibold ${ghostButton}`}
                      >
                        <X className="h-4 w-4" aria-hidden />
                        취소
                      </button>
                    </div>
                  ) : (
                    <>
                      {estimate && (
                        <p className="mb-2 text-center text-xs tabular-nums text-slate-400 lg:mb-3">
                          {estimate.width}×{estimate.height} · 약 {estimate.frames}프레임
                          {estimate.frames > 300 && (
                            <span className="text-amber-300"> · 프레임이 많아 오래 걸릴 수 있어요</span>
                          )}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={startConvert}
                        disabled={!meta || !range}
                        className={`flex h-14 w-full items-center justify-center rounded-2xl text-base ${primaryButton}`}
                      >
                        GIF로 변환하기
                      </button>
                    </>
                  )}
                </div>
              </div>

              {meta && (
                <p className="px-1 text-xs text-slate-400">
                  원본 {meta.width}×{meta.height}
                </p>
              )}
            </aside>
          </main>
        </>
      )}

      {cameraOpen && <CameraRecorder onCapture={handleCapture} onClose={closeCamera} />}

      {status === 'done' && result && <ResultModal result={result} onClose={reset} />}
    </div>
  )
}
