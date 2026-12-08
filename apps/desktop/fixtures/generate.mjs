// Draws the synthetic sample screenshots for browser checks and end-to-end tests:
//   node apps/desktop/fixtures/generate.mjs
// They are flat shapes, not captures of any real product, so they're safe in a public repo.
// The pixels are deterministic. The bytes usually are too (rerunning it here leaves
// `git status` clean), but zlib's output can differ between Node builds: if a rerun changes
// files you didn't touch in this script, don't commit that noise. (`expected.png` and
// `actual.png`, the original pair, were drawn by hand and aren't generated here.)
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(bytes) {
  let c = 0xffffffff
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

/** A width x height RGB image, filled with `background` and then each rect in order. */
function png(width, height, background, rects) {
  const stride = width * 3 + 1 // one filter byte per row
  const raw = Buffer.alloc(stride * height)
  const fill = (x0, y0, w, h, [r, g, b]) => {
    for (let y = Math.max(0, y0); y < Math.min(height, y0 + h); y++) {
      for (let x = Math.max(0, x0); x < Math.min(width, x0 + w); x++) {
        const at = y * stride + 1 + x * 3
        raw[at] = r
        raw[at + 1] = g
        raw[at + 2] = b
      }
    }
  }
  fill(0, 0, width, height, background)
  for (const [x, y, w, h, color] of rects) fill(Math.round(x), Math.round(y), Math.round(w), Math.round(h), color)

  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2, 0, 0, 0], 8) // 8 bits per channel, RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const NAVY = [30, 41, 59]
const PAGE = [255, 255, 255]
const LINE = [203, 213, 225]
const CARD = [241, 245, 249]
const GREEN = [22, 163, 74]
const BLUE = [37, 99, 235]
const RED = [220, 38, 38]

/** A made-up screen: a header bar, two lines of text, two cards, and one button. */
function screen(width, height, button) {
  const u = width / 100 // one percent of the width
  const cardTop = height * 0.3
  const cardHeight = height * 0.45
  return png(width, height, PAGE, [
    [0, 0, width, height * 0.08, NAVY],
    [5 * u, height * 0.14, 70 * u, height * 0.02, LINE],
    [5 * u, height * 0.19, 45 * u, height * 0.02, LINE],
    [5 * u, cardTop, 42 * u, cardHeight, CARD],
    [53 * u, cardTop, 42 * u, cardHeight, CARD],
    [button.x * u, cardTop + cardHeight * button.y, button.width * u, height * 0.05, button.color],
  ])
}

const expected = { x: 8, y: 0.78, width: 18, color: GREEN }
const moved = { x: 12, y: 0.74, width: 18, color: BLUE }
const android = { x: 8, y: 0.78, width: 30, color: RED }

const samples = {
  // Very different aspect ratios: a phone capture beside a desktop one.
  'phone.png': screen(390, 844, expected),
  'desktop.png': screen(1440, 900, moved),
  // A large retina capture, for memory and export checks.
  'retina-expected.png': screen(2880, 1800, expected),
  'retina-actual.png': screen(2880, 1800, moved),
  // A set of three, for multi-image comparison: a design mock and two devices.
  'trio-figma.png': screen(390, 844, expected),
  'trio-ios.png': screen(1170, 2532, moved),
  'trio-android.png': screen(1080, 2400, android),
}

for (const [name, bytes] of Object.entries(samples)) {
  writeFileSync(new URL(name, import.meta.url), bytes)
  console.log(`${name}  ${bytes.length} bytes`)
}
