import type { Finding } from '@qa-evidence-toolkit/core'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as report from '../lib/report'
import { blankReport } from '../lib/report'
import { fakeDesktopApp } from '../test/fakeDesktopApp'
import { useAppViewStore } from '../store/appView'
import { useImageSlotsStore } from '../store/imageSlots'
import { useKeepListStore } from '../store/keepList'
import { useReportStore } from '../store/report'
import { useShortcutsHelpStore } from '../store/shortcutsHelp'
import { ReportView } from './ReportView'

const actions = vi.hoisted(() => ({
  startReportFromComparison: vi.fn(() => Promise.resolve()),
  startBlankReport: vi.fn(() => Promise.resolve()),
  copyReportMarkdown: vi.fn(() => Promise.resolve(true)),
  exportReport: vi.fn(() => Promise.resolve()),
  setEnvironmentFromMachine: vi.fn(() => Promise.resolve()),
  addReportFiles: vi.fn((_files: File[]) => Promise.resolve()),
  addPastedLog: vi.fn((_text: string) => true),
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
    useReportStore.setState({ draft: null, sent: null, kept: [], sentKept: [] })
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
    useKeepListStore.setState({ values: [], domains: [] })
    Object.values(actions).forEach((action) => action.mockClear())
  })

  afterEach(() => {
    useShortcutsHelpStore.setState({ open: false })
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

  describe('the copy button', () => {
    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))
    afterEach(() => vi.useRealTimers())
    const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

    it('says Copied for two seconds once the report is on the clipboard, then Copy Markdown again', async () => {
      startWith({ title: 'Save button moves' })
      render(<ReportView />)

      await user().click(screen.getByRole('button', { name: 'Copy Markdown' }))

      expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument()
      act(() => vi.advanceTimersByTime(1900))
      expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument()
      act(() => vi.advanceTimersByTime(200))
      expect(screen.getByRole('button', { name: 'Copy Markdown' })).toBeInTheDocument()
    })

    it('keeps saying Copy Markdown when the copy failed', async () => {
      actions.copyReportMarkdown.mockResolvedValueOnce(false)
      startWith({ title: 'Save button moves' })
      render(<ReportView />)

      await user().click(screen.getByRole('button', { name: 'Copy Markdown' }))

      expect(actions.copyReportMarkdown).toHaveBeenCalledOnce()
      expect(screen.getByRole('button', { name: 'Copy Markdown' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Copied' })).not.toBeInTheDocument()
    })

    it('stops saying Copied when a second copy fails', async () => {
      startWith({ title: 'Save button moves' })
      render(<ReportView />)
      await user().click(screen.getByRole('button', { name: 'Copy Markdown' }))
      actions.copyReportMarkdown.mockResolvedValueOnce(false)

      await user().click(await screen.findByRole('button', { name: 'Copied' }))

      expect(await screen.findByRole('button', { name: 'Copy Markdown' })).toBeInTheDocument()
    })

    it('stops saying Copied when a second copy fails after the first, still at work when it was pressed, succeeded', async () => {
      let first = (_done: boolean) => {}
      let second = (_done: boolean) => {}
      actions.copyReportMarkdown
        .mockReturnValueOnce(new Promise((resolve) => (first = resolve)))
        .mockReturnValueOnce(new Promise((resolve) => (second = resolve)))
      startWith({ title: 'Save button moves' })
      render(<ReportView />)
      const button = screen.getByRole('button', { name: 'Copy Markdown' })
      await user().click(button)
      await user().click(button)
      await act(async () => first(true))
      expect(button).toHaveAccessibleName('Copied')

      await act(async () => second(false))

      expect(button).toHaveAccessibleName('Copy Markdown')
    })

    it('starts its two seconds again when pressed again', async () => {
      startWith({ title: 'Save button moves' })
      render(<ReportView />)
      await user().click(screen.getByRole('button', { name: 'Copy Markdown' }))
      act(() => vi.advanceTimersByTime(1500))

      await user().click(await screen.findByRole('button', { name: 'Copied' }))
      act(() => vi.advanceTimersByTime(1500))

      expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument()
    })
  })

  it('exports the report', async () => {
    startWith({ title: 'Save button moves' })
    render(<ReportView />)

    await userEvent.click(screen.getByRole('button', { name: 'Export' }))

    expect(actions.exportReport).toHaveBeenCalledOnce()
  })

  describe('exporting from the menu and the keyboard', () => {
    it('tells the menu it is Report, with a report to export', () => {
      const app = fakeDesktopApp()
      startWith()

      render(<ReportView />)

      expect(app.setMenuState).toHaveBeenLastCalledWith({ view: 'report', canExport: true })
    })

    it('tells the menu there is nothing to export before a report is started', () => {
      const app = fakeDesktopApp()

      render(<ReportView />)

      expect(app.setMenuState).toHaveBeenLastCalledWith({ view: 'report', canExport: false })
    })

    it('tells the menu there is nothing to export while the preview cannot be made', () => {
      const app = fakeDesktopApp()
      vi.spyOn(report, 'reportPreview').mockImplementation(() => {
        throw new Error('not a valid finding')
      })
      startWith()

      render(<ReportView />)
      app.choose('export')

      expect(app.setMenuState).toHaveBeenLastCalledWith({ view: 'report', canExport: false })
      expect(actions.exportReport).not.toHaveBeenCalled()
    })

    it('takes the key and exports nothing while the preview cannot be made: the report is on screen, so Save Page stays away', () => {
      vi.spyOn(report, 'reportPreview').mockImplementation(() => {
        throw new Error('not a valid finding')
      })
      startWith()
      render(<ReportView />)

      const taken = !fireEvent.keyDown(window, { key: 's', ctrlKey: true })

      expect(taken).toBe(true)
      expect(actions.exportReport).not.toHaveBeenCalled()
    })

    it('exports the report when the menu says to, closing the shortcuts panel so the result shows', () => {
      const app = fakeDesktopApp()
      startWith({ title: 'Save button moves' })
      render(<ReportView />)
      useShortcutsHelpStore.getState().setOpen(true)

      app.choose('export')

      expect(actions.exportReport).toHaveBeenCalledOnce()
      expect(useShortcutsHelpStore.getState().open).toBe(false)
    })

    it('does nothing for the menu’s Copy, which is Compare’s', () => {
      const app = fakeDesktopApp()
      startWith({ title: 'Save button moves' })
      render(<ReportView />)

      app.choose('copy')

      expect(actions.copyReportMarkdown).not.toHaveBeenCalled()
      expect(actions.exportReport).not.toHaveBeenCalled()
    })

    it('exports the report on ⌘S or Ctrl+S in a browser, while typing in a field too', async () => {
      startWith({ title: 'Save button moves' })
      render(<ReportView />)
      await userEvent.click(screen.getByLabelText('Title'))

      const taken = !fireEvent.keyDown(document.activeElement as Element, { key: 's', ctrlKey: true })

      expect(actions.exportReport).toHaveBeenCalledOnce()
      // The browser's own Save Page stays away.
      expect(taken).toBe(true)
    })

    it('leaves the key to the browser before a report is started', () => {
      render(<ReportView />)

      const taken = !fireEvent.keyDown(window, { key: 's', ctrlKey: true })

      expect(actions.exportReport).not.toHaveBeenCalled()
      expect(taken).toBe(false)
    })

    it('names the shortcut in the Export button’s tooltip', () => {
      startWith()
      render(<ReportView />)

      expect(screen.getByRole('button', { name: 'Export' })).toHaveAttribute(
        'title',
        'Export report.md and its attachments (Ctrl+S)',
      )
    })
  })

  it('sets the environment from this machine', async () => {
    startWith()
    render(<ReportView />)

    await userEvent.click(screen.getByRole('button', { name: 'Use this machine' }))

    expect(actions.setEnvironmentFromMachine).toHaveBeenCalledOnce()
  })

  it('says why when the preview cannot be made, and offers no copy or export', () => {
    vi.spyOn(report, 'reportPreview').mockImplementation(() => {
      throw new Error('not a valid finding')
    })
    startWith()
    render(<ReportView />)

    expect(screen.getByRole('alert')).toHaveTextContent('The preview can’t be shown: not a valid finding')
    expect(screen.getByRole('button', { name: 'Copy Markdown' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled()
  })

  describe('the redaction review', () => {
    const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJlLXZhbHVl'
    const found = () => screen.getByRole('list', { name: 'Found in the report' })
    const row = (text: string) => within(found()).getByText(text).closest('li') as HTMLElement

    beforeEach(() =>
      startWith({
        title: 'Save fails for qa@example.test',
        actual: `Server 10.0.0.12 got Bearer ${TOKEN}`,
      }),
    )

    it('lists each value found, redacted, with its placeholder', () => {
      render(<ReportView />)

      expect(within(row('qa@example.test')).getByText('Email')).toBeInTheDocument()
      expect(within(row('qa@example.test')).getByText('[REDACTED:email-1]')).toBeInTheDocument()
      expect(within(row('10.0.0.12')).getByText('IP address')).toBeInTheDocument()
      expect(screen.getByTestId('redaction-count')).toHaveTextContent('3 redacted')
    })

    it('keeps a value in this report, and redacts it again', async () => {
      render(<ReportView />)

      await userEvent.click(within(row('qa@example.test')).getByRole('button', { name: 'Keep' }))

      expect(useReportStore.getState().kept).toEqual(['qa@example.test'])
      expect(markdown()).toHaveTextContent('# Save fails for qa@example.test')
      expect(within(row('qa@example.test')).getByText('Kept in this report')).toBeInTheDocument()
      expect(screen.getByTestId('redaction-count')).toHaveTextContent('2 redacted, 1 kept')

      await userEvent.click(within(row('qa@example.test')).getByRole('button', { name: 'Redact' }))
      expect(useReportStore.getState().kept).toEqual([])
    })

    it('shows a kept value in the log it was found in, on that log’s tab', async () => {
      startWith({
        title: 'Save button moves',
        attachments: [{ kind: 'log', name: 'console.log', text: 'TypeError for qa@example.test' }],
      })
      render(<ReportView />)
      await userEvent.click(screen.getByRole('tab', { name: 'console.log' }))
      expect(markdown()).toHaveTextContent('TypeError for [REDACTED:email-1]')

      await userEvent.click(within(found()).getByRole('button', { name: 'Keep' }))

      expect(screen.getByRole('tab', { name: 'console.log' })).toHaveAttribute('aria-selected', 'true')
      expect(markdown()).toHaveTextContent('TypeError for qa@example.test')
      expect(markdown().querySelectorAll('mark')).toHaveLength(0)
    })

    it('saves an IP address to the safe list straight away, and takes it off again', async () => {
      render(<ReportView />)

      await userEvent.click(within(row('10.0.0.12')).getByRole('button', { name: 'Add to safe list' }))
      expect(useKeepListStore.getState().values).toEqual(['10.0.0.12'])
      expect(within(row('10.0.0.12')).getByText('On your safe list')).toBeInTheDocument()
      expect(within(row('10.0.0.12')).queryByRole('button', { name: 'Keep' })).not.toBeInTheDocument()

      await userEvent.click(within(row('10.0.0.12')).getByRole('button', { name: 'Remove from safe list' }))
      expect(useKeepListStore.getState().values).toEqual([])
    })

    describe('an email address', () => {
      beforeEach(() => startWith({ title: 'Save fails for qa@example.test', actual: 'Mail ops@example.test' }))

      it('asks whether to save the address or everyone at its domain, and saves nothing until told', async () => {
        render(<ReportView />)
        const add = within(row('qa@example.test')).getByRole('button', { name: 'Add to safe list' })

        await userEvent.click(add)

        expect(add).toHaveAttribute('aria-expanded', 'true')
        expect(within(row('qa@example.test')).getByRole('button', { name: 'This address' })).toHaveFocus()
        expect(within(row('qa@example.test')).getByRole('button', { name: 'Everyone at @example.test' })).toBeInTheDocument()
        expect(useKeepListStore.getState()).toMatchObject({ values: [], domains: [] })
      })

      it('saves this address only', async () => {
        render(<ReportView />)

        await userEvent.click(within(row('qa@example.test')).getByRole('button', { name: 'Add to safe list' }))
        await userEvent.click(within(row('qa@example.test')).getByRole('button', { name: 'This address' }))

        expect(useKeepListStore.getState()).toMatchObject({ values: ['qa@example.test'], domains: [] })
        expect(within(row('qa@example.test')).getByText('On your safe list')).toBeInTheDocument()
        expect(within(row('ops@example.test')).getByText('[REDACTED:email-1]')).toBeInTheDocument()
      })

      it('saves everyone at the domain, and takes the domain off again', async () => {
        render(<ReportView />)

        await userEvent.click(within(row('qa@example.test')).getByRole('button', { name: 'Add to safe list' }))
        await userEvent.click(within(row('qa@example.test')).getByRole('button', { name: 'Everyone at @example.test' }))

        expect(useKeepListStore.getState()).toMatchObject({ values: [], domains: ['example.test'] })
        expect(within(row('ops@example.test')).getByText('On your safe list')).toBeInTheDocument()

        await userEvent.click(
          within(row('ops@example.test')).getByRole('button', { name: 'Remove @example.test from safe list' }),
        )
        expect(useKeepListStore.getState().domains).toEqual([])
      })

      it.each([
        ['Cancel', async () => userEvent.click(within(row('qa@example.test')).getByRole('button', { name: 'Cancel' }))],
        ['Escape', async () => userEvent.keyboard('{Escape}')],
      ])('closes the choice on %s, back on the button, with nothing saved', async (_, close) => {
        render(<ReportView />)
        const add = within(row('qa@example.test')).getByRole('button', { name: 'Add to safe list' })
        await userEvent.click(add)

        await close()

        expect(add).toHaveAttribute('aria-expanded', 'false')
        expect(add).toHaveFocus()
        expect(within(row('qa@example.test')).queryByRole('button', { name: 'This address' })).not.toBeInTheDocument()
        expect(useKeepListStore.getState()).toMatchObject({ values: [], domains: [] })
      })
    })

    // A button that leaves the row when it's pressed takes the keyboard's place with it: focus
    // fell to the page, and the next Tab started from the top (found by an audit of #40).
    describe('keeps the keyboard’s place in the row', () => {
      const button = (text: string, name: string) => within(row(text)).getByRole('button', { name })

      it('on Redact once a value is kept, and on Keep once it’s redacted again', async () => {
        render(<ReportView />)

        await userEvent.click(button('qa@example.test', 'Keep'))
        expect(button('qa@example.test', 'Redact')).toHaveFocus()

        await userEvent.click(button('qa@example.test', 'Redact'))
        expect(button('qa@example.test', 'Keep')).toHaveFocus()
      })

      it('on Remove from safe list once a value is listed, and on Keep once it’s taken off', async () => {
        render(<ReportView />)

        await userEvent.click(button('10.0.0.12', 'Add to safe list'))
        expect(button('10.0.0.12', 'Remove from safe list')).toHaveFocus()

        await userEvent.click(button('10.0.0.12', 'Remove from safe list'))
        expect(button('10.0.0.12', 'Keep')).toHaveFocus()
      })

      it('on Redact when a value kept for this report comes off the safe list', async () => {
        useReportStore.setState({ kept: ['10.0.0.12'] })
        useKeepListStore.setState({ values: ['10.0.0.12'] })
        render(<ReportView />)

        await userEvent.click(button('10.0.0.12', 'Remove from safe list'))

        expect(button('10.0.0.12', 'Redact')).toHaveFocus()
      })

      it.each([
        ['This address', 'Remove from safe list'],
        ['Everyone at @example.test', 'Remove @example.test from safe list'],
      ])('on the row’s Remove once an email is listed by "%s"', async (choice, remove) => {
        render(<ReportView />)

        await userEvent.click(button('qa@example.test', 'Add to safe list'))
        await userEvent.click(button('qa@example.test', choice))

        expect(button('qa@example.test', remove)).toHaveFocus()
      })

      it('leaves focus where the person has moved it by the time the row changes', async () => {
        // A press that changes nothing yet, as when the review is still a key press behind.
        const { removeValue } = useKeepListStore.getState()
        useKeepListStore.setState({ values: ['10.0.0.12'], removeValue: () => {} })
        try {
          render(<ReportView />)
          const title = screen.getByRole('textbox', { name: 'Title' })
          await userEvent.click(button('10.0.0.12', 'Remove from safe list'))

          title.focus()
          act(() => useKeepListStore.setState({ values: [] }))

          expect(button('10.0.0.12', 'Keep')).toBeInTheDocument()
          expect(title).toHaveFocus()
        } finally {
          useKeepListStore.setState({ removeValue })
        }
      })

      it('stays in the row that was pressed, not one whose earlier press changed nothing', async () => {
        // qa@ is listed twice over, so taking its own entry off leaves it listed by the domain.
        startWith({ title: 'Save fails for qa@example.test', actual: 'Mail ops@example.test' })
        useKeepListStore.setState({ values: ['qa@example.test'], domains: ['example.test'] })
        render(<ReportView />)
        await userEvent.click(button('qa@example.test', 'Remove from safe list'))
        expect(button('qa@example.test', 'Remove @example.test from safe list')).toHaveFocus()

        await userEvent.click(button('ops@example.test', 'Remove @example.test from safe list'))

        expect(button('ops@example.test', 'Keep')).toHaveFocus()
      })

      it('on the next entry of the safe list once one is removed from it, or the one before the last', async () => {
        useKeepListStore.setState({ values: ['192.0.2.1', '192.0.2.2', '192.0.2.3'], domains: [] })
        render(<ReportView />)
        await userEvent.click(screen.getByText('Safe list (3)'))
        const remove = (entry: string) => screen.getByRole('button', { name: `Remove ${entry} from safe list` })

        await userEvent.click(remove('192.0.2.2'))
        expect(remove('192.0.2.3')).toHaveFocus()

        await userEvent.click(remove('192.0.2.3'))
        expect(remove('192.0.2.1')).toHaveFocus()
      })

      it('on the safe list’s heading once its last entry is removed', async () => {
        useKeepListStore.setState({ values: ['192.0.2.1'], domains: [] })
        render(<ReportView />)
        await userEvent.click(screen.getByText('Safe list (1)'))

        await userEvent.click(screen.getByRole('button', { name: 'Remove 192.0.2.1 from safe list' }))

        expect(screen.getByText('Safe list (0)')).toHaveFocus()
      })
    })

    it('shows a credential shortened until asked, and offers no safe list for it', async () => {
      render(<ReportView />)
      const token = row('eyJhbG…bHVl')

      expect(token).not.toHaveTextContent(TOKEN)
      expect(within(token).queryByRole('button', { name: /safe list/ })).not.toBeInTheDocument()

      await userEvent.click(within(token).getByRole('button', { name: 'Show the whole value' }))
      expect(token).toHaveTextContent(TOKEN)
      expect(within(token).getByRole('button', { name: 'Hide the value' })).toHaveAttribute('aria-pressed', 'true')
    })

    it('says text in screenshots isn’t redacted', () => {
      render(<ReportView />)
      expect(screen.getByText(/Text in screenshots isn’t/)).toBeInTheDocument()
    })

    it('shows the whole saved list, with entries this report doesn’t hold, and removes one', async () => {
      useKeepListStore.setState({ values: ['192.0.2.1'], domains: ['example.test'] })
      render(<ReportView />)

      await userEvent.click(screen.getByText('Safe list (2)'))
      const list = screen.getByRole('list', { name: 'Safe list' })
      expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['192.0.2.1', '@example.test'])

      await userEvent.click(within(list).getByRole('button', { name: 'Remove 192.0.2.1 from safe list' }))
      expect(useKeepListStore.getState().values).toEqual([])
    })

    it('says when nothing was found', () => {
      startWith({ title: 'Save button moves' })
      render(<ReportView />)
      expect(screen.queryByRole('list', { name: 'Found in the report' })).not.toBeInTheDocument()
      expect(screen.getByText('Nothing found')).toBeInTheDocument()
      expect(screen.getByTestId('redaction-count')).toHaveTextContent('Nothing to redact')
    })
  })

  describe('adding logs and HARs', () => {
    beforeEach(() => startWith())

    it('adds pasted text as a log, and closes the box once it’s added', async () => {
      render(<ReportView />)

      await userEvent.click(screen.getByRole('button', { name: 'Add log' }))
      const box = screen.getByRole('textbox', { name: 'Log text' })
      expect(box).toHaveFocus()
      expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled()
      await userEvent.type(box, 'Uncaught TypeError')
      await userEvent.click(screen.getByRole('button', { name: 'Add' }))

      expect(actions.addPastedLog).toHaveBeenCalledWith('Uncaught TypeError')
      expect(screen.queryByRole('textbox', { name: 'Log text' })).not.toBeInTheDocument()
    })

    it('keeps the box open when the log can’t be added', async () => {
      actions.addPastedLog.mockReturnValueOnce(false)
      render(<ReportView />)

      await userEvent.click(screen.getByRole('button', { name: 'Add log' }))
      await userEvent.type(screen.getByRole('textbox', { name: 'Log text' }), 'x')
      await userEvent.click(screen.getByRole('button', { name: 'Add' }))

      expect(screen.getByRole('textbox', { name: 'Log text' })).toHaveValue('x')
    })

    it('adds a chosen log file or HAR', async () => {
      render(<ReportView />)
      const har = new File(['{}'], 'network.har')
      const log = new File(['boom'], 'console.log')

      await userEvent.upload(screen.getByLabelText('Choose a HAR file'), har)
      await userEvent.click(screen.getByRole('button', { name: 'Add log' }))
      await userEvent.upload(screen.getByLabelText('Choose a log file'), log)

      expect(actions.addReportFiles.mock.calls).toEqual([[[har]], [[log]]])
      expect(screen.queryByRole('textbox', { name: 'Log text' })).not.toBeInTheDocument()
    })

    it('adds a log or HAR dropped on the report, and with it says why anything else wasn’t', () => {
      render(<ReportView />)
      const log = new File(['boom'], 'console.log')
      const shot = new File(['x'], 'shot.png', { type: 'image/png' })

      fireEvent.drop(screen.getByRole('form', { name: 'Report' }), { dataTransfer: { files: [shot, log], types: ['Files'] } })

      expect(actions.addReportFiles).toHaveBeenCalledWith([shot, log])
    })

    it('says why a dropped file it doesn’t take isn’t added, rather than sending it to Compare', () => {
      render(<ReportView />)
      const json = new File(['{}'], 'network.json', { type: 'application/json' })

      fireEvent.drop(screen.getByRole('form', { name: 'Report' }), { dataTransfer: { files: [json], types: ['Files'] } })

      expect(actions.addReportFiles).toHaveBeenCalledWith([json])
    })

    it('leaves a dropped screenshot alone, for the page to say it goes in Compare', () => {
      render(<ReportView />)
      const shot = new File(['x'], 'shot.png', { type: 'image/png' })

      const handled = !fireEvent.drop(screen.getByRole('form', { name: 'Report' }), {
        dataTransfer: { files: [shot], types: ['Files'] },
      })

      expect(handled).toBe(false)
      expect(actions.addReportFiles).not.toHaveBeenCalled()
    })

    it('lists a log with its size', () => {
      startWith({ attachments: [{ kind: 'log', name: 'console.log', text: 'x'.repeat(2048) }] })
      render(<ReportView />)
      expect(screen.getByText('Log, 2 KB')).toBeInTheDocument()
    })
  })
})
