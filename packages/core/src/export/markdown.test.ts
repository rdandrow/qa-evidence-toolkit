import { describe, expect, it } from 'vitest'
import { FINDING_SCHEMA_VERSION, exportJson, exportMarkdown, redactFinding, validateFinding, type Finding } from '../index.ts'
import { SECRET_SAMPLES, fill } from '../redaction/samples.ts'

const PNG = 'data:image/png;base64,iVBORw0KGgo='
const JPEG = 'data:image/jpeg;base64,/9j/4AAQ'

function finding(overrides: Partial<Finding> = {}): Finding {
  return {
    schemaVersion: FINDING_SCHEMA_VERSION,
    id: 'f-1',
    title: 'Checkout button is misaligned',
    summary: 'The button sits below the total.',
    createdAt: '2026-12-12T10:00:00.000Z',
    updatedAt: '2026-12-12T10:05:00.000Z',
    environment: { os: 'macOS 26', browser: 'Chrome 140', url: 'https://shop.example.test/cart' },
    steps: ['Open the cart', 'Click Checkout\nwith the keyboard'],
    expected: 'Button aligned with the total',
    actual: 'Button is 12px lower',
    severity: 'major',
    notes: 'Only on narrow windows.',
    attachments: [
      { kind: 'screenshot', name: 'expected.png', dataUrl: PNG, width: 900, height: 560 },
      { kind: 'screenshot', name: 'Build 1.3', dataUrl: JPEG, width: 900, height: 560 },
      { kind: 'annotated-image', name: 'comparison-2026-12-12-1000.png', dataUrl: PNG, width: 1820, height: 600 },
      { kind: 'log', name: 'console', text: 'TypeError: x is undefined' },
      { kind: 'har', name: 'network.har', text: '{"log":{}}' },
      { kind: 'trace-link', name: 'CI trace', url: 'https://ci.example.test/trace/1' },
    ],
    redactions: [
      { ruleId: 'email', count: 2 },
      { ruleId: 'bearer-token', count: 1 },
    ],
    ...overrides,
  }
}

const redacted = (overrides: Partial<Finding> = {}) => redactFinding(finding(overrides)).finding

describe('exportMarkdown', () => {
  it('writes the report template', () => {
    expect(exportMarkdown(redacted()).markdown).toBe(
      [
        '# Checkout button is misaligned',
        '',
        '**Severity:** Major',
        '',
        '## Summary',
        '',
        'The button sits below the total.',
        '',
        '## Environment',
        '',
        '- **OS:** macOS 26',
        '- **Browser:** Chrome 140',
        '- **URL:** https://shop.example.test/cart',
        '',
        '## Steps to reproduce',
        '',
        '1. Open the cart',
        '2. Click Checkout',
        '   with the keyboard',
        '',
        '## Expected',
        '',
        'Button aligned with the total',
        '',
        '## Actual',
        '',
        'Button is 12px lower',
        '',
        '## Notes',
        '',
        'Only on narrow windows.',
        '',
        '## Attachments',
        '',
        '- [expected.png](expected.png): screenshot, 900 × 560',
        '- [Build 1.3.jpg](Build%201.3.jpg): screenshot, 900 × 560',
        '- [comparison-2026-12-12-1000.png](comparison-2026-12-12-1000.png): annotated comparison, 1820 × 600',
        '- [console.log](console.log): log',
        '- [network.har](network.har): HAR',
        '- [CI trace](https://ci.example.test/trace/1): trace link',
        '',
        '## Redactions',
        '',
        'Redacted before export: email (2), bearer-token (1).',
        '',
      ].join('\n'),
    )
  })

  it('fills empty sections, falls back to the title for the summary, and leaves out the optional ones', () => {
    const { severity: _severity, ...rest } = finding({
      summary: '  ',
      environment: {},
      steps: [],
      expected: '',
      actual: '',
      notes: '',
      attachments: [],
      redactions: [],
    })

    expect(exportMarkdown(redactFinding(rest).finding).markdown).toBe(
      [
        '# Checkout button is misaligned',
        '',
        '## Summary',
        '',
        'Checkout button is misaligned',
        '',
        '## Environment',
        '',
        '_Not recorded._',
        '',
        '## Steps to reproduce',
        '',
        '_None given._',
        '',
        '## Expected',
        '',
        '_None given._',
        '',
        '## Actual',
        '',
        '_None given._',
        '',
      ].join('\n'),
    )
  })

  it('keeps one-line fields on one line, keeps paragraphs, and writes \\n line ends', () => {
    const { markdown } = exportMarkdown(
      redacted({
        title: 'Two\r\nlines',
        environment: { build: '1.3\n(beta)' },
        expected: 'First paragraph.\r\n\r\nSecond.',
        steps: ['  ', 'Click'],
      }),
    )

    expect(markdown).toContain('# Two lines\n')
    expect(markdown).toContain('- **Build:** 1.3 (beta)\n')
    expect(markdown).toContain('## Expected\n\nFirst paragraph.\n\nSecond.\n')
    expect(markdown).toContain('## Steps to reproduce\n\n1. Click\n')
    expect(markdown).not.toContain('\r')
  })

  it('names a file link after the file, escapes brackets in link text, and encodes link targets', () => {
    const { markdown } = exportMarkdown(
      redacted({
        attachments: [
          { kind: 'log', name: 'run [2] (retry).log', text: '' },
          { kind: 'trace-link', name: 'a]b', url: 'https://ci.example.test/t/(1)' },
        ],
      }),
    )

    expect(markdown).toContain('- [run -2- (retry).log](run%20-2-%20%28retry%29.log): log')
    expect(markdown).toContain('- [a\\]b](https://ci.example.test/t/%281%29): trace link')
  })
})

describe('exportMarkdown: text that Markdown would read differently', () => {
  it.each([
    ['Crash on #', '# Crash on \\#'],
    ['#', '# \\#'],
    ['Fails ##  ', '# Fails \\##'],
    ['Fails\t#', '# Fails\t\\#'],
    ['C# compiler', '# C# compiler'],
    ['Ends in C#', '# Ends in C#'],
    ['Issue #42 is back', '# Issue #42 is back'],
  ])('keeps a closing # in the title %j', (title, heading) => {
    expect(exportMarkdown(redacted({ title })).markdown.split('\n')[0]).toBe(heading)
  })

  it('does not number steps twice when the person numbered or bulleted them', () => {
    const { markdown } = exportMarkdown(
      redacted({ steps: ['1. Open the app', '2) Click Save', '1.', '-', '3. - Close it', '10.5 MB upload', '-5 degrees'] }),
    )

    expect(markdown).toContain(
      '## Steps to reproduce\n\n1. Open the app\n2. Click Save\n3. Close it\n4. 10.5 MB upload\n5. -5 degrees\n',
    )
  })

  it('encodes a backslash and control characters in a link target', () => {
    const { markdown } = exportMarkdown(
      redacted({ attachments: [{ kind: 'trace-link', name: 't', url: 'https://x.test/a\\(b\u0001' }] }),
    )

    expect(markdown).toContain('- [t](https://x.test/a%5C%28b%01): trace link')
  })
})

describe('exportMarkdown: attachment files', () => {
  it('writes each image and text attachment as a file named in the Markdown, and no file for a link', () => {
    expect(exportMarkdown(redacted()).files).toEqual([
      { kind: 'image', name: 'expected.png', dataUrl: PNG },
      { kind: 'image', name: 'Build 1.3.jpg', dataUrl: JPEG },
      { kind: 'image', name: 'comparison-2026-12-12-1000.png', dataUrl: PNG },
      { kind: 'text', name: 'console.log', mediaType: 'text/plain', text: 'TypeError: x is undefined' },
      { kind: 'text', name: 'network.har', mediaType: 'application/json', text: '{"log":{}}' },
    ])
  })

  it.each([
    ['screenshot', 'shot.jpeg', JPEG, 'shot.jpeg'],
    ['screenshot', 'shot.PNG', PNG, 'shot.PNG'],
    ['screenshot', 'shot.png', JPEG, 'shot.png.jpg'],
    ['screenshot', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/svg+xml;base64,PHN2Zz4=', 'data-image-svg-xml-base64-PHN2Zz4.svg'],
    ['log', 'server.txt', '', 'server.txt'],
    ['log', 'events.json', '', 'events.json'],
    ['log', 'page.html', '', 'page.html.log'],
    ['log', 'run.command', '', 'run.command.log'],
    ['screenshot', 'shot.png', 'data:image/constructor,abc', 'shot.png.constructor'],
    ['screenshot', 'shot', 'data:image/toString,abc', 'shot.tostring'],
    ['har', 'capture', '', 'capture.har'],
    ['log', '../../etc/passwd', '', 'etc-passwd.log'],
    ['log', '.env', '', 'env.log'],
    ['log', 'a:b/c\\d*e?.log', '', 'a-b-c-d-e.log'],
    ['log', 'Été naïve.log', '', 'Été naïve.log'],
    ['log', '...', '', 'log.log'],
    ['har', '[REDACTED:email-1].har', '', 'REDACTED-email-1.har'],
    ['log', 'Cafe\u0301 re\u0301sume\u0301.log', '', 'Caf\u00e9 r\u00e9sum\u00e9.log'],
    ['log', '\u0939\u093f\u0902\u0926\u0940.log', '', '\u0939\u093f\u0902\u0926\u0940.log'],
    ['screenshot', 'shot', `data:image/${'a'.repeat(400)},abc`, `shot.${'a'.repeat(16)}`],
  ])('names a %s called %j safely: %j', (kind, name, dataUrl, expected) => {
    const attachment =
      kind === 'screenshot'
        ? { kind: 'screenshot' as const, name, dataUrl: dataUrl, width: 1, height: 1 }
        : { kind: kind as 'log' | 'har', name, text: '' }

    expect(exportMarkdown(redacted({ attachments: [attachment] })).files[0].name).toBe(expected)
  })

  it('shortens a long name, keeping its extension', () => {
    const name = `${'a'.repeat(300)}.log`

    expect(exportMarkdown(redacted({ attachments: [{ kind: 'log', name, text: '' }] })).files[0].name).toBe(
      `${'a'.repeat(100)}.log`,
    )
  })

  it('shortens by whole characters to 200 UTF-8 bytes, and trims what the cut leaves at the end', () => {
    const astral = '\u{20000}'.repeat(150) // 4 bytes each in UTF-8
    const spaced = `${'a'.repeat(99)} ${'b'.repeat(50)}`
    const names = exportMarkdown(
      redacted({
        attachments: [
          { kind: 'log', name: astral, text: '' },
          { kind: 'log', name: spaced, text: '' },
        ],
      }),
    ).files.map((f) => f.name)

    expect(names).toEqual([`${'\u{20000}'.repeat(50)}.log`, `${'a'.repeat(99)}.log`])
  })

  it('gives two attachments with the same name (in any case) different file names', () => {
    const { files, markdown } = exportMarkdown(
      redacted({
        attachments: [
          { kind: 'log', name: 'app.log', text: '1' },
          { kind: 'log', name: 'APP.log', text: '2' },
          { kind: 'log', name: 'app-2.log', text: '3' },
          { kind: 'log', name: 'app', text: '4' },
        ],
      }),
    )

    expect(files.map((f) => f.name)).toEqual(['app.log', 'APP-2.log', 'app-2-2.log', 'app-3.log'])
    expect(markdown).toContain('- [APP-2.log](APP-2.log): log')
  })

  it('gives one name written two ways in Unicode different file names: a Mac\'s disk reads them as one', () => {
    const { files } = exportMarkdown(
      redacted({
        attachments: [
          { kind: 'log', name: 'Caf\u00e9.log', text: '1' },
          { kind: 'log', name: 'Cafe\u0301.log', text: '2' },
        ],
      }),
    )

    expect(files.map((f) => f.name)).toEqual(['Caf\u00e9.log', 'Caf\u00e9-2.log'])
  })
})

describe('exporters accept only a finding from redactFinding', () => {
  const exporters = { exportMarkdown, exportJson }

  it.each(Object.keys(exporters))('%s refuses an unredacted finding, a copy, or one rebuilt from JSON', (name) => {
    const exporter = exporters[name as keyof typeof exporters]
    const out = redacted()

    expect(() => exporter(out)).not.toThrow()
    expect(() => exporter(finding() as never)).toThrow(/redactFinding/)
    expect(() => exporter({ ...out })).toThrow(/redactFinding/)
    expect(() => exporter(JSON.parse(JSON.stringify(out)))).toThrow(/redactFinding/)
  })

  it('is enforced by the types too', () => {
    // @ts-expect-error a plain Finding is not a RedactedFinding
    expect(() => exportMarkdown(finding())).toThrow(/redactFinding/)
    // @ts-expect-error a plain Finding is not a RedactedFinding
    expect(() => exportJson(finding())).toThrow(/redactFinding/)
  })
})

describe('exported files hold no known secret', () => {
  // Every sample in every field a person or file can fill: none of it may reach any output.
  it.each(SECRET_SAMPLES.map((s) => [s.rule, fill(s), s.secret] as const))('%s: %s', (_rule, text, secret) => {
    const out = redacted({
      id: text,
      title: text,
      summary: text,
      environment: { os: text, browser: text, appVersion: text, build: text, url: text },
      steps: [text, text],
      expected: text,
      actual: text,
      notes: text,
      attachments: [
        { kind: 'screenshot', name: text, dataUrl: PNG, width: 1, height: 1 },
        { kind: 'log', name: text, text },
        { kind: 'har', name: text, text },
        { kind: 'trace-link', name: text, url: 'https://ci.example.test/trace/1' },
      ],
    })

    const md = exportMarkdown(out)
    const outputs = [
      md.markdown,
      ...md.files.map((f) => f.name),
      ...md.files.map((f) => (f.kind === 'text' ? f.text : f.dataUrl)),
      exportJson(out),
    ]
    for (const output of outputs) expect(output).not.toContain(secret)
  })
})

describe('exported files hold no known secret: an image data URL\'s type', () => {
  // The type is text a file can supply, in a small alphabet: every sample that fits it.
  const typed = [...new Set(SECRET_SAMPLES.map((s) => s.secret))].filter(
    (secret) => /^[a-z0-9.+-]+$/i.test(secret) && redactFinding(finding({ title: secret })).matches.length > 0,
  )

  it('has samples that can be written as a type', () => {
    expect(typed.length).toBeGreaterThanOrEqual(3)
  })

  it.each(typed)('%s', (secret) => {
    const out = redacted({
      attachments: [{ kind: 'screenshot', name: 'shot', dataUrl: `data:image/${secret};base64,iVBORw0KGgo=`, width: 1, height: 1 }],
    })

    const md = exportMarkdown(out)
    const outputs = [md.markdown, ...md.files.map((f) => f.name), ...md.files.map((f) => (f.kind === 'text' ? f.text : f.dataUrl)), exportJson(out)]
    for (const output of outputs) expect(output.toLowerCase()).not.toContain(secret.toLowerCase())
  })
})

describe('exportJson', () => {
  it('writes the redacted finding as indented JSON that reads back as the same finding', () => {
    const out = redacted({ notes: 'mail alice@example.test' })

    const json = exportJson(out)

    expect(json.endsWith('}\n')).toBe(true)
    expect(json).toContain('\n  "title": "Checkout button is misaligned",\n')
    expect(validateFinding(JSON.parse(json))).toEqual({ ok: true, finding: out })
    expect(json).toContain('mail [REDACTED:email-1]')
  })
})

describe('exportMarkdown: long hostile input stays fast', () => {
  const n = 100_000
  const hostile: Record<string, Partial<Finding>> = {
    'spaces in the title': { title: `${' '.repeat(n)}x` },
    'spaces around line breaks in the title': { title: `a${' \n'.repeat(n / 2)} x` },
    'hashes in the title': { title: `${'#'.repeat(n)}x` },
    'spaces after hashes in the title': { title: `x ${'# '.repeat(n / 2)}x` },
    'spaces in an environment value': { environment: { os: `${' '.repeat(n)}x` } },
    'spaces in an attachment name': { attachments: [{ kind: 'log', name: `a${' '.repeat(n)}x`, text: '' }] },
    'dots and hyphens in an attachment name': { attachments: [{ kind: 'log', name: `a${'.-'.repeat(n / 2)}x`, text: '' }] },
    'markers in a step': { steps: ['1. '.repeat(n / 3)] },
  }

  it.each(Object.entries(hostile))('%s', (_name, overrides) => {
    const out = redacted(overrides)
    const started = Date.now()
    exportMarkdown(out)
    expect(Date.now() - started).toBeLessThan(1000)
  })
})
