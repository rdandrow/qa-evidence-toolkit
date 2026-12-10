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

function setup({ save = null, open = [] }: { save?: string | null; open?: string[] } = {}) {
  const dialogs = {
    save: vi.fn<Dialogs['save']>(() => Promise.resolve(save)),
    open: vi.fn<Dialogs['open']>(() => Promise.resolve(open)),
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
    await expect(files.saveImage('b.png', png)).resolves.toEqual({ status: 'cancelled' })
    await expect(files.openImages()).resolves.toEqual([])
    finish(null)
    await first

    expect(dialogs.save).toHaveBeenCalledTimes(1)
    expect(dialogs.open).not.toHaveBeenCalled()
    await files.openImages()
    expect(dialogs.open).toHaveBeenCalledTimes(1)
  })
})

describe('opening images', () => {
  it('reads each chosen file, with its name and type', async () => {
    const paths = ['b.png', 'a.JPG'].map((name) => path.join(folder, name))
    await Promise.all(paths.map((file) => writeFile(file, png)))

    const opened = await setup({ open: paths }).files.openImages()

    expect(opened).toEqual([
      { name: 'b.png', type: 'image/png', bytes: png },
      { name: 'a.JPG', type: 'image/jpeg', bytes: png },
    ])
  })

  it('hands on a file that cannot be read as empty, so its slot says so', async () => {
    const opened = await setup({ open: [path.join(folder, 'gone.png')] }).files.openImages()
    expect(opened).toEqual([{ name: 'gone.png', type: 'image/png', bytes: new Uint8Array() }])
  })
})
