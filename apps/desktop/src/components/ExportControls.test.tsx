import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ExportControls } from './ExportControls'

describe('ExportControls', () => {
  afterEach(cleanup)

  it('offers export and copy as a named group of buttons', async () => {
    const onExport = vi.fn()
    const onCopy = vi.fn()
    render(<ExportControls onExport={onExport} onCopy={onCopy} />)
    const group = screen.getByRole('group', { name: 'Export' })

    await userEvent.click(screen.getByRole('button', { name: 'Export PNG' }))
    await userEvent.click(screen.getByRole('button', { name: 'Copy image' }))

    expect(group).toContainElement(screen.getByRole('button', { name: 'Export PNG' }))
    expect(group).toContainElement(screen.getByRole('button', { name: 'Copy image' }))
    expect(onExport).toHaveBeenCalledTimes(1)
    expect(onCopy).toHaveBeenCalledTimes(1)
  })
})
