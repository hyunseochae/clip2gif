// vitest 실행 래퍼.
// Windows 에서 작업 디렉터리의 드라이브 문자가 소문자(c:\...)이면 vitest 5.1 이 테스트 수집 단계에서
// "Cannot read properties of undefined (reading 'config')" 로 실패한다 (VSCode 터미널에서 흔히 발생).
// 드라이브 문자를 대문자로 정규화한 cwd 로 vitest 를 실행해 이를 피한다.
import { spawnSync } from 'node:child_process'

const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase())
const result = spawnSync(
  process.execPath,
  ['node_modules/vitest/vitest.mjs', ...process.argv.slice(2)],
  { cwd, stdio: 'inherit' },
)
process.exit(result.status ?? 1)
