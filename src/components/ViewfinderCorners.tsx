// 로고 속 프레임의 모서리 표시(뷰파인더)를 본뜬 장식. `relative` 부모 안에 넣어 쓴다.
const CORNERS = [
  'left-4 top-4 rounded-tl-xl border-l-2 border-t-2',
  'right-4 top-4 rounded-tr-xl border-r-2 border-t-2',
  'bottom-4 left-4 rounded-bl-xl border-b-2 border-l-2',
  'bottom-4 right-4 rounded-br-xl border-b-2 border-r-2',
]

interface Props {
  /** 테두리 색 등 추가 클래스 */
  className?: string
}

export default function ViewfinderCorners({ className = 'border-neon-mint/60' }: Props) {
  return (
    <>
      {CORNERS.map((corner) => (
        <span
          key={corner}
          aria-hidden
          className={`pointer-events-none absolute h-6 w-6 transition-colors ${corner} ${className}`}
        />
      ))}
    </>
  )
}
