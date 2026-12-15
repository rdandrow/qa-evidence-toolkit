import { describe, expect, it } from 'vitest'
import { FINDING_SCHEMA_VERSION, isRedactedFinding, redactFinding, validateFinding, type Finding } from '../index.ts'

const PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgo='

function finding(overrides: Partial<Finding> = {}): Finding {
  return {
    schemaVersion: FINDING_SCHEMA_VERSION,
    id: 'f-1',
    title: 'Login fails for alice@example.test',
    summary: 'Seen by alice@example.test and bob@example.test',
    createdAt: '2026-12-12T10:00:00.000Z',
    updatedAt: '2026-12-12T10:05:00.000Z',
    environment: { os: 'macOS 26', url: 'https://app.example.test/login?token=abc123def456' },
    steps: ['Sign in as bob@example.test', 'Open 203.0.113.7'],
    expected: 'Dashboard',
    actual: 'Error for alice@example.test',
    severity: 'major',
    notes: 'none',
    attachments: [
      { kind: 'screenshot', name: 'alice@example.test screenshot.png', dataUrl: PNG_DATA_URL, width: 10, height: 20 },
      { kind: 'log', name: 'console.log', text: 'GET /api from 203.0.113.7' },
      { kind: 'trace-link', name: 'trace', url: 'https://ci.example.test/trace?token=abc123def456' },
    ],
    redactions: [],
    ...overrides,
  }
}

describe('redactFinding', () => {
  it('redacts every field a person or a file can put text in, numbering across all of them', () => {
    const { finding: out } = redactFinding(finding())

    expect(out).toEqual({
      ...finding(),
      title: 'Login fails for [REDACTED:email-1]',
      summary: 'Seen by [REDACTED:email-1] and [REDACTED:email-2]',
      environment: { os: 'macOS 26', url: 'https://app.example.test/login?token=[REDACTED:url-token-1]' },
      steps: ['Sign in as [REDACTED:email-2]', 'Open [REDACTED:ipv4-1]'],
      actual: 'Error for [REDACTED:email-1]',
      attachments: [
        { kind: 'screenshot', name: '[REDACTED:email-1] screenshot.png', dataUrl: PNG_DATA_URL, width: 10, height: 20 },
        { kind: 'log', name: 'console.log', text: 'GET /api from [REDACTED:ipv4-1]' },
        { kind: 'trace-link', name: 'trace', url: 'https://ci.example.test/trace?token=[REDACTED:url-token-1]' },
      ],
      redactions: [
        { ruleId: 'email', count: 6 },
        { ruleId: 'url-token', count: 2 },
        { ruleId: 'ipv4', count: 2 },
      ],
    })
  })

  it('lists every match with the field it was in', () => {
    const { matches } = redactFinding(finding())

    expect(matches.map((m) => [m.field, m.value, m.placeholder])).toEqual([
      ['title', 'alice@example.test', '[REDACTED:email-1]'],
      ['summary', 'alice@example.test', '[REDACTED:email-1]'],
      ['summary', 'bob@example.test', '[REDACTED:email-2]'],
      ['environment.url', 'abc123def456', '[REDACTED:url-token-1]'],
      ['steps[0]', 'bob@example.test', '[REDACTED:email-2]'],
      ['steps[1]', '203.0.113.7', '[REDACTED:ipv4-1]'],
      ['actual', 'alice@example.test', '[REDACTED:email-1]'],
      ['attachments[0].name', 'alice@example.test', '[REDACTED:email-1]'],
      ['attachments[1].text', '203.0.113.7', '[REDACTED:ipv4-1]'],
      ['attachments[2].url', 'abc123def456', '[REDACTED:url-token-1]'],
    ])
    expect(matches[3]).toMatchObject({ start: 37, end: 49 })
  })

  it('redacts the id too, and leaves the timestamps, severity and image data alone', () => {
    const { finding: out } = redactFinding(finding({ id: 'alice@example.test' }))

    expect(out.id).toBe('[REDACTED:email-1]')
    expect(out.createdAt).toBe('2026-12-12T10:00:00.000Z')
    expect(out.severity).toBe('major')
    expect(out.attachments[0]).toMatchObject({ dataUrl: PNG_DATA_URL, width: 10, height: 20 })
  })

  it('passes allow and deny through to the engine', () => {
    const { finding: out } = redactFinding(finding({ notes: 'ticket SEC-1' }), {
      allow: ['bob@example.test'],
      deny: ['SEC-1'],
    })

    expect(out.summary).toBe('Seen by [REDACTED:email-1] and bob@example.test')
    expect(out.notes).toBe('ticket [REDACTED:custom-1]')
  })

  it('adds its counts to the redactions the finding already records', () => {
    const { finding: out } = redactFinding(
      finding({ redactions: [{ ruleId: 'bearer', count: 1 }, { ruleId: 'email', count: 2 }] }),
    )

    expect(out.redactions).toEqual([
      { ruleId: 'bearer', count: 1 },
      { ruleId: 'email', count: 8 },
      { ruleId: 'url-token', count: 2 },
      { ruleId: 'ipv4', count: 2 },
    ])
  })

  it('gives the same finding back, with no matches, when run on its own output', () => {
    const once = redactFinding(finding())
    const twice = redactFinding(once.finding)

    expect(twice.finding).toEqual(once.finding)
    expect(twice.matches).toEqual([])
  })

  it('keeps only the known fields, so text in an unknown key never reaches an export', () => {
    const input = { ...finding(), leak: 'alice@example.test' } as Finding

    expect(redactFinding(input).finding).not.toHaveProperty('leak')
  })

  it('reads a version 1 finding, as validateFinding does', () => {
    const { summary: _summary, ...rest } = finding()

    const { finding: out } = redactFinding({ ...rest, schemaVersion: 1 } as unknown as Finding)

    expect(out.schemaVersion).toBe(FINDING_SCHEMA_VERSION)
    expect(out.summary).toBe('')
  })

  it('refuses a finding that does not validate, naming the problems', () => {
    expect(() => redactFinding(finding({ title: '' }))).toThrow(/title: must be a non-empty string/)
  })

  it('leaves its input untouched', () => {
    const input = finding()

    redactFinding(input)

    expect(input).toEqual(finding())
  })

  it('returns a finding that cannot be changed afterwards, at any depth', () => {
    const { finding: out } = redactFinding(finding())
    const loose = out as unknown as {
      title: string
      steps: string[]
      environment: Record<string, string>
      attachments: { name: string }[]
    }

    expect(() => (loose.title = 'alice@example.test')).toThrow(TypeError)
    expect(() => loose.steps.push('alice@example.test')).toThrow(TypeError)
    expect(() => (loose.environment.os = 'alice@example.test')).toThrow(TypeError)
    expect(() => (loose.attachments[1].name = 'alice@example.test')).toThrow(TypeError)
  })
})

describe('redactFinding: links and image data', () => {
  it('redacts a trace link like any other text, and a redacted host still reads back', () => {
    const { finding: out, matches } = redactFinding(
      finding({ attachments: [{ kind: 'trace-link', name: 'trace', url: 'http://192.168.1.20:8080/trace' }] }),
    )

    expect(out.attachments[0]).toMatchObject({ url: 'http://[REDACTED:ipv4-2]:8080/trace' })
    expect(matches.find((m) => m.field === 'attachments[0].url')).toMatchObject({ start: 7, end: 19, value: '192.168.1.20' })
    expect(validateFinding(JSON.parse(JSON.stringify(out)))).toEqual({ ok: true, finding: out })
  })

  it.each([
    ['https://internal.example.test', 'https://internal.example.test/trace', '[REDACTED:custom-1]/trace'],
    ['8080', 'http://host.test:8080/trace', 'http://host.test:[REDACTED:custom-1]/trace'],
    ['https', 'https://ci.example.test/trace', '[REDACTED:custom-1]://ci.example.test/trace'],
    ['//ci.example.test', 'https://ci.example.test/trace', 'https:[REDACTED:custom-1]/trace'],
    ['ttp', 'https://ci.example.test/trace', 'h[REDACTED:custom-1]s://ci.example.test/trace'],
    [':', 'https://ci.example.test/trace', 'https[REDACTED:custom-1]//ci.example.test/trace'],
  ])('applies deny %j to a trace link as to any field, and the result reads back', (deny, url, redactedUrl) => {
    const { finding: out } = redactFinding(finding({ attachments: [{ kind: 'trace-link', name: 'trace', url }] }), {
      deny: [deny],
    })

    expect(out.attachments[0]).toMatchObject({ url: redactedUrl })
    expect(validateFinding(JSON.parse(JSON.stringify(out)))).toEqual({ ok: true, finding: out })
  })

  it('drops the parameters of an image data URL, which can carry text, and keeps the image', () => {
    const { finding: out } = redactFinding(
      finding({
        attachments: [
          { kind: 'screenshot', name: 'a.png', dataUrl: 'data:image/png;name=alice@example.test;base64,iVBORw0KGgo=', width: 1, height: 1 },
          { kind: 'screenshot', name: 'b.svg', dataUrl: 'data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E', width: 1, height: 1 },
        ],
      }),
    )

    expect(out.attachments.map((a) => (a.kind === 'screenshot' ? a.dataUrl : ''))).toEqual([
      'data:image/png;base64,iVBORw0KGgo=',
      'data:image/svg+xml,%3Csvg%2F%3E',
    ])
  })

  it('redacts a secret written as an image data URL\'s type, which is text a file can supply', () => {
    const image = (dataUrl: string) => ({ kind: 'screenshot' as const, name: 'a', dataUrl, width: 1, height: 1 })
    const { finding: out, matches } = redactFinding(
      finding({
        attachments: [
          image('data:image/AKIAIOSFODNN7EXAMPLE;name=x;base64,iVBORw0KGgo='),
          image('data:image/vnd.microsoft.icon;base64,AAAB'),
          image('data:image/svg+xml,%3Csvg%2F%3E'),
        ],
      }),
    )

    expect(out.attachments.map((a) => (a.kind === 'screenshot' ? a.dataUrl : ''))).toEqual([
      'data:image/x-redacted;base64,iVBORw0KGgo=',
      'data:image/vnd.microsoft.icon;base64,AAAB',
      'data:image/svg+xml,%3Csvg%2F%3E',
    ])
    // Positions are in the data URL, like any field's.
    expect(matches.filter((m) => m.field.startsWith('attachments'))).toEqual([
      { field: 'attachments[0].dataUrl', ruleId: 'aws-access-key', start: 11, end: 31, value: 'AKIAIOSFODNN7EXAMPLE', placeholder: '[REDACTED:aws-access-key-1]' },
    ])
    expect(out.redactions).toContainEqual({ ruleId: 'aws-access-key', count: 1 })
    expect(validateFinding(JSON.parse(JSON.stringify(out)))).toEqual({ ok: true, finding: out })
    expect(redactFinding(JSON.parse(JSON.stringify(out)) as Finding).matches).toEqual([])
  })
})

describe('redactFinding: a HAR is redacted string by string', () => {
  const har = (text: string, more: Partial<Finding> = {}) =>
    finding({ title: 't', summary: '', steps: [], actual: '', environment: {}, attachments: [{ kind: 'har', name: 'network.har', text }], ...more })
  const harText = (report: ReturnType<typeof redactFinding>) => {
    const [attachment] = report.finding.attachments
    return attachment.kind === 'har' ? attachment.text : ''
  }

  it('stays JSON when a secret ends at an escaped quote or backslash', () => {
    const urls = ['https://a.test/?token=abc"def', 'https://a.test/?password=x\\"y', 'https://a.test/?token=abc\\', 'https://u:pa"ss@a.test/']
    const text = JSON.stringify({ log: { entries: urls.map((url) => ({ request: { url } })) } }, null, 2)

    const out = harText(redactFinding(har(text)))

    const read = JSON.parse(out) as { log: { entries: { request: { url: string } }[] } }
    // As in plain text, a token ends before a quote. (The last one runs on through the address
    // the email rule finds, as it does in plain text too.)
    expect(read.log.entries.map((entry) => entry.request.url)).toEqual([
      'https://a.test/?token=[REDACTED:url-token-1]"def',
      'https://a.test/?password=[REDACTED:url-token-2]"y',
      'https://a.test/?token=[REDACTED:url-token-3]',
      'https://u:[REDACTED:url-password-1]/',
    ])
  })

  it('takes the whole of a \\u escape a match starts inside: it is a character of the value', () => {
    const text = '{"from":"\\u0041lice@example.test"}'
    expect(JSON.parse(text)).toEqual({ from: 'Alice@example.test' })

    const report = redactFinding(har(text))

    expect(harText(report)).toBe('{"from":"[REDACTED:email-1]"}')
    expect(report.matches.map((m) => m.value)).toEqual(['Alice@example.test'])
  })

  it('leaves out a short escape a match starts or ends inside: its letter is not the value’s', () => {
    // The rules read `\t` as a `t` before the address, and `\"` as a backslash ending the token.
    const text = '{"to":"to:\\talice@example.test","url":"?token=abc\\"def"}'
    expect(JSON.parse(text)).toEqual({ to: 'to:\talice@example.test', url: '?token=abc"def' })

    const report = redactFinding(har(text, { notes: 'alice@example.test used ?token=abc"def' }))

    expect(harText(report)).toBe('{"to":"to:\\t[REDACTED:email-1]","url":"?token=[REDACTED:url-token-1]\\"def"}')
    expect(report.finding.notes).toBe('[REDACTED:email-1] used ?token=[REDACTED:url-token-1]"def')
    expect(harText(redactFinding(har(text), { allow: ['alice@example.test'] }))).toContain('to:\\talice@example.test')
  })

  it('redacts a number a rule finds, whole, as a string: a placeholder is not a number', () => {
    const text = '{"authorization": 1234567890, "accountId":12345678,"n":[1,2.5e3,true,null]}'

    const report = redactFinding(har(text), { deny: ['34567'] })

    expect(harText(report)).toBe(
      '{"authorization": "[REDACTED:authorization-1]", "accountId":"[REDACTED:custom-1]","n":[1,2.5e3,true,null]}',
    )
    expect(report.matches.map((m) => [m.value, text.slice(m.start, m.end)])).toEqual([
      ['1234567890', '1234567890'],
      ['12345678', '12345678'],
    ])
    expect(harText(redactFinding({ ...report.finding, redactions: [] }, { deny: ['34567'] }))).toBe(harText(report))
  })

  it('keeps a HAR that starts with a byte-order mark as JSON too', () => {
    const text = '\uFEFF{"a":"?token=abc\\"def"}'

    expect(harText(redactFinding(har(text)))).toBe('\uFEFF{"a":"?token=[REDACTED:url-token-1]\\"def"}')
  })

  it('reads each string as it was before JSON escaped it, so a value is the same one everywhere in the report', () => {
    const text = JSON.stringify({ log: { entries: [{ request: { url: 'https://a.test/?token=abc\\def123' } }] } })

    const { finding: redacted, matches } = redactFinding(har(text, { notes: 'see ?token=abc\\def123' }))

    expect(matches.map((m) => [m.field, m.value, m.placeholder])).toEqual([
      ['notes', 'abc\\def123', '[REDACTED:url-token-1]'],
      ['attachments[0].text', 'abc\\def123', '[REDACTED:url-token-1]'],
    ])
    expect(redacted.notes).toBe('see ?token=[REDACTED:url-token-1]')
  })

  it('leaves everything else in the file exactly as it was written', () => {
    const text = '{"log":{ "creator":"caf\\u00e9 \\"tool\\"",\n\t"entries":[{"request":{"url":"https://a.test/?token=abc123def456","n":1.50}}]}}'

    expect(harText(redactFinding(har(text)))).toBe(
      '{"log":{ "creator":"caf\\u00e9 \\"tool\\"",\n\t"entries":[{"request":{"url":"https://a.test/?token=[REDACTED:url-token-1]","n":1.50}}]}}',
    )
  })

  it('says where each match was in the file as written', () => {
    const text = '{"a":"x\\"y alice@example.test","b":"bob@example.test"}'

    const { matches } = redactFinding(har(text))

    expect(matches.map((m) => [m.value, text.slice(m.start, m.end)])).toEqual([
      ['alice@example.test', 'alice@example.test'],
      ['bob@example.test', 'bob@example.test'],
    ])
  })

  it('takes the whole of a \\u escape that `deny` text starts inside', () => {
    const text = '{"a":"\\u0041lice was here"}'

    const report = redactFinding(har(text), { deny: ['041lice'] })

    expect(harText(report)).toBe('{"a":"[REDACTED:custom-1] was here"}')
    expect(report.matches.map((m) => m.value)).toEqual(['Alice'])
  })

  it('leaves an allowed value alone by what the string says, however JSON writes it', () => {
    const text = JSON.stringify({ url: 'https://a.test/?token=abc\\def123&code=xyz789abc' })

    const report = redactFinding(har(text), { allow: ['abc\\def123'] })

    expect(JSON.parse(harText(report))).toEqual({ url: 'https://a.test/?token=abc\\def123&code=[REDACTED:url-token-1]' })
  })

  it('redacts a secret used as a key, and never reads one string on into the next', () => {
    const text = JSON.stringify({ 'alice@example.test': 'Cookie: sid=abc12345', next: 'plain "quoted" text' })

    expect(JSON.parse(harText(redactFinding(har(text))))).toEqual({
      '[REDACTED:email-1]': 'Cookie: [REDACTED:cookie-1]',
      next: 'plain "quoted" text',
    })
  })

  it('gives the same file back when run on its own output', () => {
    const text = JSON.stringify({ log: { entries: [{ request: { url: 'https://a.test/?token=abc"def&e=alice@example.test' } }] } }, null, 2)
    const once = redactFinding(har(text))

    const twice = redactFinding({ ...once.finding, redactions: [] })

    expect(harText(twice)).toBe(harText(once))
    expect(twice.matches).toEqual([])
  })

  it('redacts a HAR that is not JSON as plain text, like a log', () => {
    const { finding: redacted, matches } = redactFinding(har('not json: alice@example.test "'))

    expect(harText({ finding: redacted, matches })).toBe('not json: [REDACTED:email-1] "')
    expect(matches[0]).toMatchObject({ field: 'attachments[0].text', start: 10, end: 28 })
  })

  it('stays fast on a HAR of many entries', () => {
    const entry = (i: number) => ({ startedDateTime: '2026-12-13T10:00:00.000Z', time: i, request: { method: 'GET', url: `https://shop.example.test/api/item/${i}?page=2&user=qa${i}@example.test`, httpVersion: 'HTTP/2', headers: [{ name: 'Content-Type', value: 'application/json' }], queryString: [], cookies: [], headersSize: -1, bodySize: 0 }, response: { status: 200, statusText: '', httpVersion: 'HTTP/2', headers: [], cookies: [], content: { size: 1, mimeType: 'application/json' }, redirectURL: '', headersSize: -1, bodySize: 1 }, cache: {}, timings: { send: 1, wait: 2, receive: 3 } })
    const text = JSON.stringify({ log: { version: '1.2', creator: { name: 'x', version: '' }, entries: Array.from({ length: 2500 }, (_, i) => entry(i)) } }, null, 2)
    expect(text.length).toBeGreaterThan(1.5 * 1024 * 1024)

    const started = Date.now()
    const { matches } = redactFinding(har(text))

    expect(matches).toHaveLength(2500)
    expect(Date.now() - started).toBeLessThan(1500)
  })
})

describe('isRedactedFinding', () => {
  it('is true only for a finding redactFinding returned', () => {
    const { finding: out } = redactFinding(finding())

    expect(isRedactedFinding(out)).toBe(true)
    expect(isRedactedFinding(finding())).toBe(false)
    expect(isRedactedFinding({ ...out })).toBe(false)
    expect(isRedactedFinding(JSON.parse(JSON.stringify(out)))).toBe(false)
    expect(isRedactedFinding(null)).toBe(false)
  })
})
