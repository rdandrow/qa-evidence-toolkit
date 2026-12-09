import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ExportControls } from './ExportControls'

describe('ExportControls', () => {
  afterEach(cleanup)

  it('offers export and copy as a named group of buttons', async () => {
    const onExport = vi.fn()
    const onCopy = vi.fn()
    render(<ExportControls onExport={onExport} onCopy={onCopy} status="" />)
    const group = screen.getByRole('group', { name: 'Export' })

    await userEvent.click(screen.getByRole('button', { name: 'Export PNG' }))
    await userEvent.click(screen.getByRole('button', { name: 'Copy image' }))

    expect(group).toContainElement(screen.getByRole('button', { name: 'Export PNG' }))
    expect(group).toContainElement(screen.getByRole('button', { name: 'Copy image' }))
    expect(onExport).toHaveBeenCalledTimes(1)
    expect(onCopy).toHaveBeenCalledTimes(1)
  })

  it('announces the outcome in a status region', () => {
    const { rerender } = render(<ExportControls onExport={vi.fn()} onCopy={vi.fn()} status="" />)
    expect(screen.getByRole('status')).toHaveTextContent('')

    rerender(<ExportControls onExport={vi.fn()} onCopy={vi.fn()} status="Copied the image" />)

    expect(screen.getByRole('status')).toHaveTextContent('Copied the image')
  })
})
