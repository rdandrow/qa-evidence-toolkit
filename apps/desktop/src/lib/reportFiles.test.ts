import { describe, expect, it } from 'vitest'
import { MOST_REPORT_FILES } from './desktopApp'
import { MAX_ATTACHMENTS, MAX_HAR_BYTES, MAX_TEXT_BYTES, nextLogName, readReportFile, reportFileKind } from './reportFiles'

const file = (name: string, text: string, type = '') => new File([text], name, { type })

const HAR = JSON.stringify({
  log: {
    entries: [
      {
        request: { method: 'GET', url: 'https://example.test/', headers: [{ name: 'Cookie', value: 'session=s3cr3t' }] },
        response: { status: 200 },
      },
    ],
  },
})

describe('reportFileKind', () => {
  it('knows a HAR, a log and a screenshot by name or type', () => {
    expect(reportFileKind(file('network.HAR', ''))).toBe('har')
    expect(reportFileKind(file('console.log', ''))).toBe('log')
    expect(reportFileKind(file('notes.txt', ''))).toBe('log')
    expect(reportFileKind(file('output', '', 'text/plain'))).toBe('log')
    expect(reportFileKind(file('shot.png', '', 'image/png'))).toBe('image')
    expect(reportFileKind(file('shot.webp', ''))).toBe('image')
    expect(reportFileKind(file('report.pdf', '', 'application/pdf'))).toBeNull()
  })
})

describe('readReportFile', () => {
  it('adds a log as it is', async () => {
    expect(await readReportFile(file('console.log', 'TypeError: x is undefined\n'))).toEqual({
      kind: 'log',
      name: 'console.log',
      text: 'TypeError: x is undefined\n',
    })
  })

  it('adds a HAR trimmed to what a report keeps', async () => {
    const attachment = await readReportFile(file('network.har', HAR))
    expect(attachment).toMatchObject({ kind: 'har', name: 'network.har' })
    expect(attachment.text).toContain('"url": "https://example.test/"')
    expect(attachment.text).not.toContain('s3cr3t')
  })

  it('says why a HAR can’t be added', async () => {
    await expect(readReportFile(file('network.har', 'nope'))).rejects.toThrow('network.har: Not a HAR file. It isn’t JSON.')
  })

  it('sends a screenshot to Compare, and refuses anything else', async () => {
    await expect(readReportFile(file('shot.png', 'x', 'image/png'))).rejects.toThrow(
      'shot.png is an image. Screenshots go in Compare.',
    )
    await expect(readReportFile(file('report.pdf', 'x', 'application/pdf'))).rejects.toThrow(
      'report.pdf can’t be added. A report takes logs (.log, .txt) and HAR files (.har).',
    )
  })

  it('refuses a log larger than the limit, and a HAR still larger once trimmed', async () => {
    await expect(readReportFile(file('big.log', 'x'.repeat(MAX_TEXT_BYTES + 1)))).rejects.toThrow(
      'big.log is larger than 2 MB. Add the part that shows the problem.',
    )
    await expect(readReportFile(file('edge.log', 'x'.repeat(MAX_TEXT_BYTES)))).resolves.toMatchObject({ kind: 'log' })

    const entry = { request: { method: 'GET', url: `https://example.test/${'a'.repeat(1000)}` }, response: {} }
    const huge = JSON.stringify({ log: { entries: Array.from({ length: 2500 }, () => entry) } })
    await expect(readReportFile(file('huge.har', huge))).rejects.toThrow('huge.har is larger than 2 MB')
  })

  it('doesn’t read a HAR too large to trim', async () => {
    const huge = file('huge.har', '')
    Object.defineProperty(huge, 'size', { value: MAX_HAR_BYTES + 1 })
    await expect(readReportFile(huge)).rejects.toThrow('huge.har is larger than 100 MB. Save a HAR of only the requests that show the problem.')
  })

  it('counts the limit in bytes, not characters', async () => {
    const text = 'é'.repeat(MAX_TEXT_BYTES / 2 + 1)
    await expect(readReportFile(file('accents.log', text))).rejects.toThrow('larger than 2 MB')
  })
})

describe('MAX_ATTACHMENTS', () => {
  it('leaves room for report.md in the most files the desktop app will save', () => {
    expect(MAX_ATTACHMENTS).toBe(MOST_REPORT_FILES - 1)
  })
})

describe('nextLogName', () => {
  it('names a pasted log for the first number no attachment has', () => {
    expect(nextLogName([])).toBe('pasted-log-1.txt')
    expect(nextLogName(['pasted-log-1.txt', 'console.log', 'pasted-log-3.txt'])).toBe('pasted-log-2.txt')
  })
})
