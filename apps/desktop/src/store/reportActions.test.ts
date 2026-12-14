import type { Finding } from '@qa-evidence-toolkit/core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { blankReport } from '../lib/report'
import { useAppViewStore } from './appView'
import { useKeepListStore } from './keepList'
import { useNoticeStore } from './notice'
import { useReportStore } from './report'
import {
  addPastedLog,
  addReportFiles,
  copyReportMarkdown,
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

      await copyReportMarkdown(clipboard(writeText))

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

      await copyReportMarkdown(clipboard(() => Promise.reject(new Error('Write permission denied'))))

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
