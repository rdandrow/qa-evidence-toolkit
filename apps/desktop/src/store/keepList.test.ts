import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KEEP_LIST_KEY, readSavedList, useKeepListStore } from './keepList'

const list = () => {
  const { values, domains } = useKeepListStore.getState()
  return { values, domains }
}

const notifies = (act: () => void) => {
  const listener = vi.fn()
  const stop = useKeepListStore.subscribe(listener)
  act()
  stop()
  return listener.mock.calls.length > 0
}

describe('the Always keep list', () => {
  beforeEach(() => {
    localStorage.clear()
    useKeepListStore.setState({ values: [], domains: [] })
  })
  afterEach(() => localStorage.clear())

  it('keeps an email address, an IP address or a phone number', () => {
    const { keepValue } = useKeepListStore.getState()
    keepValue('qa@example.test', 'email')
    keepValue('10.0.0.12', 'ipv4')
    keepValue('+1 555-010-0199', 'phone')

    expect(list()).toEqual({ values: ['qa@example.test', '10.0.0.12', '+1 555-010-0199'], domains: [] })
  })

  it('never saves a credential', () => {
    const { keepValue } = useKeepListStore.getState()
    for (const rule of ['jwt', 'bearer-token', 'authorization', 'cookie', 'url-token', 'url-password', 'aws-access-key', 'custom']) {
      expect(notifies(() => keepValue('secret-value', rule))).toBe(false)
    }
    expect(list().values).toEqual([])
  })

  it('keeps an email domain, in lower case, and only once', () => {
    const { keepDomain } = useKeepListStore.getState()
    keepDomain('Example.TEST')
    expect(notifies(() => keepDomain('example.test'))).toBe(false)

    expect(list().domains).toEqual(['example.test'])
  })

  it('refuses a blank value or domain', () => {
    const { keepValue, keepDomain } = useKeepListStore.getState()
    expect(notifies(() => keepValue('  ', 'email'))).toBe(false)
    expect(notifies(() => keepDomain(''))).toBe(false)
  })

  it('adds a value only once', () => {
    const { keepValue } = useKeepListStore.getState()
    keepValue('10.0.0.12', 'ipv4')
    expect(notifies(() => keepValue('10.0.0.12', 'ipv4'))).toBe(false)
  })

  it('takes a value or a domain off again, and changes nothing for one it doesn’t have', () => {
    const { keepValue, keepDomain, removeValue, removeDomain } = useKeepListStore.getState()
    keepValue('10.0.0.12', 'ipv4')
    keepDomain('example.test')

    removeValue('10.0.0.12')
    removeDomain('example.test')

    expect(list()).toEqual({ values: [], domains: [] })
    expect(notifies(() => removeValue('10.0.0.12'))).toBe(false)
    expect(notifies(() => removeDomain('example.test'))).toBe(false)
  })

  it('is saved in the app, so it outlives the report and the page', () => {
    const { keepValue, keepDomain } = useKeepListStore.getState()
    keepValue('10.0.0.12', 'ipv4')
    keepDomain('example.test')

    expect(JSON.parse(localStorage.getItem(KEEP_LIST_KEY) ?? 'null')).toEqual({
      state: { values: ['10.0.0.12'], domains: ['example.test'] },
      version: 1,
    })
  })
})

describe('the Always keep list, when the app starts again', () => {
  afterEach(() => localStorage.clear())

  it('reads back what was saved, leaving out anything that isn’t a value or domain', async () => {
    useKeepListStore.setState({ values: [], domains: [] })
    localStorage.setItem(KEEP_LIST_KEY, JSON.stringify({ state: { values: ['10.0.0.12', 5], domains: ['example.test'] }, version: 1 }))

    await useKeepListStore.persist.rehydrate()

    expect(list()).toEqual({ values: ['10.0.0.12'], domains: ['example.test'] })
  })
})

describe('readSavedList', () => {
  it('takes the strings of a saved list, and nothing else', () => {
    expect(readSavedList({ values: ['10.0.0.12', 7, null, ''], domains: ['example.test', {}], extra: 'x' })).toEqual({
      values: ['10.0.0.12'],
      domains: ['example.test'],
    })
  })

  it('is empty for anything that isn’t a saved list', () => {
    for (const saved of [null, 'text', [], { values: 'x', domains: 3 }]) {
      expect(readSavedList(saved)).toEqual({ values: [], domains: [] })
    }
  })
})
