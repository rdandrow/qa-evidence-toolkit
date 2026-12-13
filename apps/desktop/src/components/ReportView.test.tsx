import type { Finding } from '@qa-evidence-toolkit/core'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as report from '../lib/report'
import { blankReport } from '../lib/report'
import { fakeDesktopApp } from '../test/fakeDesktopApp'
import { useAppViewStore } from '../store/appView'
import { useImageSlotsStore } from '../store/imageSlots'
import { useReportStore } from '../store/report'
import { ReportView } from './ReportView'

const actions = vi.hoisted(() => ({
  startReportFromComparison: vi.fn(() => Promise.resolve()),
  startBlankReport: vi.fn(() => Promise.resolve()),
  copyReportMarkdown: vi.fn(() => Promise.resolve()),
}))
vi.mock('../store/reportActions', () => actions)

const now = new Date('2026-12-13T10:42:00.000Z')
const image = { name: 'shot.png', dataUrl: 'data:image/png;base64,abc', width: 100, height: 50 }

const draft = () => useReportStore.getState().draft as Finding
const markdown = () => screen.getByTestId('report-markdown')

function startWith(report: Partial<Finding> = {}) {
  useReportStore.setState({ draft: { ...blankReport('report-1', now), ...report }, sent: null })
}

describe('ReportView', () => {
  beforeEach(() => {
    useReportStore.setState({ draft: null, sent: null })
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
    Object.values(actions).forEach((action) => action.mockClear())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe('before a report is started', () => {
    it('starts a blank report', async () => {
      render(<ReportView />)

      await userEvent.click(screen.getByRole('button', { name: 'Start a blank report' }))

      expect(actions.startBlankReport).toHaveBeenCalledOnce()
    })

    it('sends a report of the comparison to Compare, where its canvas is', async () => {
      useAppViewStore.setState({ view: 'report' })
      useImageSlotsStore.setState({ slots: { A: image, B: null } })
      render(<ReportView />)

      expect(screen.getByText(/choose Start report in Compare/)).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Go to Compare' }))

      expect(useAppViewStore.getState().view).toBe('compare')
      expect(actions.startReportFromComparison).not.toHaveBeenCalled()
    })
  })

  it('writes each field into the report, and the preview follows', async () => {
    startWith()
    render(<ReportView />)

    await userEvent.type(screen.getByRole('textbox', { name: 'Title' }), 'Save button moves')
    await userEvent.type(screen.getByRole('textbox', { name: 'Summary' }), 'It jumps')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Severity' }), 'Major')
    await userEvent.type(screen.getByRole('textbox', { name: 'URL' }), 'https://example.test/settings')
    await userEvent.type(screen.getByRole('textbox', { name: 'Expected' }), 'Stays put')
    await userEvent.type(screen.getByRole('textbox', { name: 'Actual' }), 'Moves right')
    await userEvent.type(screen.getByRole('textbox', { name: 'Notes' }), 'Since 1.3')

    expect(draft()).toMatchObject({
      title: 'Save button moves',
      summary: 'It jumps',
      severity: 'major',
      environment: { url: 'https://example.test/settings' },
      expected: 'Stays put',
      actual: 'Moves right',
      notes: 'Since 1.3',
    })
    expect(markdown()).toHaveTextContent(/^# Save button moves \*\*Severity:\*\* Major ## Summary It jumps/)
    expect(markdown()).toHaveTextContent('- **URL:** https://example.test/settings')
  })

  it('takes the severity away again', async () => {
    startWith({ severity: 'minor' })
    render(<ReportView />)

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Severity' }), 'None')

    expect(draft()).not.toHaveProperty('severity')
  })

  it('adds, writes and removes steps', async () => {
    startWith()
    render(<ReportView />)

    await userEvent.click(screen.getByRole('button', { name: '+ Add step' }))
    await userEvent.click(screen.getByRole('button', { name: '+ Add step' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Step 1' }), 'Open settings')
    await userEvent.type(screen.getByRole('textbox', { name: 'Step 2' }), 'Click Save')
    expect(markdown()).toHaveTextContent('1. Open settings 2. Click Save')

    await userEvent.click(screen.getByRole('button', { name: 'Remove step 1' }))
    expect(draft().steps).toEqual(['Click Save'])
  })

  it('lists the attachments, and removes one', async () => {
    startWith({
      attachments: [
        { kind: 'screenshot', name: 'expected.png', dataUrl: image.dataUrl, width: 100, height: 50 },
        { kind: 'annotated-image', name: 'comparison.png', dataUrl: image.dataUrl, width: 200, height: 50 },
      ],
    })
    render(<ReportView />)

    const list = screen.getByRole('group', { name: 'Attachments' })
    expect(within(list).getByText('Screenshot, 100 × 50')).toBeInTheDocument()
    expect(within(list).getByText('Annotated comparison, 200 × 50')).toBeInTheDocument()

    await userEvent.click(within(list).getByRole('button', { name: 'Remove expected.png' }))

    expect(draft().attachments.map((a) => a.name)).toEqual(['comparison.png'])
  })

  it('shows the report redacted, with each placeholder marked and the count beside it', () => {
    startWith({ title: 'Login fails', actual: 'Mail qa@example.com, then dev@example.com' })
    render(<ReportView />)

    expect(markdown()).not.toHaveTextContent('example.com')
    const marks = within(markdown()).getAllByText(/^\[REDACTED:email-\d\]$/)
    expect(marks.map((mark) => mark.tagName)).toEqual(['MARK', 'MARK'])
    expect(screen.getByText('2 items redacted')).toBeInTheDocument()
  })

  it('counts the highlights it shows, the summary repeating the title included', () => {
    startWith({ title: 'Login fails for qa@example.com' })
    render(<ReportView />)

    expect(within(markdown()).getAllByText('[REDACTED:email-1]')).toHaveLength(2)
    expect(screen.getByText('2 items redacted')).toBeInTheDocument()
  })

  it('does not count or mark placeholder text the person pasted in', () => {
    startWith({ title: 'Save button moves', notes: 'seen with [REDACTED:email-1]' })
    render(<ReportView />)

    expect(within(markdown()).queryAllByText(/REDACTED/, { selector: 'mark' })).toEqual([])
    expect(screen.getByText('Nothing redacted')).toBeInTheDocument()
  })

  it('names a report with no title in the preview', () => {
    startWith()
    render(<ReportView />)

    expect(markdown()).toHaveTextContent(/^# Untitled report/)
    expect(screen.getByText('Nothing redacted')).toBeInTheDocument()
  })

  it('copies the report as Markdown', async () => {
    startWith({ title: 'Save button moves' })
    render(<ReportView />)

    await userEvent.click(screen.getByRole('button', { name: 'Copy Markdown' }))

    expect(actions.copyReportMarkdown).toHaveBeenCalledOnce()
  })

  it("turns off the menu's Export and Copy, which are Compare's", () => {
    const app = fakeDesktopApp()
    startWith()

    render(<ReportView />)

    expect(app.setHasImage).toHaveBeenLastCalledWith(false)
  })

  it('fills the empty environment fields from this machine', async () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36',
    })
    startWith({ environment: { os: 'macOS 15' } })
    render(<ReportView />)

    await userEvent.click(screen.getByRole('button', { name: 'Fill from this machine' }))

    await vi.waitFor(() => expect(draft().environment).toEqual({ os: 'macOS 15', browser: 'Chrome 145' }))
  })

  it('says why when the preview cannot be made, and offers no copy', () => {
    vi.spyOn(report, 'reportPreview').mockImplementation(() => {
      throw new Error('not a valid finding')
    })
    startWith()
    render(<ReportView />)

    expect(screen.getByRole('alert')).toHaveTextContent('The preview can’t be shown: not a valid finding')
    expect(screen.getByRole('button', { name: 'Copy Markdown' })).toBeDisabled()
  })
})
