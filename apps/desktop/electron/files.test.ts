// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFiles, type Dialogs } from './files'

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'compare-files-'))
})
afterEach(() => rm(folder, { recursive: true }))

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])

function setup({ save = null, open = [], close = false }: { save?: string | null; open?: string[]; close?: boolean } = {}) {
  const dialogs = {
    save: vi.fn<Dialogs['save']>(() => Promise.resolve(save)),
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
