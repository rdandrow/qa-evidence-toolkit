import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { useAppViewStore } from '../store/appView'
import { AppTabs } from './AppTabs'

const tab = (name: string) => screen.getByRole('tab', { name })

describe('AppTabs', () => {
  beforeEach(() => {
    useAppViewStore.setState({ view: 'compare' })
  })

  it('shows Compare and Report, with Compare selected and the only tab stop', () => {
    render(<AppTabs />)

    expect(screen.getByRole('tablist', { name: 'Module' })).toBeInTheDocument()
    expect(tab('Compare')).toHaveAttribute('aria-selected', 'true')
    expect(tab('Compare')).toHaveAttribute('tabindex', '0')
    expect(tab('Report')).toHaveAttribute('aria-selected', 'false')
    expect(tab('Report')).toHaveAttribute('tabindex', '-1')
  })

  it('shows a module when its tab is clicked', async () => {
    render(<AppTabs />)

    await userEvent.click(tab('Report'))

    expect(useAppViewStore.getState().view).toBe('report')
    expect(tab('Report')).toHaveAttribute('aria-selected', 'true')
  })

  it('moves between the tabs with the arrow keys, Home and End, wrapping around', () => {
    render(<AppTabs />)

    fireEvent.keyDown(tab('Compare'), { key: 'ArrowRight' })
    expect(useAppViewStore.getState().view).toBe('report')
    expect(tab('Report')).toHaveFocus()

    fireEvent.keyDown(tab('Report'), { key: 'ArrowRight' })
    expect(useAppViewStore.getState().view).toBe('compare')

    fireEvent.keyDown(tab('Compare'), { key: 'ArrowLeft' })
    expect(useAppViewStore.getState().view).toBe('report')

    fireEvent.keyDown(tab('Report'), { key: 'Home' })
    expect(useAppViewStore.getState().view).toBe('compare')

    fireEvent.keyDown(tab('Compare'), { key: 'End' })
    expect(useAppViewStore.getState().view).toBe('report')
  })

  it('leaves other keys alone', () => {
    render(<AppTabs />)

    const event = fireEvent.keyDown(tab('Compare'), { key: 'ArrowDown' })

    expect(event).toBe(true)
    expect(useAppViewStore.getState().view).toBe('compare')
  })
})
