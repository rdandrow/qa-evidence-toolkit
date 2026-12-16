import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { syncAnnotationsWithLayout } from './annotationLayoutSync'
import { createRect, createText, DEFAULT_STYLE } from '../lib/annotations'
import { useAnnotationsStore } from './annotations'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { DEFAULT_LABELS, useSlotLabelsStore } from './slotLabels'
import { useTextEditorStore } from './textEditor'
import { useKeepListStore } from './keepList'
import { useReportStore } from './report'
import { currentWork, hasUnexportedWork, markExported, useExportedStore, watchUnexportedWork } from './unexportedWork'

const image = { name: 'shot.png', dataUrl: 'data:image/png;base64,abc', width: 100, height: 50 }
const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, DEFAULT_STYLE)
const note = createText('t1', { x: 0, y: 0 }, 'Note', DEFAULT_STYLE)

describe('unexported work', () => {
  beforeEach(() => {
    useImageSlotsStore.setState({ slots: { A: image, B: null } })
    useLayoutModeStore.setState({ mode: 'match-height' })
    useSlotLabelsStore.setState({ labels: { ...DEFAULT_LABELS } })
    useAnnotationsStore.setState({ annotations: [note], selectedId: null })
    useTextEditorStore.setState({ editing: null, draft: '' })
    markExported(null)
    useReportStore.setState({ draft: null, sent: null, kept: [], sentKept: [] })
    useKeepListStore.setState({ values: [], domains: [] })
  })

  it('is none without an image, whatever else was set', () => {
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
    expect(hasUnexportedWork()).toBe(false)
  })

  it('is there from the first image on, until it is exported', () => {
    expect(hasUnexportedWork()).toBe(true)
    markExported(currentWork())
    expect(hasUnexportedWork()).toBe(false)
  })

  it.each<[string, () => void]>([
    ['an image', () => useImageSlotsStore.getState().setSlotImage('B', image)],
    ['a replaced image', () => useImageSlotsStore.getState().setSlotImage('A', { ...image, name: 'new.png' })],
    ['markup', () => useAnnotationsStore.getState().add(rect)],
    ['the layout', () => useLayoutModeStore.getState().setMode('fit')],
    ['a label', () => useSlotLabelsStore.getState().setLabel('A', 'Build 12')],
    [
      'text still being typed',
      () => {
        useTextEditorStore.getState().startNew({ x: 1, y: 1 })
        useTextEditorStore.getState().setDraft('Hi')
      },
    ],
    [
      'existing text being changed',
      () => {
        useTextEditorStore.getState().startEdit('t1')
        useTextEditorStore.getState().setDraft('Notes')
      },
    ],
  ])('is there again after changing %s', (_, change) => {
    markExported(currentWork())
    change()
    expect(hasUnexportedWork()).toBe(true)
  })

  it.each<[string, () => void]>([
    ['selecting a shape', () => useAnnotationsStore.getState().select('t1')],
    ['adding an empty slot', () => useImageSlotsStore.getState().addSlot()],
    ['the label of a slot with no image', () => useSlotLabelsStore.getState().setLabel('B', 'Later')],
    ['opening text and changing nothing', () => useTextEditorStore.getState().startEdit('t1')],
    ['opening the text editor and typing nothing', () => useTextEditorStore.getState().startNew({ x: 1, y: 1 })],
  ])('is not made by %s', (_, change) => {
    markExported(currentWork())
    change()
    expect(hasUnexportedWork()).toBe(false)
  })

  it('is there when something changed while the export was being made', () => {
    const drawn = currentWork()
    useAnnotationsStore.getState().add(rect)
    markExported(drawn)
    expect(hasUnexportedWork()).toBe(true)
  })

  it('is not made by a layout change that leaves the same image', () => {
    const stop = syncAnnotationsWithLayout()
    useImageSlotsStore.setState({ slots: { A: image, B: image, C: null } })
    markExported(currentWork())

    useImageSlotsStore.getState().removeSlot('C')

    // The markup was placed again, as a new list that holds the same.
    expect(useAnnotationsStore.getState().annotations).toEqual([note])
    expect(hasUnexportedWork()).toBe(false)
    stop()
  })

  it('changes nothing when the same work is exported again', () => {
    markExported(currentWork())
    const heard = vi.fn<() => void>()
    const stop = useExportedStore.subscribe(heard)
    markExported(currentWork())
    markExported([...currentWork()!])
    expect(heard).not.toHaveBeenCalled()
    stop()
  })

  it('does not hold on to the images that were exported', () => {
    markExported(currentWork())
    expect(JSON.stringify(currentWork())).not.toContain(image.dataUrl)
  })

  describe('a report', () => {
    beforeEach(() => {
      markExported(currentWork())
    })

    it('is none while the report is as it was started', () => {
      useReportStore.getState().startBlank('report-1', new Date())
      expect(hasUnexportedWork()).toBe(false)
    })

    it('is there once something is written in it, until it is copied or exported', () => {
      const report = useReportStore.getState()
      report.startBlank('report-1', new Date())
      report.update({ title: 'Save button moves' })
      expect(hasUnexportedWork()).toBe(true)

      useReportStore.getState().markSent(useReportStore.getState().draft, [])
      expect(hasUnexportedWork()).toBe(false)
    })

    it('is there once a value is kept or redacted again, until it is copied or exported', () => {
      useReportStore.getState().startBlank('report-1', new Date())
      useReportStore.getState().setKept('qa@example.test', true)
      expect(hasUnexportedWork()).toBe(true)

      useReportStore.getState().markSent(useReportStore.getState().draft, ['qa@example.test'])
      expect(hasUnexportedWork()).toBe(false)

      useReportStore.getState().setKept('qa@example.test', false)
      expect(hasUnexportedWork()).toBe(true)
    })

    it('is not made by a change to the saved safe list, which is the app’s and not this report’s', () => {
      useReportStore.getState().startBlank('report-1', new Date())
      const told = vi.fn<(unexported: boolean) => void>()
      const stop = watchUnexportedWork(told)

      useKeepListStore.getState().keepValue('192.0.2.1', 'ipv4')
      useKeepListStore.getState().keepDomain('example.test')
      useKeepListStore.getState().removeValue('192.0.2.1')
      stop()

      expect(useKeepListStore.getState().domains).toEqual(['example.test'])
      expect(hasUnexportedWork()).toBe(false)
      expect(told.mock.calls).toEqual([[false]])
    })

    it('is there without an image in Compare', () => {
      useImageSlotsStore.setState({ slots: { A: null, B: null } })
      useReportStore.getState().startBlank('report-1', new Date())
      useReportStore.getState().update({ summary: 'It jumps' })
      expect(hasUnexportedWork()).toBe(true)
    })

    it('is told to a watcher', () => {
      const told = vi.fn<(unexported: boolean) => void>()
      useReportStore.getState().startBlank('report-1', new Date())
      const stop = watchUnexportedWork(told)
      useReportStore.getState().update({ title: 'Save button moves' })
      stop()
      expect(told.mock.calls).toEqual([[false], [true]])
    })
  })

  describe('watching it', () => {
    let stop = () => {}
    afterEach(() => stop())

    it('tells what it is at the start, and then only when it changes', () => {
      const told = vi.fn<(unexported: boolean) => void>()
      useImageSlotsStore.setState({ slots: { A: null, B: null } })
      stop = watchUnexportedWork(told)

      useImageSlotsStore.getState().setSlotImage('A', image)
      useAnnotationsStore.getState().add(rect)
      markExported(currentWork())
      useTextEditorStore.getState().startNew({ x: 1, y: 1 })
      useTextEditorStore.getState().setDraft('Hi')

      expect(told.mock.calls).toEqual([[false], [true], [false], [true]])
    })

    it('stops when told to', () => {
      const told = vi.fn<(unexported: boolean) => void>()
      watchUnexportedWork(told)()
      markExported(currentWork())
      expect(told).toHaveBeenCalledTimes(1)
    })
  })
})
