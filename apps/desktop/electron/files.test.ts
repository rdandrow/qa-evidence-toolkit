// @vitest-environment node
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MOST_REPORT_FILES } from '../src/lib/desktopApp'
import { createFiles, type Dialogs } from './files'

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'compare-files-'))
})
afterEach(() => rm(folder, { recursive: true }))

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])

function setup({
  save = null,
  saveFolder = null,
  open = [],
  close = false,
}: { save?: string | null; saveFolder?: string | null; open?: string[]; close?: boolean } = {}) {
  const dialogs = {
    save: vi.fn<Dialogs['save']>(() => Promise.resolve(save)),
    saveFolder: vi.fn<Dialogs['saveFolder']>(() => Promise.resolve(saveFolder)),
    open: vi.fn<Dialogs['open']>(() => Promise.resolve(open)),
    confirmClose: vi.fn<Dialogs['confirmClose']>(() => Promise.resolve(close)),
  }
  return { dialogs, files: createFiles(dialogs, folder) }
}

describe('saving an image', () => {
  it('writes it where the dialog says, and gives the name it was saved under', async () => {
    const target = path.join(folder, 'renamed.png')
    const { files, dialogs } = setup({ save: target })

    await expect(files.saveImage('comparison.png', png)).resolves.toEqual({ status: 'saved', name: 'renamed.png' })

    expect(dialogs.save).toHaveBeenCalledExactlyOnceWith(path.join(folder, 'comparison.png'))
    expect(new Uint8Array(await readFile(target))).toEqual(png)
  })

  it('writes nothing when the dialog is cancelled', async () => {
    await expect(setup().files.saveImage('comparison.png', png)).resolves.toEqual({ status: 'cancelled' })
  })

  it('offers the folder used last', async () => {
    const other = path.join(folder, 'other')
    const { files, dialogs } = setup({ save: path.join(folder, 'a.png') })
    dialogs.save.mockResolvedValueOnce(path.join(other, 'a.png'))

    await files.saveImage('one.png', png) // fails (no such folder), so it isn't remembered
    await files.saveImage('two.png', png)
    expect(dialogs.save).toHaveBeenLastCalledWith(path.join(folder, 'two.png'))

    const { mkdir } = await import('node:fs/promises')
    await mkdir(other)
    dialogs.save.mockResolvedValueOnce(path.join(other, 'a.png'))
    await files.saveImage('three.png', png)
    await files.saveImage('four.png', png)
    expect(dialogs.save).toHaveBeenLastCalledWith(path.join(other, 'four.png'))
  })

  it('says why when the file cannot be written', async () => {
    const { files } = setup({ save: path.join(folder, 'missing', 'a.png') })

    await expect(files.saveImage('a.png', png)).resolves.toEqual({
      status: 'failed',
      reason: 'The file could not be saved there (ENOENT)',
    })
  })

  it.each([
    ['a path for a name', '../../evil.png', png],
    ['a name that is not text', 5, png],
    ['something that is not a PNG', 'a.png', new Uint8Array([1, 2, 3, 4])],
    ['bytes that are not bytes', 'a.png', 'hello'],
  ])('refuses %s without asking', async (_, name, bytes) => {
    const { files, dialogs } = setup({ save: path.join(folder, 'a.png') })

    await expect(files.saveImage(name, bytes)).rejects.toThrow('Not an image to save')
    expect(dialogs.save).not.toHaveBeenCalled()
  })

  it('shows one dialog at a time', async () => {
    const { files, dialogs } = setup()
    let finish: (path: string | null) => void = () => {}
    dialogs.save.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))

    const first = files.saveImage('a.png', png)
    await expect(files.saveImage('b.png', png)).resolves.toEqual({
      status: 'failed',
      reason: 'Another dialog is open',
    })
    await expect(files.openImages(4)).resolves.toEqual({ files: [], leftOut: 0 })
    expect(files.isAsking()).toBe(true)
    finish(null)
    await first

    expect(dialogs.save).toHaveBeenCalledTimes(1)
    expect(files.isAsking()).toBe(false)
    expect(dialogs.open).not.toHaveBeenCalled()
    await files.openImages(4)
    expect(dialogs.open).toHaveBeenCalledTimes(1)
  })
})

describe('a save under way', () => {
  it('is waited for, until the file is whole', async () => {
    const target = path.join(folder, 'a.png')
    const { files } = setup({ save: target })
    const large = new Uint8Array(20_000_000)
    large.set(png)
    expect(files.isSaving()).toBe(false)

    const saving = files.saveImage('a.png', large)
    await vi.waitFor(() => expect(files.isSaving()).toBe(true), { interval: 0 })
    await files.finishSaving()

    expect((await readFile(target)).byteLength).toBe(large.byteLength)
    expect(files.isSaving()).toBe(false)
    await saving
  })

  it('is over when it fails, too', async () => {
    const { files } = setup({ save: path.join(folder, 'missing', 'a.png') })
    await files.saveImage('a.png', png)
    await files.finishSaving()
    expect(files.isSaving()).toBe(false)
  })
})

describe('opening images', () => {
  it('reads each chosen file, with its name and type', async () => {
    const paths = ['b.png', 'a.JPG'].map((name) => path.join(folder, name))
    await Promise.all(paths.map((file) => writeFile(file, png)))

    await expect(setup({ open: paths }).files.openImages(4)).resolves.toEqual({
      files: [
        { name: 'b.png', type: 'image/png', bytes: png },
        { name: 'a.JPG', type: 'image/jpeg', bytes: png },
      ],
      leftOut: 0,
    })
  })

  it('hands on a file that cannot be read as empty, so its slot says so', async () => {
    const opened = await setup({ open: [path.join(folder, 'gone.png')] }).files.openImages(4)
    expect(opened.files).toEqual([{ name: 'gone.png', type: 'image/png', bytes: new Uint8Array() }])
  })

  it('reads no more than the page has room for, and says how many it left', async () => {
    const paths = ['1.png', '2.png', '3.png', '4.png', '5.png'].map((name) => path.join(folder, name))

    const opened = await setup({ open: paths }).files.openImages(2)

    expect(opened.files.map((file) => file.name)).toEqual(['1.png', '2.png'])
    expect(opened.leftOut).toBe(3)
  })

  it.each([0, -1, 2.5, 1000, '4', undefined])('refuses to open %s files', async (most) => {
    const { files, dialogs } = setup()
    await expect(files.openImages(most)).rejects.toThrow('Not a number of images')
    expect(dialogs.open).not.toHaveBeenCalled()
  })

  it('starts in the folder opened from last, apart from the one saved to', async () => {
    const { files, dialogs } = setup({ open: [path.join(folder, 'shots', 'a.png')] })
    await files.openImages(4)
    expect(dialogs.open).toHaveBeenLastCalledWith(folder)
    dialogs.open.mockResolvedValueOnce([])
    await files.openImages(4)
    await files.openImages(4)
    expect(dialogs.open).toHaveBeenLastCalledWith(path.join(folder, 'shots'))

    await files.saveImage('a.png', png)
    expect(dialogs.save).toHaveBeenLastCalledWith(path.join(folder, 'a.png'))
  })
})

describe('asking before the window closes', () => {
  it.each([true, false])('gives the answer: %s', async (close) => {
    await expect(setup({ close }).files.confirmClose()).resolves.toBe(close)
  })

  it('stays open, without asking twice, while a dialog is up', async () => {
    const { files, dialogs } = setup({ close: true })
    dialogs.save.mockReturnValueOnce(new Promise(() => {}))
    void files.saveImage('a.png', png)

    await expect(files.confirmClose()).resolves.toBe(false)
    expect(dialogs.confirmClose).not.toHaveBeenCalled()
  })
})

describe('saving a report', () => {
  const utf8 = (text: string) => new TextEncoder().encode(text)
  const report = () => [
    { name: 'report.md', bytes: utf8('# Save fails\n') },
    { name: 'expected.png', bytes: png },
    { name: 'console.log', bytes: utf8('boom') },
  ]

  it('makes the folder the dialog names, writes every file in it, and gives its name', async () => {
    const target = path.join(folder, 'my report')
    const { files, dialogs } = setup({ saveFolder: target })

    await expect(files.saveReport('report-2026-12-13-1042', report())).resolves.toEqual({ status: 'saved', name: 'my report' })

    expect(dialogs.saveFolder).toHaveBeenCalledExactlyOnceWith(path.join(folder, 'report-2026-12-13-1042'))
    expect((await readdir(target)).sort()).toEqual(['console.log', 'expected.png', 'report.md'])
    expect(await readFile(path.join(target, 'report.md'), 'utf8')).toBe('# Save fails\n')
    expect(new Uint8Array(await readFile(path.join(target, 'expected.png')))).toEqual(png)
  })

  it('writes nothing when the dialog is cancelled', async () => {
    await expect(setup().files.saveReport('report-1', report())).resolves.toEqual({ status: 'cancelled' })
    expect(await readdir(folder)).toEqual([])
  })

  it('writes into nothing that is already there', async () => {
    const target = path.join(folder, 'taken')
    await mkdir(target)
    await writeFile(path.join(target, 'report.md'), 'mine')
    const { files } = setup({ saveFolder: target })

    await expect(files.saveReport('report-1', report())).resolves.toEqual({
      status: 'failed',
      reason: 'There’s already something named taken there. Choose another name.',
    })
    expect(await readFile(path.join(target, 'report.md'), 'utf8')).toBe('mine')
  })

  it('takes away a folder it made but couldn’t fill, so the same name can be tried again', async () => {
    const target = path.join(folder, 'report-1')
    const { files } = setup({ saveFolder: target })
    // report.md is written, then a name longer than a file name can be fails.
    const failing = [report()[0], { name: `${'x'.repeat(300)}.log`, bytes: utf8('x') }]

    await expect(files.saveReport('report-1', failing)).resolves.toEqual({
      status: 'failed',
      reason: 'The report could not be saved there (ENAMETOOLONG)',
    })

    expect(await readdir(folder)).toEqual([])
    expect(files.isSaving()).toBe(false)
  })

  it('says why when the folder cannot be made', async () => {
    const { files } = setup({ saveFolder: path.join(folder, 'missing', 'report-1') })
    await expect(files.saveReport('report-1', report())).resolves.toEqual({
      status: 'failed',
      reason: 'The report could not be saved there (ENOENT)',
    })
  })

  it('offers the folder used last', async () => {
    const other = path.join(folder, 'other')
    await mkdir(other)
    const { files, dialogs } = setup({ saveFolder: path.join(other, 'one') })

    await files.saveReport('report-1', report())
    await files.saveReport('report-2', report())

    expect(dialogs.saveFolder).toHaveBeenLastCalledWith(path.join(other, 'report-2'))
  })

  it('counts as saving until every file is written, so closing waits for the whole report', async () => {
    const target = path.join(folder, 'big')
    const { files } = setup({ saveFolder: target })
    // Large enough to take a while to write.
    const big = Array.from({ length: 40 }, (_, i) => ({ name: `${i}.log`, bytes: new Uint8Array(1024 * 1024) }))

    const saved = files.saveReport('report-1', big)
    await vi.waitFor(() => expect(files.isSaving()).toBe(true), { interval: 1 })
    await files.finishSaving()

    expect(await readdir(target)).toHaveLength(40)
    await expect(saved).resolves.toEqual({ status: 'saved', name: 'big' })
    expect(files.isSaving()).toBe(false)
  })

  it('shows one dialog at a time', async () => {
    const { files, dialogs } = setup()
    let finish: (path: string | null) => void = () => {}
    dialogs.saveFolder.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))

    const first = files.saveReport('report-1', report())
    await expect(files.saveReport('report-2', report())).resolves.toEqual({ status: 'failed', reason: 'Another dialog is open' })
    finish(null)
    await first
    expect(dialogs.saveFolder).toHaveBeenCalledOnce()
  })

  const file = (name: unknown, bytes: unknown = png) => ({ name, bytes })
  it.each([
    ['a folder name that is a path', '../out', report()],
    ['a folder name that is the folder above', '..', report()],
    ['a folder name that is hidden', '.report', report()],
    ['a folder name that is not text', 7, report()],
    ['an empty folder name', '', report()],
    ['files that are not a list', 'report-1', 'files'],
    ['no files', 'report-1', []],
    ['a file name that is a path', 'report-1', [file('../../evil.sh')]],
    ['a file name with a slash', 'report-1', [file('a/b.log')]],
    ['a hidden file', 'report-1', [file('.zshrc')]],
    ['a file name that is not text', 'report-1', [file(5)]],
    ['bytes that are not bytes', 'report-1', [file('a.log', 'hello')]],
    ['two files whose names differ only in case', 'report-1', [file('a.log'), file('A.LOG')]],
    ['more files than a report holds', 'report-1', Array.from({ length: MOST_REPORT_FILES + 1 }, (_, i) => file(`${i}.log`))],
    ['something that is not a file', 'report-1', [null]],
  ])('refuses %s without asking', async (_, name, files) => {
    const { files: shell, dialogs } = setup({ saveFolder: path.join(folder, 'r') })

    await expect(shell.saveReport(name, files)).rejects.toThrow('Not a report to save')
    expect(dialogs.saveFolder).not.toHaveBeenCalled()
  })
})
