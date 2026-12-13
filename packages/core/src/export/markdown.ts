/**
 * The Markdown exporter (suite handoff, sections 7.2 and 8): a report for Jira and GitHub, with
 * each image and text attachment written as a file of its own and linked by name, because Jira
 * doesn't take images embedded as data URLs. It takes only a `RedactedFinding`.
 */

import { ENVIRONMENT_FIELDS, type Attachment, type Environment } from '../finding.ts'
import { requireRedacted, type RedactedFinding } from './redactFinding.ts'

export type ExportFile =
  | { kind: 'image'; name: string; dataUrl: string }
  | { kind: 'text'; name: string; mediaType: string; text: string }

export interface MarkdownExport {
  /** The report, with `\n` line ends and a final newline. */
  markdown: string
  /** The attachments to write beside it, named as the Markdown links them. */
  files: ExportFile[]
}

const ENVIRONMENT_LABELS: Record<keyof Environment, string> = {
  os: 'OS',
  browser: 'Browser',
  appVersion: 'App version',
  build: 'Build',
  url: 'URL',
}

const NONE = '_None given._'

const MEDIA_TYPES = { log: 'text/plain', har: 'application/json' } as const

export function exportMarkdown(finding: RedactedFinding): MarkdownExport {
  requireRedacted(finding, 'exportMarkdown')

  const names = new FileNames()
  const files: ExportFile[] = []
  const attachmentLines = finding.attachments.map((attachment) => {
    if (attachment.kind === 'trace-link') {
      return `- ${link(oneLine(attachment.name), encodeTarget(attachment.url))}: trace link`
    }
    const name = names.claim(fileName(attachment))
    switch (attachment.kind) {
      case 'log':
      case 'har':
        files.push({ kind: 'text', name, mediaType: MEDIA_TYPES[attachment.kind], text: attachment.text })
        break
      case 'screenshot':
      case 'annotated-image':
        files.push({ kind: 'image', name, dataUrl: attachment.dataUrl })
    }
    return `- ${link(name, encodeTarget(encodeURIComponent(name)))}: ${describe(attachment)}`
  })

  const sections: string[] = [`# ${escapeClosingHashes(oneLine(finding.title))}`]
  if (finding.severity) {
    sections.push(`**Severity:** ${finding.severity[0].toUpperCase()}${finding.severity.slice(1)}`)
  }
  sections.push(section('Summary', block(finding.summary) || oneLine(finding.title)))

  const environment = ENVIRONMENT_FIELDS.flatMap((field) => {
    const value = oneLine(finding.environment[field] ?? '')
    return value ? [`- **${ENVIRONMENT_LABELS[field]}:** ${value}`] : []
  })
  sections.push(section('Environment', environment.join('\n') || '_Not recorded._'))

  sections.push(section('Steps to reproduce', steps(finding.steps) || NONE))
  sections.push(section('Expected', block(finding.expected) || NONE))
  sections.push(section('Actual', block(finding.actual) || NONE))
  const notes = block(finding.notes)
  if (notes) sections.push(section('Notes', notes))
  if (attachmentLines.length > 0) sections.push(section('Attachments', attachmentLines.join('\n')))
  if (finding.redactions.length > 0) {
    const counts = finding.redactions.map(({ ruleId, count }) => `${ruleId} (${count})`).join(', ')
    sections.push(section('Redactions', `Redacted before export: ${counts}.`))
  }

  return { markdown: `${sections.join('\n\n')}\n`, files }
}

function section(heading: string, body: string): string {
  return `## ${heading}\n\n${body}`
}

// Text from a finding is untrusted and can be long: the helpers below avoid regular expressions
// that backtrack (a `\s*` or `[-. ]+$` that can start at every position is quadratic).

/** Text that must stay on one line (a heading, a list item): line breaks become spaces. */
function oneLine(text: string): string {
  return text
    .split(/[\r\n]/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join(' ')
}

/** A closing run of `#` would be read as a heading's closing sequence and dropped: escape it. */
function escapeClosingHashes(heading: string): string {
  let start = heading.length
  while (start > 0 && heading[start - 1] === '#') start--
  if (start === heading.length || (start > 0 && !/\s/.test(heading[start - 1]))) return heading
  return `${heading.slice(0, start)}\\${heading.slice(start)}`
}

/** `text` without any of `chars` at its start or end. */
function trimChars(text: string, chars: string): string {
  let start = 0
  let end = text.length
  while (start < end && chars.includes(text[start])) start++
  while (end > start && chars.includes(text[end - 1])) end--
  return text.slice(start, end)
}

/** Free text, kept as the person wrote it (it may be Markdown), with `\n` line ends. */
function block(text: string): string {
  return text.replace(/\r\n?/g, '\n').trim()
}

/** A numbered list; blank steps are left out, and a step's later lines stay inside its item. */
function steps(list: readonly string[]): string {
  return list
    // A number or bullet the person typed would make a list inside the list.
    .map((step) => block(step).replace(/^(?:(?:\d{1,9}[.)]|[-*+])(?:[ \t]+|$))+/, ''))
    .filter((step) => step !== '')
    .map((step, i) => {
      const marker = `${i + 1}. `
      const indent = ' '.repeat(marker.length)
      return marker + step.split('\n').map((line, j) => (j === 0 || line === '' ? line : indent + line)).join('\n')
    })
    .join('\n')
}

function link(text: string, target: string): string {
  return `[${text.replace(/[\\[\]]/g, '\\$&')}](${target})`
}

/** Characters that would end, escape or break a Markdown link target. */
function encodeTarget(target: string): string {
  // oxlint-disable-next-line no-control-regex -- control characters are what this encodes
  return target.replace(/[()<> \\\x00-\x1f\x7f]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`)
}

function describe(attachment: Exclude<Attachment, { kind: 'trace-link' }>): string {
  switch (attachment.kind) {
    case 'screenshot':
      return `screenshot, ${attachment.width} × ${attachment.height}`
    case 'annotated-image':
      return `annotated comparison, ${attachment.width} × ${attachment.height}`
    case 'log':
      return 'log'
    case 'har':
      return 'HAR'
  }
}

// Image types and the extensions that may already name them; the first is the one added.
const IMAGE_EXTENSIONS: Record<string, string[]> = {
  png: ['png'],
  jpeg: ['jpg', 'jpeg'],
  gif: ['gif'],
  webp: ['webp'],
  avif: ['avif'],
  bmp: ['bmp'],
  'svg+xml': ['svg'],
}

// File systems allow 255 bytes a name: room left for the extension and a `-N` suffix.
const MAX_STEM = 100
const MAX_STEM_BYTES = 200
// For an image type this build doesn't know, whose name becomes the extension.
const MAX_EXTENSION = 16

/**
 * A safe file name from an attachment's name: letters (with their combining marks), digits,
 * spaces, `.`, `_`, `-` and parentheses, with anything else (`/`, `:`, brackets) turned into `-`,
 * so a name can't reach outside the folder or hide itself; with the extension its kind needs.
 * In Unicode's composed form (NFC): a Mac's disk reads `é` written as one character or as two as
 * the same name, so two attachments must not differ only in that.
 */
function fileName(attachment: Exclude<Attachment, { kind: 'trace-link' }>): string {
  const cleaned = trimChars(attachment.name.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} ._()-]+/gu, '-'), '-. ')
  const name = cleaned || attachment.kind
  const extension = /\.([\p{L}\p{N}]*\p{L}[\p{L}\p{N}]*)$/u.exec(name)?.[1]?.toLowerCase()

  let wanted: { has: string[]; add: string } | undefined
  if (attachment.kind === 'screenshot' || attachment.kind === 'annotated-image') {
    const type = /^data:image\/([a-z0-9.+-]+)/i.exec(attachment.dataUrl)?.[1]?.toLowerCase() ?? 'png'
    const has = Object.hasOwn(IMAGE_EXTENSIONS, type)
      ? IMAGE_EXTENSIONS[type]
      : [type.replace(/[^a-z0-9]/g, '').slice(0, MAX_EXTENSION) || 'img']
    wanted = { has, add: has[0] }
  } else if (attachment.kind === 'har') {
    wanted = { has: ['har'], add: 'har' }
  } else {
    // A log is written as plain text, so it keeps only an extension that opens as text.
    wanted = { has: ['log', 'txt', 'json'], add: 'log' }
  }

  const [stem, ext] =
    wanted && !(extension !== undefined && wanted.has.includes(extension))
      ? [name, wanted.add]
      : extension !== undefined
        ? [name.slice(0, -extension.length - 1), name.slice(-extension.length)]
        : [name, '']
  // By whole characters (not UTF-16 units, which can split one), then trimmed again.
  const short = trimChars(truncate(stem), '-. ') || attachment.kind
  return `${short}${ext ? `.${ext}` : ''}`
}

/** At most MAX_STEM characters and MAX_STEM_BYTES bytes of UTF-8, cut between characters. */
function truncate(stem: string): string {
  let out = ''
  let bytes = 0
  let count = 0
  for (const char of stem) {
    const code = char.codePointAt(0) ?? 0
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4
    if (++count > MAX_STEM || bytes > MAX_STEM_BYTES) break
    out += char
  }
  return out
}

/** Gives each file a name no other has, ignoring case (a Mac's disk does): `a.log`, `a-2.log`. */
class FileNames {
  private readonly taken = new Set<string>()

  claim(name: string): string {
    const dot = name.lastIndexOf('.')
    const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']
    let candidate = name
    for (let n = 2; this.taken.has(candidate.toLowerCase()); n++) candidate = `${stem}-${n}${ext}`
    this.taken.add(candidate.toLowerCase())
    return candidate
  }
}
