import { describe, expect, it, afterEach, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import App from './App'
import { NO_SLOT_FOR_DROP } from './lib/useStrayIntake'
import { useNoticeStore } from './store/notice'
import { useImageSlotsStore } from './store/imageSlots'
import { useAppViewStore } from './store/appView'
import userEvent from '@testing-library/user-event'

vi.mock('./components/ComparisonCanvas', () => ({
  ComparisonCanvas: () => <div data-testid="canvas-stub" />,
}))

const sampleImage = { name: 'shot.png', dataUrl: 'data:image/png;base64,abc', width: 100, height: 50 }

describe('App', () => {
  afterEach(() => {
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
    useNoticeStore.setState({ notice: null })
    useAppViewStore.setState({ view: 'compare' })
  })

  it('shows Report in place of Compare when its tab is chosen, and Compare again after', async () => {
    render(<App />)

    await userEvent.click(screen.getByRole('tab', { name: 'Report' }))

    expect(screen.getByRole('tabpanel', { name: 'Report' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Write up what you found' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Expected' })).not.toBeInTheDocument()
    expect(document.title).toBe('Report - QA Evidence Toolkit')

    await userEvent.click(screen.getByRole('tab', { name: 'Compare' }))

    expect(screen.getByRole('tabpanel', { name: 'Compare' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Expected' })).toBeInTheDocument()
  })

  it('renders an Expected and an Actual image slot', () => {
    render(<App />)

    expect(screen.getByRole('group', { name: 'Expected' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Actual' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ Add image' })).toBeInTheDocument()
  })

  it('names the suite and the module, and offers the shortcuts before any image is in', () => {
    render(<App />)

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('QA Evidence Toolkit')
    expect(screen.getByRole('tab', { name: 'Compare', selected: true })).toBeInTheDocument()
    expect(document.title).toBe('Compare - QA Evidence Toolkit')
    expect(screen.getByRole('button', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
  })

  it('says how to start until the first image is in', () => {
    const { rerender } = render(<App />)
    const start = () => screen.queryByRole('heading', { name: 'Compare screenshots side by side' })
    expect(start()).toBeInTheDocument()

    act(() => useImageSlotsStore.setState({ slots: { A: sampleImage, B: null } }))
    rerender(<App />)

    expect(start()).not.toBeInTheDocument()
  })

  it('catches a file dropped outside the slots', () => {
    render(<App />)

    const dropped = fireEvent.drop(screen.getByRole('main'), { dataTransfer: { types: ['Files'], files: [] } })

    expect(dropped).toBe(false)
    expect(screen.getByRole('status')).toHaveTextContent(NO_SLOT_FOR_DROP)
  })

  it('shows the comparison once a slot holds an image', () => {
    useImageSlotsStore.setState({ slots: { A: null, B: sampleImage } })

    render(<App />)

    expect(screen.getByTestId('canvas-stub')).toBeInTheDocument()
  })
})
