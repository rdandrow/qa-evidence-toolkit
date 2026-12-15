import type { Finding } from '@qa-evidence-toolkit/core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { blankReport } from '../lib/report'
import { useReportStore } from './report'

const now = new Date('2026-12-13T10:42:00.000Z')

const comparison = (title = 'Expected vs Actual'): Finding => ({
  ...blankReport('stub-1', now),
  title,
  attachments: [{ kind: 'screenshot', name: 'expected.png', dataUrl: 'data:image/png;base64,QUJD', width: 1, height: 1 }],
})

const draft = () => {
  const report = useReportStore.getState().draft
  if (!report) throw new Error('no draft')
  return report
}

/** Calls `act`, and says whether the store told its subscribers about a change. */
function notifies(act: () => void): boolean {
  const listener = vi.fn()
  const stop = useReportStore.subscribe(listener)
  act()
  stop()
  return listener.mock.calls.length > 0
}

describe('useReportStore', () => {
  beforeEach(() => {
    useReportStore.setState({ draft: null, sent: null, kept: [], sentKept: [] })
  })

  it('has no report until one is started', () => {
    expect(useReportStore.getState().draft).toBeNull()
  })

  it('starts a report from a comparison', () => {
    useReportStore.getState().start(comparison())

    expect(draft().title).toBe('Expected vs Actual')
    expect(draft().attachments).toHaveLength(1)
  })

  it('brings a comparison into the report already started, keeping what was written', () => {
    const { start, update } = useReportStore.getState()
    start(comparison())
    update({ title: 'Save button moves', summary: 'It jumps' })

    start(comparison('Figma vs iOS'))

    expect(draft()).toMatchObject({ id: 'stub-1', title: 'Save button moves', summary: 'It jumps' })
  })

  it('starts a blank report', () => {
    useReportStore.getState().startBlank('report-1', now)

    expect(draft()).toEqual(blankReport('report-1', now))
  })

  it('changes the text fields and the severity', () => {
    const { start, update } = useReportStore.getState()
    start(comparison())

    update({ expected: 'Stays put', actual: 'Moves', notes: 'Since 1.3', severity: 'major' })
    expect(draft()).toMatchObject({ expected: 'Stays put', actual: 'Moves', notes: 'Since 1.3', severity: 'major' })

    update({ severity: undefined })
    expect(draft()).not.toHaveProperty('severity')
  })

  it('changes one environment field, and drops one emptied', () => {
    const { start, setEnvironment } = useReportStore.getState()
    start(comparison())

    setEnvironment('url', 'https://example.test')
    setEnvironment('os', 'macOS 26.1')
    expect(draft().environment).toEqual({ url: 'https://example.test', os: 'macOS 26.1' })

    setEnvironment('url', '')
    expect(draft().environment).toEqual({ os: 'macOS 26.1' })
  })

  it("sets the environment fields this machine tells, over what was typed, and leaves the rest", () => {
    const { start, setEnvironment, setFromMachine } = useReportStore.getState()
    start(comparison())
    setEnvironment('os', 'macOS 15')
    setEnvironment('browser', 'Safari 18')
    setEnvironment('url', 'https://example.test')

    setFromMachine({ os: 'macOS 26.1' })

    expect(draft().environment).toEqual({ os: 'macOS 26.1', browser: 'Safari 18', url: 'https://example.test' })
  })

  it('adds, changes and removes steps', () => {
    const { start, addStep, setStep, removeStep } = useReportStore.getState()
    start(comparison())

    addStep()
    addStep()
    setStep(0, 'Open settings')
    setStep(1, 'Click Save')
    expect(draft().steps).toEqual(['Open settings', 'Click Save'])

    removeStep(0)
    expect(draft().steps).toEqual(['Click Save'])
  })

  it('removes an attachment', () => {
    const { start, removeAttachment } = useReportStore.getState()
    start(comparison())

    removeAttachment(0)

    expect(draft().attachments).toEqual([])
  })

  it('counts a report as sent as it was started, and when marked sent', () => {
    const { start, update, markSent } = useReportStore.getState()
    start(comparison())
    expect(useReportStore.getState().sent).toBe(draft())

    update({ title: 'Save button moves' })
    expect(useReportStore.getState().sent).not.toBe(draft())

    markSent(draft(), [])
    expect(useReportStore.getState().sent).toBe(draft())
    expect(notifies(() => markSent(draft(), []))).toBe(false)
  })

  it('keeps or redacts a value for this report, once each', () => {
    const { start, setKept } = useReportStore.getState()
    start(comparison())

    setKept('qa@example.test', true)
    setKept('10.0.0.12', true)
    expect(notifies(() => setKept('qa@example.test', true))).toBe(false)
    expect(useReportStore.getState().kept).toEqual(['qa@example.test', '10.0.0.12'])

    setKept('qa@example.test', false)
    expect(notifies(() => setKept('qa@example.test', false))).toBe(false)
    expect(useReportStore.getState().kept).toEqual(['10.0.0.12'])
  })

  it('records what was kept when the report went out', () => {
    const { start, setKept, markSent } = useReportStore.getState()
    start(comparison())
    setKept('qa@example.test', true)

    markSent(draft(), ['qa@example.test'])

    expect(useReportStore.getState().sentKept).toEqual(['qa@example.test'])
  })

  it('keeps the values kept when the comparison comes again, and forgets them with a new report', () => {
    const { start, setKept, discard, startBlank } = useReportStore.getState()
    start(comparison())
    setKept('qa@example.test', true)

    start(comparison('Figma vs iOS'))
    expect(useReportStore.getState().kept).toEqual(['qa@example.test'])

    discard()
    expect(useReportStore.getState()).toMatchObject({ kept: [], sentKept: [] })

    setKept('x', true)
    expect(useReportStore.getState().kept).toEqual([])

    startBlank('report-2', now)
    useReportStore.getState().setKept('qa@example.test', true)
    startBlank('report-3', now)
    expect(useReportStore.getState().kept).toEqual([])
  })

  it('keeps a report counted as sent through an edit undone by hand, when the comparison comes again', () => {
    const { start, update } = useReportStore.getState()
    start(comparison())
    update({ title: 'x' })
    update({ title: 'Expected vs Actual' })

    start(comparison('Figma vs iOS'))

    expect(useReportStore.getState().sent).toBe(draft())
  })

  it('adds an attachment after the others, and nothing without a report', () => {
    const log = { kind: 'log', name: 'console.log', text: 'boom' } as const
    expect(notifies(() => useReportStore.getState().addAttachment(log))).toBe(false)

    useReportStore.getState().start(comparison())
    useReportStore.getState().addAttachment(log)

    expect(draft().attachments.map((a) => a.name)).toEqual(['expected.png', 'console.log'])
  })

  it('discards the report', () => {
    const { start, discard } = useReportStore.getState()
    start(comparison())

    discard()

    expect(useReportStore.getState().draft).toBeNull()
  })

  it('tells no one when nothing changes', () => {
    const { start, update, setEnvironment, setFromMachine, setStep, removeStep, removeAttachment, addStep } =
      useReportStore.getState()

    expect(notifies(() => update({ title: 'x' }))).toBe(false)
    expect(notifies(() => addStep())).toBe(false)
    expect(notifies(() => useReportStore.getState().discard())).toBe(false)

    start(comparison())
    expect(notifies(() => update({ title: 'Expected vs Actual' }))).toBe(false)
    expect(notifies(() => update({ severity: undefined }))).toBe(false)
    expect(notifies(() => setEnvironment('os', ''))).toBe(false)
    expect(notifies(() => setFromMachine({}))).toBe(false)
    setEnvironment('os', 'macOS 26.1')
    expect(notifies(() => setFromMachine({ os: 'macOS 26.1' }))).toBe(false)
    expect(notifies(() => setStep(3, 'x'))).toBe(false)
    expect(notifies(() => removeStep(3))).toBe(false)
    expect(notifies(() => removeAttachment(5))).toBe(false)
  })
})
