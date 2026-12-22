// 로고 원본(design/logo-source.png)에서 앱 로고와 PWA 아이콘을 생성한다.
// 실행: npm run icons
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(root, 'design', 'logo-source.png')
const iconsDir = join(root, 'public', 'icons')
const assetsDir = join(root, 'src', 'assets')
mkdirSync(iconsDir, { recursive: true })
mkdirSync(assetsDir, { recursive: true })

// 원본(2048x2048) 안에서 글래스 타일이 차지하는 영역과 모서리 반경 (픽셀 분석으로 측정한 값)
const TILE = { left: 271, top: 270, size: 1506 }
const TILE_RADIUS = 308
// 바깥 그림자가 묻어나지 않도록 마스크를 살짝 안쪽으로
const MASK_INSET = 3

const tileSquare = () =>
  sharp(SRC).extract({ left: TILE.left, top: TILE.top, width: TILE.size, height: TILE.size })

/** 모서리를 투명하게 도려낸 타일 (원본 해상도) */
async function maskedTile() {
  const s = TILE.size
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}">
      <rect x="${MASK_INSET}" y="${MASK_INSET}" width="${s - MASK_INSET * 2}" height="${s - MASK_INSET * 2}"
        rx="${TILE_RADIUS - MASK_INSET}" fill="#fff"/>
    </svg>`,
  )
  return tileSquare()
    .ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer()
}

const tile = await maskedTile()
const resized = (size) => sharp(tile).resize(size, size, { kernel: 'lanczos3' })

// 1) 앱 화면에 쓰는 로고 (투명 모서리)
await resized(320).webp({ quality: 92, alphaQuality: 100 }).toFile(join(assetsDir, 'logo.webp'))

// 2) 파비콘 / 일반 아이콘 (투명 모서리)
await resized(64).png().toFile(join(iconsDir, 'favicon.png'))
await resized(192).png().toFile(join(iconsDir, 'icon-192.png'))
await resized(512).png().toFile(join(iconsDir, 'icon-512.png'))

// 3) maskable: OS 가 원/스쿼클로 잘라내므로 배경을 꽉 채우고 타일은 안전 영역(중앙 80%) 안에 둔다
{
  const size = 512
  const tileSize = Math.round(size * 0.78)
  const offset = Math.round((size - tileSize) / 2)
  const radius = Math.round((TILE_RADIUS / TILE.size) * tileSize)
  const background = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stop-color="#34424c"/>
          <stop offset="1" stop-color="#1a232c"/>
        </linearGradient>
        <filter id="blur" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="14"/>
        </filter>
      </defs>
      <rect width="${size}" height="${size}" fill="url(#bg)"/>
      <rect x="${offset}" y="${offset + 12}" width="${tileSize}" height="${tileSize}" rx="${radius}"
        fill="#0b1117" opacity="0.55" filter="url(#blur)"/>
    </svg>`,
  )
  await sharp(background)
    .composite([{ input: await resized(tileSize).png().toBuffer(), left: offset, top: offset }])
    .png()
    .toFile(join(iconsDir, 'icon-maskable-512.png'))
}

// 4) apple-touch-icon: iOS 가 직접 둥글게 자르고 투명 영역은 검게 칠하므로,
//    타일을 살짝 확대해 모서리 바깥 배경이 보이지 않는 꽉 찬 정사각형으로 만든다
{
  const inset = Math.round(TILE.size * 0.03)
  await sharp(SRC)
    .extract({
      left: TILE.left + inset,
      top: TILE.top + inset,
      width: TILE.size - inset * 2,
      height: TILE.size - inset * 2,
    })
    .resize(180, 180, { kernel: 'lanczos3' })
    .flatten({ background: '#1e2832' })
    .png()
    .toFile(join(iconsDir, 'apple-touch-icon.png'))
}

console.log('generated: src/assets/logo.webp, public/icons/{favicon,icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png')
