import type { Finding } from '@qa-evidence-toolkit/core'
import { describe, expect, it } from 'vitest'
import {
  EMPTY_KEEP_LIST,
  canSave,
  emailDomain,
  redactReport,
  ruleName,
  shortened,
  type KeepList,
  type ReportChoices,
} from './redactionReview'
import { blankReport } from './report'

const now = new Date('2026-12-13T10:42:00.000Z')

function report(overrides: Partial<Finding> = {}): Finding {
  return { ...blankReport('report-1', now), title: 'Save fails', ...overrides }
}

const choices = (kept: string[] = [], list: Partial<KeepList> = {}): ReportChoices => ({
  kept,
  list: { ...EMPTY_KEEP_LIST, ...list },
})

const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJlLXZhbHVl'

/** Everything a report can hold text in, as the review is shown it. */
const busy = () =>
  report({
    title: 'Save fails for qa@example.test',
    steps: ['Sign in as qa@example.test', 'Open http://10.0.0.12/settings'],
    actual: `Request carries Authorization: Bearer ${TOKEN}`,
    notes: 'Call +1 555-010-0199 about it, or dev@staging.example.test',
  })

describe('redactReport', () => {
  it('lists each value found once, in the order the report shows them, with how often it appears', () => {
    const { items } = redactReport(busy(), choices())

    expect(items.map(({ value, ruleId, count }) => ({ value, ruleId, count }))).toEqual([
      { value: 'qa@example.test', ruleId: 'email', count: 2 },
      { value: '10.0.0.12', ruleId: 'ipv4', count: 1 },
      { value: TOKEN, ruleId: 'jwt', count: 1 },
      { value: '+1 555-010-0199', ruleId: 'phone', count: 1 },
      { value: 'dev@staging.example.test', ruleId: 'email', count: 1 },
    ])
  })

  it('redacts everything it finds by default, and names each value’s placeholder', () => {
    const { finding, items } = redactReport(busy(), choices())

    expect(items.every((item) => item.state === 'redacted')).toBe(true)
    expect(items[0].placeholder).toBe('[REDACTED:email-1]')
    expect(finding.title).toBe('Save fails for [REDACTED:email-1]')
  })

  it('keeps a value kept for this report everywhere in it, and numbers the rest again', () => {
    const { finding, items, matches } = redactReport(busy(), choices(['qa@example.test']))

    expect(finding.title).toBe('Save fails for qa@example.test')
    expect(finding.steps[0]).toBe('Sign in as qa@example.test')
    expect(finding.notes).toContain('[REDACTED:email-1]')
    expect(items[0]).toMatchObject({ value: 'qa@example.test', state: 'kept', placeholder: undefined })
    expect(matches.map((m) => m.value)).not.toContain('qa@example.test')
  })

  it('keeps a credential for this report when asked', () => {
    const { finding, items } = redactReport(busy(), choices([TOKEN]))

    expect(finding.actual).toContain(TOKEN)
    expect(items.find((item) => item.ruleId === 'jwt')?.state).toBe('kept')
  })

  it('keeps values on the saved list, as kept by the list', () => {
    const { finding, items } = redactReport(busy(), choices([], { values: ['10.0.0.12', '+1 555-010-0199'] }))

    expect(finding.steps[1]).toBe('Open http://10.0.0.12/settings')
    expect(finding.notes).toContain('+1 555-010-0199')
    expect(items.filter((item) => item.state === 'listed').map((item) => item.value)).toEqual([
      '10.0.0.12',
      '+1 555-010-0199',
    ])
  })

  it('keeps every address at a saved email domain, ignoring case', () => {
    const { finding, items } = redactReport(busy(), choices([], { domains: ['Example.TEST'] }))

    expect(finding.title).toBe('Save fails for qa@example.test')
    // A subdomain is another domain.
    expect(finding.notes).toContain('[REDACTED:email-1]')
    expect(items.find((item) => item.value === 'qa@example.test')?.state).toBe('listed')
  })

  it('keeps an address percent-encoded in a URL by its saved domain too', () => {
    const draft = report({ notes: 'GET /api/user?email=qa%40example.test' })
    const { finding, items } = redactReport(draft, choices([], { domains: ['example.test'] }))

    expect(finding.notes).toBe('GET /api/user?email=qa%40example.test')
    expect(items[0]).toMatchObject({ value: 'qa%40example.test', state: 'listed', listedBy: { domain: 'example.test' } })
  })

  it('shows as kept only what the report was last redacted with, when it stops reading', () => {
    const draft = report({ notes: 'Cookie: session=qa@example.test' })
    const outer = redactReport(draft, choices()).items[0].value

    // Two readings: the second finds the email inside the kept cookie, and there's no third to keep it in.
    const { finding, items } = redactReport(draft, choices([outer, 'qa@example.test']), 2)

    expect(finding.notes).toContain('[REDACTED:email-1]')
    expect(items.find((item) => item.value === 'qa@example.test')?.state).toBe('redacted')
  })

  it('never lets the saved list keep a credential, even one that equals a saved value', () => {
    const draft = report({ actual: `Authorization: Bearer ${TOKEN}` })
    const { finding, items } = redactReport(draft, choices([], { values: [TOKEN, `Bearer ${TOKEN}`, `Authorization: Bearer ${TOKEN}`] }))

    expect(finding.actual).not.toContain(TOKEN)
    expect(items.every((item) => item.state === 'redacted')).toBe(true)
  })

  it('says which entry on the list keeps a value: the value itself, or its domain', () => {
    const { items } = redactReport(busy(), choices([], { values: ['10.0.0.12', 'qa@example.test'], domains: ['example.test'] }))
    expect(items.find((item) => item.value === '10.0.0.12')).toMatchObject({ listedBy: { value: '10.0.0.12' } })
    expect(items.find((item) => item.value === 'qa@example.test')).toMatchObject({ listedBy: { value: 'qa@example.test' } })

    const byDomain = redactReport(busy(), choices([], { domains: ['Example.TEST'] })).items[0]
    expect(byDomain).toMatchObject({ value: 'qa@example.test', listedBy: { domain: 'Example.TEST' } })
    expect(redactReport(busy(), choices()).items[0].listedBy).toBeUndefined()
  })

  it('says a value is kept by the list before saying it’s kept for this report', () => {
    const { items } = redactReport(busy(), choices(['10.0.0.12'], { values: ['10.0.0.12'] }))
    expect(items.find((item) => item.value === '10.0.0.12')?.state).toBe('listed')
  })

  it('lets a value a kept one was hiding be kept too, or saved to the list', () => {
    const draft = report({ notes: 'Cookie: session=qa@example.test' })
    const outer = redactReport(draft, choices()).items[0].value

    const opened = redactReport(draft, choices([outer]))
    expect(opened.items.map((item) => [item.value, item.state])).toEqual([
      [outer, 'kept'],
      ['session=', 'redacted'],
      ['qa@example.test', 'redacted'],
    ])

    const kept = redactReport(draft, choices([outer, 'qa@example.test']))
    expect(kept.items.find((item) => item.value === 'qa@example.test')?.state).toBe('kept')
    expect(kept.finding.notes).toContain('qa@example.test')

    const listed = redactReport(draft, choices([outer], { values: ['qa@example.test'] }))
    expect(listed.items.find((item) => item.value === 'qa@example.test')?.state).toBe('listed')
    expect(listed.finding.notes).toContain('qa@example.test')
  })

  it('ignores a kept value the report doesn’t hold', () => {
    const { items, finding } = redactReport(busy(), choices(['gone@example.test']))
    expect(items.map((item) => item.value)).not.toContain('gone@example.test')
    expect(finding.title).toBe('Save fails for [REDACTED:email-1]')
  })

  it('reads the attachments too', () => {
    const draft = report({ attachments: [{ kind: 'log', name: 'console.log', text: 'user=ops@example.test' }] })
    expect(redactReport(draft, choices()).items.map((item) => item.value)).toEqual(['ops@example.test'])
  })

  it('finds nothing to review in a report with nothing secret', () => {
    expect(redactReport(report(), choices()).items).toEqual([])
  })

  it('tells whether each value may be saved to the list', () => {
    const { items } = redactReport(busy(), choices())
    expect(Object.fromEntries(items.map((item) => [item.ruleId, item.saveable]))).toEqual({
      email: true,
      ipv4: true,
      jwt: false,
      phone: true,
    })
  })
})

describe('canSave', () => {
  it('allows emails, IP addresses and phone numbers, and nothing that’s a credential', () => {
    expect(['email', 'ipv4', 'ipv6', 'phone'].every(canSave)).toBe(true)
    const credentials = ['anthropic-key', 'openai-key', 'aws-access-key', 'github-token', 'stripe-key', 'slack-token',
      'slack-webhook', 'google-api-key', 'jwt', 'bearer-token', 'authorization', 'cookie', 'url-token', 'url-password', 'custom']
    expect(credentials.some(canSave)).toBe(false)
  })
})

describe('emailDomain', () => {
  it('is the part after the last @, in lower case', () => {
    expect(emailDomain('QA.Tester@Example.TEST')).toBe('example.test')
    expect(emailDomain('not an address')).toBeNull()
    expect(emailDomain('qa%40Example.TEST')).toBe('example.test')
  })
})

describe('shortened', () => {
  it('shows the start and end of a long value, so it can be recognized but not read off the screen', () => {
    expect(shortened('abcdefghijklmnopqrstuvwxyz')).toBe('abcdef…wxyz')
  })

  it('shows only the start of a short one', () => {
    expect(shortened('hunter2')).toBe('hu…')
    expect(shortened('abcdefghijklmnopqrstuvw')).toBe('ab…')
  })
})

describe('ruleName', () => {
  it('names what each rule finds, in words', () => {
    expect(ruleName('email')).toBe('Email')
    expect(ruleName('ipv4')).toBe('IP address')
    expect(ruleName('ipv6')).toBe('IP address')
    expect(ruleName('phone')).toBe('Phone')
    expect(ruleName('jwt')).toBe('JWT')
    expect(ruleName('bearer-token')).toBe('Bearer token')
    expect(ruleName('authorization')).toBe('Authorization')
    expect(ruleName('cookie')).toBe('Cookie')
    expect(ruleName('url-token')).toBe('Token in a URL')
    expect(ruleName('url-password')).toBe('Password in a URL')
    expect(ruleName('slack-webhook')).toBe('Webhook')
    expect(ruleName('aws-access-key')).toBe('Key')
    expect(ruleName('github-token')).toBe('Token')
    expect(ruleName('custom')).toBe('Custom')
  })
})
