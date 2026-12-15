import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useReportStore } from '../store/report'
import { StartReportButton } from './StartReportButton'

const startReportFromComparison = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock('../store/reportActions', () => ({ startReportFromComparison }))

describe('StartReportButton', () => {
  beforeEach(() => {
    useReportStore.setState({ draft: null, sent: null, kept: [], sentKept: [] })
    startReportFromComparison.mockClear()
  })

  it('starts a report from the comparison', async () => {
    render(<StartReportButton />)

    await userEvent.click(screen.getByRole('button', { name: 'Start report' }))

    expect(startReportFromComparison).toHaveBeenCalledOnce()
  })

  it('updates the report once one is started', () => {
    render(<StartReportButton />)

    act(() => useReportStore.getState().startBlank('report-1', new Date()))

    expect(screen.getByRole('button', { name: 'Update report' })).toHaveAttribute(
      'title',
      'Put this comparison in the report, in place of its screenshots',
    )
  })
})
