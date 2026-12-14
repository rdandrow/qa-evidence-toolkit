import type { Finding } from '@qa-evidence-toolkit/core'
import { unzipSync } from 'fflate'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PngImage } from '../lib/reportExport'
import { MAX_ATTACHMENTS } from '../lib/reportFiles'
import { fakeDesktopApp } from '../test/fakeDesktopApp'
import { blankReport } from '../lib/report'
import { useAppViewStore } from './appView'
import { useKeepListStore } from './keepList'
import { useNoticeStore } from './notice'
import { useReportStore } from './report'
import {
  addPastedLog,
  addReportFiles,
  copyReportMarkdown,
  exportReport,
  MACHINE_UNKNOWN,
  MARKUP_LEFT_OUT_OF_REPORT,
  NO_COMPARISON,
  setEnvironmentFromMachine, startBlankReport, startReportFromComparison } from './reportActions'

const comparisonFindingStub = vi.hoisted(() => vi.fn<() => Finding | null>())
const markupLeftOut = vi.hoisted(() => vi.fn(() => false))
vi.mock('./comparisonExport', () => ({ comparisonFindingStub, markupLeftOut }))

const now = new Date('2026-12-13T10:42:00.000Z')
const stub: Finding = { ...blankReport('stub-1', now), title: 'Expected vs Actual' }
const detected = { os: 'macOS 26.1', browser: 'Chrome 145' }

describe('starting a report', () => {
  beforeEach(() => {
    comparisonFindingStub.mockReset()
    markupLeftOut.mockReset().mockReturnValue(false)
    useReportStore.setState({ draft: null, sent: null, kept: [], sentKept: [] })
    useAppViewStore.setState({ view: 'compare' })
    useNoticeStore.getState().clear()
  })

  it('takes the comparison to Report, and fills the environment from the machine', async () => {
    comparisonFindingStub.mockReturnValue(stub)

    await startReportFromComparison(() => Promise.resolve(detected))

    expect(useAppViewStore.getState().view).toBe('report')
    expect(useReportStore.getState().draft).toMatchObject({ title: 'Expected vs Actual', environment: detected })
  })

  it('counts the filled environment as part of the report as it started', async () => {
    comparisonFindingStub.mockReturnValue(stub)

    await startReportFromComparison(() => Promise.resolve(detected))

    const { draft, sent } = useReportStore.getState()
    expect(sent).toBe(draft)
  })

  it('leaves the environment of a report already started as the person left it', async () => {
    comparisonFindingStub.mockReturnValue(stub)
    await startReportFromComparison(() => Promise.resolve(detected))
    useReportStore.getState().setEnvironment('browser', '')

    await startReportFromComparison(() => Promise.resolve(detected))

    expect(useReportStore.getState().draft?.environment).toEqual({ os: 'macOS 26.1' })
  })

  it('says when markup on an empty panel was left out of the image, as an export does', async () => {
    comparisonFindingStub.mockReturnValue(stub)
    markupLeftOut.mockReturnValue(true)

    await startReportFromComparison(() => Promise.resolve(detected))

    expect(useReportStore.getState().draft).not.toBeNull()
    expect(useNoticeStore.getState().notice).toMatchObject({ message: MARKUP_LEFT_OUT_OF_REPORT, tone: 'info' })
  })

  it('still starts the report when asking about left-out markup fails', async () => {
    comparisonFindingStub.mockReturnValue(stub)
    markupLeftOut.mockImplementation(() => {
      throw new Error('stage torn down')
    })

    await startReportFromComparison(() => Promise.resolve(detected))

    expect(useAppViewStore.getState().view).toBe('report')
    expect(useReportStore.getState().draft).not.toBeNull()
  })

  it('stays in Compare and says why when there is no comparison to take', async () => {
    comparisonFindingStub.mockReturnValue(null)

    await startReportFromComparison(() => Promise.resolve(detected))

    expect(useAppViewStore.getState().view).toBe('compare')
    expect(useReportStore.getState().draft).toBeNull()
    expect(useNoticeStore.getState().notice).toMatchObject({ message: NO_COMPARISON, tone: 'error' })
  })

  it('says what went wrong when the comparison cannot be drawn', async () => {
    comparisonFindingStub.mockImplementation(() => {
      throw new Error('9000 × 9000 pixels is too large an image')
    })

    await startReportFromComparison(() => Promise.resolve(detected))

    expect(useReportStore.getState().draft).toBeNull()
    expect(useNoticeStore.getState().notice?.message).toMatch(/too large/)
  })

  it('still starts when the machine cannot be read', async () => {
    comparisonFindingStub.mockReturnValue(stub)

    await startReportFromComparison(() => Promise.reject(new Error('no')))

    expect(useReportStore.getState().draft?.environment).toEqual({})
  })

  it('starts a blank report with the environment filled', async () => {
    await startBlankReport(() => Promise.resolve(detected), now, 'report-1')

    expect(useReportStore.getState().draft).toEqual({ ...blankReport('report-1', now), environment: detected })
    expect(useReportStore.getState().sent).toBe(useReportStore.getState().draft)
  })

  describe('copying the report', () => {
    const clipboard = (writeText: (text: string) => Promise<void>) => ({ writeText }) as unknown as Clipboard

    it('copies the redacted Markdown of the report as it is now, and counts it as sent', async () => {
      useReportStore.getState().startBlank('report-1', now)
      useReportStore.getState().update({ title: 'Login fails for qa@example.com' })
      const writeText = vi.fn((_text: string) => Promise.resolve())

      await expect(copyReportMarkdown(clipboard(writeText))).resolves.toBe(true)

      expect(writeText).toHaveBeenCalledOnce()
      expect(writeText.mock.calls[0][0]).toMatch(/^# Login fails for \[REDACTED:email-1\]\n/)
      expect(writeText.mock.calls[0][0]).not.toContain('qa@example.com')
      expect(useReportStore.getState().sent).toBe(useReportStore.getState().draft)
      expect(useNoticeStore.getState().notice).toMatchObject({ message: 'Copied the report as Markdown', tone: 'info' })
    })

    it('copies with the values kept in this report and on the saved list, and records what was kept', async () => {
      useKeepListStore.setState({ values: ['10.0.0.12'], domains: [] })
      useReportStore.getState().startBlank('report-1', now)
      useReportStore.getState().update({ title: 'Login fails for qa@example.com on 10.0.0.12' })
      useReportStore.getState().setKept('qa@example.com', true)
      const writeText = vi.fn((_text: string) => Promise.resolve())

      await copyReportMarkdown(clipboard(writeText))
      useKeepListStore.setState({ values: [], domains: [] })

      expect(writeText.mock.calls[0][0]).toMatch(/^# Login fails for qa@example\.com on 10\.0\.0\.12\n/)
      expect(useReportStore.getState().sentKept).toEqual(['qa@example.com'])
    })

    it('says so, and counts nothing as sent, when the clipboard refuses', async () => {
      useReportStore.getState().startBlank('report-1', now)
      useReportStore.getState().update({ title: 'Save button moves' })

      await expect(copyReportMarkdown(clipboard(() => Promise.reject(new Error('Write permission denied'))))).resolves.toBe(
        false,
      )

      expect(useReportStore.getState().sent).not.toBe(useReportStore.getState().draft)
      expect(useNoticeStore.getState().notice).toMatchObject({
        message: "Couldn't copy the report: Write permission denied",
        tone: 'error',
      })
    })

    it('does nothing without a report', async () => {
      const writeText = vi.fn(() => Promise.resolve())

      await copyReportMarkdown(clipboard(writeText))

      expect(writeText).not.toHaveBeenCalled()
    })
  })

  describe('exporting the report', () => {
    const when = new Date(2026, 11, 13, 10, 42)
    const PNG = 'data:image/png;base64,iVBORw0KGgo='
    const encode = vi.fn((_dataUrl: string): Promise<PngImage> => Promise.resolve({ dataUrl: PNG, width: 4, height: 3 }))
    const download = vi.fn<(blob: Blob, name: string) => void>()
    const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes)

    beforeEach(() => {
      encode.mockClear()
      download.mockClear()
      useKeepListStore.setState({ values: [], domains: [] })
      useReportStore.getState().startBlank('report-1', now)
      useReportStore.getState().update({ title: 'Login fails for qa@example.com' })
      useReportStore.getState().addAttachment({
        kind: 'screenshot',
        name: 'shot.jpg',
        dataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
        width: 4,
        height: 3,
      })
      useReportStore.getState().addAttachment({ kind: 'log', name: 'console.log', text: 'user qa@example.com' })
    })

    async function zipped() {
      expect(download).toHaveBeenCalledOnce()
      const [blob, name] = download.mock.calls[0]
      return { name, files: unzipSync(new Uint8Array(await blob.arrayBuffer())) }
    }

    it('downloads one zip of the redacted report and its files, the images as PNG, from a browser', async () => {
      await exportReport(when, encode, download)

      const { name, files } = await zipped()
      expect(name).toBe('report-2026-12-13-1042.zip')
      expect(Object.keys(files)).toEqual([
        'report-2026-12-13-1042/report.md',
        'report-2026-12-13-1042/shot.png',
        'report-2026-12-13-1042/console.log',
      ])
      expect(text(files['report-2026-12-13-1042/report.md'])).toMatch(/^# Login fails for \[REDACTED:email-1\]\n/)
      expect(text(files['report-2026-12-13-1042/console.log'])).toBe('user [REDACTED:email-1]')
      expect(encode).toHaveBeenCalledExactlyOnceWith('data:image/jpeg;base64,/9j/4AAQ')
      expect(useNoticeStore.getState().notice).toMatchObject({ message: 'Exported report-2026-12-13-1042.zip', tone: 'info' })
    })

    it('counts the report as sent, as it was when Export was pressed, with what was kept', async () => {
      useReportStore.getState().setKept('qa@example.com', true)
      const pressed = useReportStore.getState().draft
      let finish: (image: PngImage) => void = () => {}
      encode.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))

      const exported = exportReport(when, encode, download)
      useReportStore.getState().update({ notes: 'typed while it exported' })
      finish({ dataUrl: PNG, width: 4, height: 3 })
      await exported

      const { files } = await zipped()
      expect(text(files['report-2026-12-13-1042/report.md'])).toMatch(/^# Login fails for qa@example\.com\n/)
      expect(text(files['report-2026-12-13-1042/report.md'])).not.toContain('typed while it exported')
      expect(useReportStore.getState()).toMatchObject({ sent: pressed, sentKept: ['qa@example.com'] })
    })

    it('keeps what the saved list keeps', async () => {
      useKeepListStore.setState({ values: [], domains: ['example.com'] })
      await exportReport(when, encode, download)
      const { files } = await zipped()
      expect(text(files['report-2026-12-13-1042/console.log'])).toBe('user qa@example.com')
    })

    it('writes a folder in the desktop app, where the person says', async () => {
      const app = fakeDesktopApp()
      app.saveReport.mockResolvedValue({ status: 'saved', name: 'report-2026-12-13-1042' })

      await exportReport(when, encode, download)

      expect(download).not.toHaveBeenCalled()
      const [folder, files] = app.saveReport.mock.calls[0]
      expect(folder).toBe('report-2026-12-13-1042')
      expect(files.map((file) => file.name)).toEqual(['report.md', 'shot.png', 'console.log'])
      expect(useReportStore.getState().sent).toBe(useReportStore.getState().draft)
      expect(useNoticeStore.getState().notice).toMatchObject({ message: 'Exported report-2026-12-13-1042', tone: 'info' })
    })

    it('counts nothing as sent when the desktop app’s dialog is cancelled, and says nothing', async () => {
      fakeDesktopApp()
      await exportReport(when, encode, download)
      expect(useReportStore.getState().sent).not.toBe(useReportStore.getState().draft)
      expect(useNoticeStore.getState().notice).toBeNull()
    })

    it('says why when the desktop app couldn’t save it', async () => {
      fakeDesktopApp().saveReport.mockResolvedValue({ status: 'failed', reason: 'Another dialog is open' })
      await exportReport(when, encode, download)
      expect(useReportStore.getState().sent).not.toBe(useReportStore.getState().draft)
      expect(useNoticeStore.getState().notice).toMatchObject({
        message: "Couldn't export the report: Another dialog is open",
        tone: 'error',
      })
    })

    it('says why when an image can’t be drawn again, and exports nothing', async () => {
      encode.mockRejectedValueOnce(new Error('The source image cannot be decoded.'))
      await exportReport(when, encode, download)
      expect(download).not.toHaveBeenCalled()
      expect(useNoticeStore.getState().notice).toMatchObject({
        message: "Couldn't export the report: The source image cannot be decoded.",
        tone: 'error',
      })
    })

    it('ignores Export pressed again while the first is still going', async () => {
      let finish: (image: PngImage) => void = () => {}
      encode.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))

      const first = exportReport(when, encode, download)
      await exportReport(when, encode, download)
      finish({ dataUrl: PNG, width: 4, height: 3 })
      await first
      await exportReport(when, encode, download)

      expect(encode).toHaveBeenCalledTimes(2)
      expect(download).toHaveBeenCalledTimes(2)
    })

    it('does nothing without a report', async () => {
      useReportStore.setState({ draft: null, sent: null, kept: [], sentKept: [] })
      await exportReport(when, encode, download)
      expect(download).not.toHaveBeenCalled()
      expect(encode).not.toHaveBeenCalled()
    })
  })

  describe('adding logs and HARs', () => {
    const file = (name: string, text: string, type = '') => new File([text], name, { type })
    const names = () => useReportStore.getState().draft?.attachments.map((a) => a.name)

    beforeEach(() => useReportStore.getState().startBlank('report-1', now))

    it('adds each file it can, and says which', async () => {
      await addReportFiles([file('console.log', 'boom'), file('network.har', '{"log":{"entries":[]}}')])

      expect(names()).toEqual(['console.log', 'network.har'])
      expect(useNoticeStore.getState().notice).toMatchObject({ message: 'Added console.log and network.har', tone: 'info' })
    })

    it('adds the rest when one can’t be added, and says why that one wasn’t', async () => {
      await addReportFiles([file('shot.png', 'x', 'image/png'), file('console.log', 'boom')])

      expect(names()).toEqual(['console.log'])
      expect(useNoticeStore.getState().notice).toMatchObject({
        message: 'Added console.log. shot.png is an image. Screenshots go in Compare.',
        tone: 'error',
      })
    })

    it('adds nothing without a report', async () => {
      useReportStore.setState({ draft: null, sent: null, kept: [], sentKept: [] })
      await addReportFiles([file('console.log', 'boom')])
      expect(useNoticeStore.getState().notice).toBeNull()
    })

    it('adds no more than a report holds, and names what it left out', async () => {
      const full = Array.from({ length: MAX_ATTACHMENTS - 1 }, (_, i) => ({ kind: 'log' as const, name: `${i}.log`, text: 'x' }))
      useReportStore.setState((state) => ({ draft: state.draft && { ...state.draft, attachments: full } }))

      await addReportFiles([file('last.log', 'x'), file('one-more.log', 'x'), file('two-more.har', '{"log":{"entries":[]}}')])

      expect(names()).toHaveLength(MAX_ATTACHMENTS)
      expect(names()?.at(-1)).toBe('last.log')
      expect(useNoticeStore.getState().notice).toMatchObject({
        message: `Added last.log. A report holds at most ${MAX_ATTACHMENTS} attachments: one-more.log and two-more.har weren’t added.`,
        tone: 'error',
      })
      expect(addPastedLog('more')).toBe(false)
      expect(useNoticeStore.getState().notice).toMatchObject({
        message: `A report holds at most ${MAX_ATTACHMENTS} attachments. Remove one to add another.`,
        tone: 'error',
      })
    })

    it('adds pasted text as a log named for the next free number', () => {
      expect(addPastedLog('Uncaught TypeError')).toBe(true)
      expect(addPastedLog('second')).toBe(true)

      expect(useReportStore.getState().draft?.attachments).toEqual([
        { kind: 'log', name: 'pasted-log-1.txt', text: 'Uncaught TypeError' },
        { kind: 'log', name: 'pasted-log-2.txt', text: 'second' },
      ])
      expect(useNoticeStore.getState().notice).toMatchObject({ message: 'Added pasted-log-2.txt', tone: 'info' })
    })

    it('adds no blank log, and none too large, and says why', () => {
      expect(addPastedLog('  \n ')).toBe(false)
      expect(addPastedLog('x'.repeat(2 * 1024 * 1024 + 1))).toBe(false)

      expect(useReportStore.getState().draft?.attachments).toEqual([])
      expect(useNoticeStore.getState().notice).toMatchObject({
        message: 'The pasted log is larger than 2 MB. Add the part that shows the problem.',
        tone: 'error',
      })
    })
  })

  describe('using this machine', () => {
    beforeEach(() => {
      useReportStore.getState().startBlank('report-1', now)
      useReportStore.getState().setEnvironment('os', 'macOS 15')
    })

    it('sets the OS and browser over what was typed, and says so', async () => {
      await setEnvironmentFromMachine(() => Promise.resolve(detected))

      expect(useReportStore.getState().draft?.environment).toEqual(detected)
      expect(useNoticeStore.getState().notice).toMatchObject({ message: 'Set the OS and browser from this machine', tone: 'info' })
    })

    it('names only what it set (the desktop app tells no browser)', async () => {
      await setEnvironmentFromMachine(() => Promise.resolve({ os: 'macOS 26.1' }))

      expect(useNoticeStore.getState().notice).toMatchObject({ message: 'Set the OS from this machine', tone: 'info' })
    })

    it('says so, and changes nothing, when the machine can’t be read', async () => {
      await setEnvironmentFromMachine(() => Promise.reject(new Error('no')))
      expect(useNoticeStore.getState().notice).toMatchObject({ message: MACHINE_UNKNOWN, tone: 'error' })

      await setEnvironmentFromMachine(() => Promise.resolve({}))
      expect(useNoticeStore.getState().notice).toMatchObject({ message: MACHINE_UNKNOWN, tone: 'error' })
      expect(useReportStore.getState().draft?.environment).toEqual({ os: 'macOS 15' })
    })
  })
})
