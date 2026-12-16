import { PNG_SIGNATURE, harWithSecrets, inQuery, logWithSecrets, pngWithMetadata, secretLines, secrets, svgWithSecret } from './data/reportFiles'
import { pair } from './data/samples'
import { expect, test } from './fixtures'

const [metadataSecret, svgSecret] = secrets

test.describe('Exporting a report', () => {
  test('goes from an annotated comparison to an exported report with no known secret in any file', async ({ compare, report }) => {
    // Images that carry a secret where text redaction can't see it: only drawing them again drops it.
    await compare.chooseFile('Expected', pngWithMetadata(pair.expected, 'Author', metadataSecret))
    await compare.chooseFile('Actual', svgWithSecret('actual.svg', svgSecret))
    await compare.canvasSettled()
    await compare.selectTool('Rectangle')
    await compare.drag({ x: 100, y: 120 }, { x: 300, y: 260 })
    await report.startReportButton.click()
    await report.write('Title', `Save fails for ${secrets[0]}`)
    await report.write('Summary', secretLines.slice(0, 20).join(' '))
    await report.addStep(1, secretLines.slice(20, 40).join(' '))
    await report.write('Expected', secretLines.slice(40, 60).join('\n'))
    await report.write('Actual', secretLines.slice(60).join('\n'))
    await report.write('Notes', secretLines.join('\n'))
    await report.write('URL', 'https://shop.example.test/cart?token=abc123secret')
    await report.addPastedLog(logWithSecrets)
    await report.chooseHar(harWithSecrets())
    await expect(report.attachmentNames()).toHaveCount(5)

    const { name, files } = await report.exportZip()

    const folder = name.replace(/\.zip$/, '')
    expect(name).toMatch(/^report-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/)
    expect(Object.keys(files)).toEqual([
      `${folder}/report.md`,
      `${folder}/${pair.expected.name}`,
      `${folder}/actual.png`,
      expect.stringMatching(new RegExp(`^${folder}/comparison-\\d{4}-\\d{2}-\\d{2}-\\d{4}\\.png$`)),
      `${folder}/pasted-log-1.txt`,
      `${folder}/network.har`,
    ])
    for (const [path, bytes] of Object.entries(files)) {
      const text = bytes.toString('latin1')
      for (const secret of secrets) {
        expect.soft(text, `${secret} in ${path}`).not.toContain(secret)
        expect.soft(text, `${secret}, percent-encoded, in ${path}`).not.toContain(inQuery(secret))
      }
      expect.soft(text, `abc123secret in ${path}`).not.toContain('abc123secret')
    }
    for (const path of Object.keys(files).filter((path) => path.endsWith('.png'))) {
      expect(files[path].subarray(0, 8), path).toEqual(PNG_SIGNATURE)
    }
    const markdown = files[`${folder}/report.md`].toString('utf8')
    for (const path of Object.keys(files).slice(1)) {
      const file = path.slice(folder.length + 1)
      expect(markdown).toContain(`(${encodeURIComponent(file)})`)
    }
    expect(files[`${folder}/network.har`].toString('utf8')).toContain('"url": "https://shop.example.test/api/save?token=[REDACTED:url-token-')
  })

  test('keeps a value chosen in the review, and the saved list when the app is opened again', async ({ report, openInNewTab }) => {
    await report.reportTab.click()
    await report.startBlankButton.click()
    await report.write('Title', 'Login fails for qa@example.test')
    await report.write('Actual', 'Server 10.0.0.12 refused it')
    await expect(report.redactionCount).toHaveText('2 redacted')
    const height = await report.reviewHeight()
    // The email's choice opens in the row's own line: the review is as tall with it open.
    await report.rowButton('qa@example.test', 'Add to safe list').click()
    await expect(report.safeListChoice('qa@example.test')).toBeVisible()
    expect(await report.reviewHeight()).toBe(height)
    await report.cancelSafeListChoice('qa@example.test')

    await report.rowButton('qa@example.test', 'Keep').click()
    await report.rowButton('10.0.0.12', 'Add to safe list').click()

    await expect(report.redactionCount).toHaveText('0 redacted, 2 kept')
    // A row keeps its height whatever it offers, so the preview under the review doesn't jump.
    expect(await report.reviewHeight()).toBe(height)
    await expect(report.markdown).toContainText('# Login fails for qa@example.test')
    await expect(report.markdown).toContainText('Server 10.0.0.12 refused it')
    const { files } = await report.exportZip()
    const [markdown] = Object.values(files)
    expect(markdown.toString('utf8')).toContain('Login fails for qa@example.test')

    // A new tab shares what the app saved (localStorage), and nothing a tab keeps for itself.
    const again = (await openInNewTab()).report
    await again.reportTab.click()
    await again.startBlankButton.click()
    await again.write('Title', 'Login fails for qa@example.test')
    await again.write('Actual', 'Server 10.0.0.12 refused it')

    // The list outlives the page; what was kept for one report doesn't.
    await expect(again.foundRow('10.0.0.12')).toContainText('On your safe list')
    await expect(again.foundRow('qa@example.test')).toContainText('[REDACTED:email-1]')
    await expect(again.markdown).toContainText('Server 10.0.0.12 refused it')
    await again.keepListToggle.click()
    await expect(again.keepListEntries).toHaveText(['10.0.0.12'])
  })

  test('adds a HAR and a log dropped on the report, the HAR trimmed', async ({ report }) => {
    await report.reportTab.click()
    await report.startBlankButton.click()

    await report.dropOnReport(harWithSecrets('dropped.har'), {
      name: 'console.log',
      mimeType: 'text/plain',
      buffer: Buffer.from('TypeError: x is undefined'),
    })

    await expect(report.attachmentNames()).toHaveText([/^dropped\.harHAR, /, /^console\.logLog, /])
    await expect(report.notice).toHaveText('Added dropped.har and console.log')
    const { files } = await report.exportZip()
    const har = Object.entries(files).find(([path]) => path.endsWith('dropped.har'))?.[1].toString('utf8')
    expect(har).toContain('"status": 500')
    expect(har).not.toContain('Authorization')
    expect(har).not.toContain('session')
  })

  test('exports with the shortcut while typing in a field, redacted like the button’s export', async ({ report }) => {
    await report.reportTab.click()
    await report.startBlankButton.click()
    await report.write('Title', 'Save fails for qa@example.test')

    const { name, files } = await report.exportWithShortcut('Title')

    const folder = name.replace(/\.zip$/, '')
    expect(name).toMatch(/^report-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/)
    expect(files[`${folder}/report.md`].toString('utf8')).toMatch(/^# Save fails for \[REDACTED:email-1\]\n/)
    await expect(report.notice).toHaveText(`Exported ${name}`)
    // The key wasn't typed into the field.
    await expect(report.field('Title')).toHaveValue('Save fails for qa@example.test')
  })

  test('shows a pasted log in the preview as it will be exported, redacted', async ({ report }) => {
    await report.reportTab.click()
    await report.startBlankButton.click()

    await report.addPastedLog(logWithSecrets)
    await report.previewFile('pasted-log-1.txt').click()

    await expect(report.previewFile('pasted-log-1.txt')).toHaveAttribute('aria-selected', 'true')
    await expect(report.redactions.first()).toBeVisible()
    const shown = await report.markdown.innerText()
    for (const secret of secrets) expect(shown).not.toContain(secret)
    // Every line holds a known secret, so each gives at least one highlight.
    expect(await report.redactions.count()).toBeGreaterThanOrEqual(secretLines.length)
  })
})
