import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Attachment, Finding } from '@qa-evidence-toolkit/core'
import { blankReport, reportPreview } from '../lib/report'
import { ReportPreview } from './ReportPreview'

const now = new Date('2026-12-14T10:00:00Z')
const LOG: Attachment = {
  kind: 'log',
  name: 'pasted-log-1.txt',
  text: '10:42:05 connect ECONNREFUSED 10.0.0.12:5432\n10:42:08 Notified ops@example.test\n',
}
const HAR = JSON.stringify({ log: { version: '1.2', entries: [] } })

const preview = (report: Partial<Finding> = {}) => reportPreview({ ...blankReport('report-1', now), ...report })
const shown = () => screen.getByTestId('report-markdown')
const tab = (name: string) => screen.getByRole('tab', { name })

describe('ReportPreview', () => {
  it('shows report.md alone, with no file tabs, when nothing is written beside it', () => {
    render(<ReportPreview preview={preview({ title: 'Save fails' })} />)

    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(shown()).toHaveTextContent('# Save fails')
  })

  it('has a tab for each text file an export writes, report.md first and shown', () => {
    render(<ReportPreview preview={preview({ attachments: [LOG, { kind: 'har', name: 'network.har', text: HAR }] })} />)

    const tabs = within(screen.getByRole('tablist', { name: 'Files' })).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['report.md', 'pasted-log-1.txt', 'network.har'])
    expect(tab('report.md')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: 'report.md' })).toContainElement(shown())
  })

  it('shows a log as it is exported: redacted, its placeholders highlighted', async () => {
    render(<ReportPreview preview={preview({ attachments: [LOG] })} />)

    await userEvent.click(tab('pasted-log-1.txt'))

    expect(tab('pasted-log-1.txt')).toHaveAttribute('aria-selected', 'true')
    expect(shown()).toHaveTextContent('10:42:05 connect ECONNREFUSED [REDACTED:ipv4-1]:5432')
    expect(shown()).not.toHaveTextContent('ops@example.test')
    expect(within(shown()).getAllByText(/^\[REDACTED:/).map((mark) => mark.tagName)).toEqual(['MARK', 'MARK'])
  })

  it('counts what the shown file redacts, and names the file', async () => {
    render(<ReportPreview preview={preview({ attachments: [LOG] })} />)
    expect(screen.getByText('Nothing redacted in report.md')).toBeInTheDocument()

    await userEvent.click(tab('pasted-log-1.txt'))

    expect(screen.getByText('2 items redacted in pasted-log-1.txt')).toBeInTheDocument()
  })

  it('moves between files with the arrow keys, Home and End', async () => {
    render(<ReportPreview preview={preview({ attachments: [LOG, { kind: 'har', name: 'network.har', text: HAR }] })} />)
    await userEvent.click(tab('report.md'))

    await userEvent.keyboard('{ArrowRight}')
    expect(tab('pasted-log-1.txt')).toHaveFocus()
    expect(tab('pasted-log-1.txt')).toHaveAttribute('aria-selected', 'true')

    await userEvent.keyboard('{End}')
    expect(tab('network.har')).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{ArrowRight}')
    expect(tab('report.md')).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{ArrowLeft}')
    expect(tab('network.har')).toHaveFocus()
  })

  it('goes back to report.md when the shown file is removed', async () => {
    const { rerender } = render(<ReportPreview preview={preview({ attachments: [LOG] })} />)
    await userEvent.click(tab('pasted-log-1.txt'))

    rerender(<ReportPreview preview={preview({ title: 'Save fails' })} />)

    expect(shown()).toHaveTextContent('# Save fails')
  })
})
