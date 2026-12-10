import { describe, expect, it, afterEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from './App'
import { useImageSlotsStore } from './store/imageSlots'

vi.mock('./components/ComparisonCanvas', () => ({
  ComparisonCanvas: () => <div data-testid="canvas-stub" />,
}))

const sampleImage = { name: 'shot.png', dataUrl: 'data:image/png;base64,abc', width: 100, height: 50 }

describe('App', () => {
  afterEach(() => {
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
  })

  it('renders an Expected and an Actual image slot', () => {
    render(<App />)

    expect(screen.getByRole('group', { name: 'Expected' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Actual' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ Add image' })).toBeInTheDocument()
  })

  it('shows the comparison once a slot holds an image', () => {
    useImageSlotsStore.setState({ slots: { A: null, B: sampleImage } })

    render(<App />)

    expect(screen.getByTestId('canvas-stub')).toBeInTheDocument()
  })
})
