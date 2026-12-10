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

  it('names the shortcuts in the tooltips', () => {
    render(<ExportControls onExport={vi.fn()} onCopy={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Export PNG' })).toHaveAttribute('title', 'Export as PNG (Ctrl+S)')
    expect(screen.getByRole('button', { name: 'Copy image' })).toHaveAttribute('title', 'Copy the image (Ctrl+Shift+C)')
  })
})
