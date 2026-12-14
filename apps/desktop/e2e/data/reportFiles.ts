import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
import { SECRET_SAMPLES, fill } from '@qa-evidence-toolkit/core/samples'
import type { Sample } from './samples'

/**
 * What a report is given in the export specs: text, files and images that carry every known
 * secret from core's sample set (`packages/core/src/redaction/samples.ts`), so a spec can check
 * that none of them reaches an exported file. All made up, built at run time.
 */

/** A file for a file input or a drop. */
export interface Payload {
  name: string
  mimeType: string
  buffer: Buffer
}

/** Every known secret, as the rules should find it: in the text around it in the sample set. */
export const secretLines = SECRET_SAMPLES.map(fill)

/** The secrets themselves, which no exported file may hold. */
export const secrets = [...new Set(SECRET_SAMPLES.map((sample) => sample.secret))]

const [email, ip] = ['email', 'ipv4'].map((rule) => {
  const sample = SECRET_SAMPLES.find((s) => s.rule === rule)
  if (!sample) throw new Error(`no ${rule} sample`)
  return sample.secret
})

/** A value as a browser writes it in a query string: percent-encoded, `'` included (`%27`). */
export const inQuery = (value: string) => encodeURIComponent(value).replaceAll("'", '%27')

/** A HAR with secrets everywhere: headers, cookies, bodies, the page title, a token in a URL. */
export function harWithSecrets(name = 'network.har'): Payload {
  const entry = (i: number, secret: string) => ({
    pageref: 'page_1',
    startedDateTime: '2026-12-13T10:00:00.000Z',
    time: 120 + i,
    serverIPAddress: ip,
    request: {
      method: 'POST',
      // A token, and an address as a query string carries it (percent-encoded), which no token rule covers.
      url: `https://shop.example.test/api/save?token=${inQuery(secret)}&email=${inQuery(email)}`,
      httpVersion: 'HTTP/2',
      headers: [
        { name: 'Authorization', value: `Bearer ${secret}` },
        { name: 'Content-Type', value: 'application/json' },
      ],
      cookies: [{ name: 'session', value: secret }],
      headersSize: -1,
      bodySize: 20,
      postData: { mimeType: 'application/json', text: JSON.stringify({ secret }) },
    },
    response: {
      status: 500,
      statusText: 'Internal Server Error',
      httpVersion: 'HTTP/2',
      headers: [{ name: 'Set-Cookie', value: `session=${secret}` }],
      cookies: [],
      content: { size: 30, mimeType: 'application/json', text: JSON.stringify({ error: secret }) },
      redirectURL: '',
      headersSize: -1,
      bodySize: 30,
    },
    cache: {},
    timings: { send: 1, wait: 100 + i, receive: 2 },
  })
  const har = {
    log: {
      version: '1.2',
      creator: { name: 'Example', version: '1' },
      pages: [{ id: 'page_1', title: `Cart for ${email}`, startedDateTime: '2026-12-13T10:00:00.000Z', pageTimings: {} }],
      entries: secrets.map((secret, i) => entry(i, secret)),
    },
  }
  return { name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(har)) }
}

/** A log, as pasted from a console: one known secret on each line. */
export const logWithSecrets = secretLines.join('\n')

/**
 * `sample` with a `tEXt` chunk after its header, as a camera or screenshot tool writes an
 * author or a comment: metadata that only drawing the image again leaves behind.
 */
export function pngWithMetadata(sample: Sample, keyword: string, text: string): Payload {
  const png = readFileSync(sample.path)
  // The 8-byte signature, then IHDR: its 4-byte length, type, 13 bytes of data and CRC.
  const afterHeader = 8 + 4 + 4 + 13 + 4
  const data = Buffer.from(`${keyword}\0${text}`, 'latin1')
  const typeAndData = Buffer.concat([Buffer.from('tEXt', 'latin1'), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(typeAndData))
  const buffer = Buffer.concat([png.subarray(0, afterHeader), length, typeAndData, crc, png.subarray(afterHeader)])
  return { name: sample.name, mimeType: 'image/png', buffer }
}

/** An SVG holding a secret in its title and a comment: text a PNG drawn from it doesn't carry. */
export function svgWithSecret(name: string, secret: string): Payload {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="560">
  <title>Owner ${secret}</title>
  <!-- exported by ${secret} -->
  <rect width="900" height="560" fill="#e8eef7"/>
  <rect x="100" y="200" width="240" height="64" rx="8" fill="#1d4ed8"/>
</svg>`
  return { name, mimeType: 'image/svg+xml', buffer: Buffer.from(svg) }
}

/** The PNG signature: every image in an exported report starts with it. */
export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
