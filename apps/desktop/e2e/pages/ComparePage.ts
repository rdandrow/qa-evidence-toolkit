import { readFileSync } from 'node:fs'
import type { Download, Locator, Page, Response } from '@playwright/test'
import type { Finding } from '@qa-evidence-toolkit/core'
import type { TestState } from '../../src/store/testState'
import type { Sample, SamplePair } from '../data/samples'
import type { Pixels } from '../support/pixels'

/** Which slot, by the label it starts with; the user can rename it. */
export type SlotLabel = 'Expected' | 'Actual' | 'Image 3' | 'Image 4'

const SLOT_TEST_ID: Record<SlotLabel, string> = {
  Expected: 'slot-A-dropzone',
  Actual: 'slot-B-dropzone',
  'Image 3': 'slot-C-dropzone',
  'Image 4': 'slot-D-dropzone',
}
export type ToolName = 'Select' | 'Rectangle' | 'Ellipse' | 'Arrow' | 'Freehand' | 'Text' | 'Marker'
/** A point in native canvas pixels, the coordinates annotations are stored in. */
export interface CanvasPoint {
  x: number
  y: number
}

/**
 * The Compare page. Konva shapes aren't in the accessibility tree, so the canvas is driven
 * by coordinates (canvas px in, converted to screen px here) and read back through the
 * app's test-only state (`state()`), never through Konva's nodes.
 */
export class ComparePage {
  /** The element the Stage sits in: its top-left is canvas (0, 0). */
  readonly canvas: Locator
  readonly modeSelect: Locator
  readonly tools: Locator
  readonly textEditor: Locator
  readonly undoButton: Locator
  readonly redoButton: Locator
  readonly addImageButton: Locator
  readonly exportButton: Locator
  readonly copyButton: Locator
  /** The copy button for the moment after a copy, while it says so. */
  readonly copiedButton: Locator
  /** Says what the last export or copy did, or why a paste or a drop went nowhere. */
  readonly exportStatus: Locator
  readonly main: Locator
  readonly shortcutsButton: Locator
  readonly shortcutsPanel: Locator
  private readonly page: Page

  constructor(page: Page) {
    this.page = page
    this.main = page.getByRole('main')
    this.canvas = page.getByTestId('comparison-canvas')
    this.modeSelect = page.getByRole('combobox', { name: 'Normalization' })
    this.tools = page.getByRole('group', { name: 'Annotation tools' })
    this.textEditor = page.getByRole('textbox', { name: 'Annotation text' })
    const history = page.getByRole('group', { name: 'History' })
    this.undoButton = history.getByRole('button', { name: 'Undo' })
    this.redoButton = history.getByRole('button', { name: 'Redo' })
    this.addImageButton = page.getByRole('button', { name: '+ Add image' })
    const output = page.getByRole('group', { name: 'Export' })
    this.exportButton = output.getByRole('button', { name: 'Export PNG' })
    this.copyButton = output.getByRole('button', { name: 'Copy image' })
    this.copiedButton = output.getByRole('button', { name: 'Copied' })
    // The only status region on the page.
    this.exportStatus = page.getByRole('status')
    this.shortcutsButton = page.getByRole('button', { name: 'Keyboard shortcuts' })
    this.shortcutsPanel = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
  }

  async open(): Promise<Response | null> {
    return this.page.goto('/')
  }

  /** The app's state, as plain data. Poll it: `await expect.poll(() => compare.state())`. */
  async state(): Promise<TestState> {
    return this.page.evaluate(() => {
      const bridge = window.__compareTest
      if (!bridge) throw new Error('No test bridge: this is not the e2e build (npm run build:e2e)')
      return bridge.state()
    })
  }

  // --- slots ---

  /**
   * A slot, found by test id and not by its name: the name is the label the user can edit.
   * `slotByName` finds one the way assistive technology does, for specs about the name.
   */
  slot(label: SlotLabel): Locator {
    return this.page.getByTestId(SLOT_TEST_ID[label])
  }

  slotByName(name: string): Locator {
    return this.page.getByRole('group', { name, exact: true })
  }

  /** The text field in a slot's card that holds its label. */
  labelField(label: SlotLabel): Locator {
    return this.slot(label).getByRole('textbox', { name: 'Image label' })
  }

  /** Replaces a slot's label. An empty string clears it. */
  async renameSlot(label: SlotLabel, text: string) {
    await this.labelField(label).fill(text)
  }

  /**
   * Resolves once the canvas has repainted. Konva draws on the next animation frame after
   * a change, so pixels read straight after one can still be the old picture: wait two
   * frames (the one that paints, and one after) before any screenshot of the canvas.
   */
  async canvasPainted() {
    await this.page.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
  }

  /**
   * Presses a key in a slot's label field with the caret at the end of the text. The caret
   * gets there by selecting everything and pressing the right arrow: `End` doesn't move the
   * caret in a text field on macOS, and focusing a field leaves it at the start.
   */
  async pressAtEndOfLabel(label: SlotLabel, key: string) {
    const field = this.labelField(label)
    await field.selectText()
    await field.press('ArrowRight')
    await field.press(key)
  }

  /**
   * The pixels of the area above an image where its label is drawn, as a PNG. Labels are
   * canvas pixels, so this is how a spec sees that one changed; compare two of these with
   * `Buffer.equals`, never against a stored file.
   */
  async labelPixels(label: 'Expected' | 'Actual'): Promise<Buffer> {
    await this.canvasPainted()
    const { layout, scale } = await this.state()
    const area = layout?.labels?.areas[label === 'Expected' ? 0 : 1]
    if (!area) throw new Error('No label band: every label is blank, or the images are not loaded')
    const origin = await this.toScreen(area)
    // Whole screen pixels, one in from each edge, so the picture never includes a row of
    // the image below the band or a column of the neighbouring label.
    const left = Math.ceil(origin.x) + 1
    const top = Math.ceil(origin.y) + 1
    return this.page.screenshot({
      clip: {
        x: left,
        y: top,
        width: Math.floor(origin.x + area.width * scale) - 1 - left,
        height: Math.floor(origin.y + area.height * scale) - 1 - top,
      },
    })
  }

  slotPreview(label: SlotLabel): Locator {
    return this.slot(label).getByRole('img')
  }

  slotError(label: SlotLabel): Locator {
    return this.slot(label).getByRole('alert')
  }

  async chooseFile(label: SlotLabel, file: string | { name: string; mimeType: string; buffer: Buffer }) {
    await this.slot(label).getByLabel(/^Choose file for /).setInputFiles(file)
  }

  /** Loads both images through the file inputs and waits until the canvas is laid out. */
  async loadPair(samples: SamplePair) {
    await this.chooseFile('Expected', samples.expected.path)
    await this.chooseFile('Actual', samples.actual.path)
    await this.canvasSettled()
  }

  /**
   * Resolves once the canvas is on screen at the size the state says it has. The app
   * publishes the display scale just after the canvas first renders, so until then
   * `state().scale` is stale and every coordinate computed from it would be off.
   */
  async canvasSettled() {
    await this.canvas.waitFor()
    await this.canvas.waitForFunction((element) => {
      const state = window.__compareTest?.state()
      if (!state?.layout) return false
      const { width, height } = element.getBoundingClientRect()
      return (
        width === Math.floor(state.layout.canvas.width * state.scale) &&
        height === Math.floor(state.layout.canvas.height * state.scale)
      )
    })
  }

  /** Drops a file on a slot, as a drag from the desktop would. Works on a filled slot, which has no file input. */
  async dropFile(label: SlotLabel, file: { name: string; mimeType: string; text: string }) {
    await this.slot(label).drop({ files: { name: file.name, mimeType: file.mimeType, buffer: Buffer.from(file.text) } })
  }

  /** Drops an image file on the canvas at a canvas point. */
  async dropOnCanvas(sample: Sample, point: CanvasPoint) {
    await this.canvas.drop(
      { files: { name: sample.name, mimeType: 'image/png', buffer: readFileSync(sample.path) } },
      { position: await this.offset(point) },
    )
  }

  /** Drops an image file on the page beside the slots, where nothing takes it. */
  async dropOnPage(sample: Sample) {
    await this.page
      .getByRole('banner')
      .drop({ files: { name: sample.name, mimeType: 'image/png', buffer: readFileSync(sample.path) } })
  }

  /**
   * A PNG of a given size, drawn in the browser: blocks of random color, so it's about as
   * heavy as a real capture (flat color would compress to nothing).
   */
  async drawnPng(width: number, height: number): Promise<Buffer> {
    const base64 = await this.page.evaluate(
      async ([w, h]) => {
        const canvas = new OffscreenCanvas(w, h)
        const context = canvas.getContext('2d')
        if (!context) throw new Error('No 2D context')
        // The same picture every run.
        let seed = 1
        for (let y = 0; y < h; y += 8) {
          for (let x = 0; x < w; x += 8) {
            seed = (seed * 16807) % 2147483647
            context.fillStyle = `rgb(${seed & 255} ${(seed >> 8) & 255} ${(seed >> 16) & 255})`
            context.fillRect(x, y, 8, 8)
          }
        }
        const bytes = new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer())
        let binary = ''
        for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
        return btoa(binary)
      },
      [width, height],
    )
    return Buffer.from(base64, 'base64')
  }

  /** Presses a slot's background (not one of its buttons), which makes it the paste target. */
  async pressSlot(label: SlotLabel) {
    await this.slot(label).click({ position: { x: 8, y: 8 } })
  }

  /** Puts an image on the real clipboard, as a screenshot tool would. */
  async copyToClipboard(sample: Sample) {
    const base64 = readFileSync(sample.path).toString('base64')
    await this.page.evaluate(async (data) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) })])
    }, base64)
  }

  async paste() {
    await this.page.keyboard.press('ControlOrMeta+V')
  }

  // --- toolbar ---

  tool(name: ToolName): Locator {
    return this.tools.getByRole('button', { name, exact: true })
  }

  /** A control's computed background color, to compare with another state's. */
  async backgroundColor(control: Locator): Promise<string> {
    return control.evaluate((element) => getComputedStyle(element).backgroundColor)
  }

  async selectTool(name: ToolName) {
    await this.tool(name).click()
  }

  async chooseMode(label: string) {
    await this.modeSelect.selectOption({ label })
  }

  // --- canvas ---

  /** Where a canvas point is on screen, in viewport px. */
  async toScreen(point: CanvasPoint): Promise<CanvasPoint> {
    const box = await this.canvas.boundingBox()
    if (!box) throw new Error('The canvas is not on the page: load both images first')
    const { scale } = await this.state()
    return { x: box.x + point.x * scale, y: box.y + point.y * scale }
  }

  /** The canvas element's size on screen, in viewport px. */
  async canvasSizeOnScreen(): Promise<{ width: number; height: number }> {
    const box = await this.canvas.boundingBox()
    return { width: box?.width ?? 0, height: box?.height ?? 0 }
  }

  /** A canvas point as an offset inside the canvas element, for a locator action's `position`. */
  private async offset(point: CanvasPoint): Promise<CanvasPoint> {
    const { scale } = await this.state()
    return { x: point.x * scale, y: point.y * scale }
  }

  /**
   * Presses at `from`, moves to `to` in steps, and releases: a draw, a move or a resize.
   * The pointer gets to `from` through a locator action, which waits until the canvas is
   * visible, has stopped moving and would receive the press. The rest has to be raw mouse
   * calls (the release can be anywhere), and those wait for nothing.
   */
  async drag(from: CanvasPoint, to: CanvasPoint) {
    await this.canvas.hover({ position: await this.offset(from) })
    const end = await this.toScreen(to)
    await this.page.mouse.down()
    await this.page.mouse.move(end.x, end.y, { steps: 8 })
    await this.page.mouse.up()
  }

  /**
   * Presses at `from` and moves to `to` without releasing, so a drawing is in progress
   * (call `releaseMouse` to finish it). Reaches `from` the way `drag` does.
   */
  async startDrag(from: CanvasPoint, to: CanvasPoint) {
    await this.canvas.hover({ position: await this.offset(from) })
    const end = await this.toScreen(to)
    await this.page.mouse.down()
    await this.page.mouse.move(end.x, end.y, { steps: 8 })
  }

  async releaseMouse() {
    await this.page.mouse.up()
  }

  /** Moves the pointer over a canvas point without pressing. */
  async pointAt(point: CanvasPoint) {
    await this.canvas.hover({ position: await this.offset(point) })
  }

  /** The cursor shown where the pointer is, if that's over the canvas. */
  async canvasCursor(): Promise<string | null> {
    return this.canvas.evaluate((element) => {
      const hovered = [...element.querySelectorAll('*:hover')].at(-1)
      return hovered ? getComputedStyle(hovered).cursor : null
    })
  }

  async clickCanvas(point: CanvasPoint) {
    await this.canvas.click({ position: await this.offset(point) })
  }

  async doubleClickCanvas(point: CanvasPoint) {
    await this.canvas.dblclick({ position: await this.offset(point) })
  }

  // --- export and copy ---

  /** Clicks Export PNG and returns the downloaded file. */
  async exportPng(): Promise<{ name: string; png: Buffer }> {
    return this.downloaded(() => this.exportButton.click())
  }

  /** Exports with ⌘S / Ctrl+S, a window shortcut, from wherever the focus is. */
  async exportWithShortcut(): Promise<{ name: string; png: Buffer }> {
    return this.downloaded(() => this.page.keyboard.press('ControlOrMeta+S'))
  }

  private async downloaded(act: () => Promise<void>): Promise<{ name: string; png: Buffer }> {
    const [download] = await Promise.all([this.page.waitForEvent('download'), act()])
    return { name: download.suggestedFilename(), png: await this.read(download) }
  }

  private async read(download: Download): Promise<Buffer> {
    return readFileSync(await download.path())
  }

  async copyImage() {
    await this.copyButton.click()
  }

  /** The PNG on the clipboard, read through the browser's clipboard. Throws if there's none. */
  async clipboardPng(): Promise<Buffer> {
    const base64 = await this.page.evaluate(async () => {
      const [item] = await navigator.clipboard.read()
      if (!item?.types.includes('image/png')) throw new Error(`No PNG on the clipboard: ${item?.types.join(', ')}`)
      const bytes = new Uint8Array(await (await item.getType('image/png')).arrayBuffer())
      let binary = ''
      for (const byte of bytes) binary += String.fromCharCode(byte)
      return btoa(binary)
    })
    return Buffer.from(base64, 'base64')
  }

  /** The canvas as it is on screen, as a PNG, once it has repainted. */
  async canvasScreenshot(): Promise<Buffer> {
    await this.canvasPainted()
    return this.canvas.screenshot()
  }

  /** Decodes a PNG to raw pixels, in the browser (no image library needed here). */
  async pixels(png: Buffer): Promise<Pixels> {
    const { width, height, base64 } = await this.page.evaluate(async (data) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
      const context = canvas.getContext('2d')
      if (!context) throw new Error('No 2D context')
      context.drawImage(bitmap, 0, 0)
      const rgba = context.getImageData(0, 0, bitmap.width, bitmap.height, { colorSpace: 'srgb' }).data
      let binary = ''
      for (let i = 0; i < rgba.length; i += 0x8000) binary += String.fromCharCode(...rgba.subarray(i, i + 0x8000))
      return { width: bitmap.width, height: bitmap.height, base64: btoa(binary) }
    }, png.toString('base64'))
    return { width, height, data: Buffer.from(base64, 'base64') }
  }

  /** Compare's finding stub, built from an export of the canvas as it is now. */
  async findingStub(): Promise<Finding | null> {
    return this.page.evaluate(() => window.__compareTest?.findingStub() ?? null)
  }

  async clearSlot(label: SlotLabel) {
    await this.slot(label).getByRole('button', { name: 'Clear' }).click()
  }

  /**
   * Every face of `family` the page declares (one per weight and unicode-range subset),
   * with its weight and load status. Read from the faces themselves:
   * `document.fonts.check` answers true for a weight the page doesn't have, because the
   * browser would use the nearest one.
   */
  async fontFaces(family: string): Promise<{ weight: string; status: string }[]> {
    return this.page.evaluate(
      (name) =>
        [...document.fonts]
          .filter((face) => face.family.replace(/["']/g, '') === name)
          .map((face) => ({ weight: face.weight, status: face.status })),
      family,
    )
  }

  /** Removes an added slot (the first two have no Remove button). */
  async removeSlot(label: SlotLabel) {
    await this.slot(label).getByRole('button', { name: /^Remove / }).click()
  }

  // --- keyboard ---
  // Undo, redo and paste are window shortcuts, so they use the page's keyboard.

  async undo() {
    await this.page.keyboard.press('ControlOrMeta+Z')
  }

  async redo() {
    await this.page.keyboard.press('ControlOrMeta+Shift+Z')
  }

  /**
   * A shortcut the app hears on the window (Delete, Escape, paste): there's no element to
   * send it to, so it goes to whatever has focus.
   */
  async press(key: string) {
    await this.page.keyboard.press(key)
  }

  /** Types into the open text editor, key by key, after what's already there. */
  async typeText(text: string) {
    await this.textEditor.pressSequentially(text)
  }

  async finishText() {
    await this.textEditor.press('Enter')
  }
}
