/**
 * A HAR file cut down to what a bug report needs (owner's decision, suite handoff section 4,
 * 2026-12-13): each entry's method, URL, status, timings, and the content type and size of the
 * request and response. No header but `Content-Type`, no cookies, no bodies, no pages, no
 * server address. Redaction then runs on what's left (a secret in a kept URL is still found).
 *
 * What it writes is still a HAR (1.2): the fields the format requires are there, empty, so a
 * HAR viewer opens it. Unknown numbers are -1 and unknown text is empty, as the format says.
 */

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const number = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : -1)
const object = (value: unknown): Json => (isObject(value) ? value : {})

/** The timings HAR requires (-1 when unknown), then those it allows when they're given. */
const REQUIRED_TIMINGS = ['send', 'wait', 'receive'] as const
const OPTIONAL_TIMINGS = ['blocked', 'dns', 'connect', 'ssl'] as const

interface Header {
  name: string
  value: string
}

/** The `Content-Type` headers, and nothing else: the one header the owner chose to keep. */
function contentTypes(headers: unknown): Header[] {
  if (!Array.isArray(headers)) return []
  return headers.flatMap((header): Header[] => {
    if (!isObject(header) || typeof header.name !== 'string' || typeof header.value !== 'string') return []
    return header.name.toLowerCase() === 'content-type' ? [{ name: header.name, value: header.value }] : []
  })
}

function timings(value: unknown) {
  const given = object(value)
  const kept: Record<string, number> = {}
  for (const name of OPTIONAL_TIMINGS) if (typeof given[name] === 'number') kept[name] = number(given[name])
  for (const name of REQUIRED_TIMINGS) kept[name] = number(given[name])
  return kept
}

function request(value: Json) {
  const headers = contentTypes(value.headers)
  // A body's type is the request's content type, when no header says it.
  const bodyType = text(object(value.postData).mimeType)
  return {
    method: text(value.method),
    url: text(value.url),
    httpVersion: text(value.httpVersion),
    headers: headers.length === 0 && bodyType ? [{ name: 'Content-Type', value: bodyType }] : headers,
    queryString: [],
    cookies: [],
    headersSize: -1,
    bodySize: number(value.bodySize),
  }
}

function response(value: Json) {
  const content = object(value.content)
  return {
    status: number(value.status),
    statusText: '',
    httpVersion: text(value.httpVersion),
    headers: contentTypes(value.headers),
    cookies: [],
    content: { size: number(content.size), mimeType: text(content.mimeType) },
    redirectURL: '',
    headersSize: -1,
    bodySize: number(value.bodySize),
  }
}

/** Throws `Not a HAR file. <why>.` when `har` isn't one. */
export function trimHar(har: string): string {
  let parsed: unknown
  try {
    parsed = JSON.parse(har)
  } catch {
    throw new Error('Not a HAR file. It isn’t JSON.')
  }
  const log = isObject(parsed) ? parsed.log : undefined
  if (!isObject(log) || !Array.isArray(log.entries)) throw new Error('Not a HAR file. It has no log of entries.')

  const entries = log.entries.map((entry: unknown, i) => {
    if (!isObject(entry) || !isObject(entry.request)) throw new Error(`Not a HAR file. Entry ${i + 1} isn’t a request.`)
    return {
      startedDateTime: text(entry.startedDateTime),
      time: number(entry.time),
      request: request(entry.request),
      response: response(object(entry.response)),
      cache: {},
      timings: timings(entry.timings),
    }
  })

  const trimmed = { log: { version: '1.2', creator: { name: 'QA Evidence Toolkit', version: '' }, entries } }
  // A field to a line: the redaction rules read line by line, so each URL is read on its own.
  return `${JSON.stringify(trimmed, null, 2)}\n`
}
