// @vitest-environment node
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { APP_URL, appFile } from './appFiles'

const root = path.resolve('/built/app')

describe('appFile', () => {
  it('finds a file of the app', () => {
    expect(appFile(root, 'app://compare/assets/index-1a2b.js')).toBe(path.join(root, 'assets/index-1a2b.js'))
  })

  it('serves the page itself at its address', () => {
    expect(appFile(root, APP_URL)).toBe(path.join(root, 'index.html'))
  })

  it('ignores a query and a hash, and decodes the path', () => {
    expect(appFile(root, 'app://compare/a%20b.svg?v=1#x')).toBe(path.join(root, 'a b.svg'))
  })

  it.each([
    ['dots', 'app://compare/../secret.txt'],
    ['encoded dots', 'app://compare/%2e%2e/secret.txt'],
    ['an encoded slash', 'app://compare/..%2fsecret.txt'],
    ['an encoded slash further in', 'app://compare/assets/..%2f..%2fsecret.txt'],
    ['a second slash', 'app://compare//etc/passwd'],
    ['an encoded absolute path', 'app://compare/%2fetc%2fpasswd'],
  ])('never leaves the app folder: %s', (_, url) => {
    const file = appFile(root, url)
    expect(file === null || file.startsWith(root + path.sep)).toBe(true)
  })

  it.each([
    ['another host', 'app://other/index.html'],
    ['another scheme', 'file:///built/app/index.html'],
    ['a sibling folder with the same start', 'app://compare/..%2fapp-secrets%2fkey'],
    ['a broken escape', 'app://compare/%E0%A4%A'],
    ['a null byte', 'app://compare/index.html%00.png'],
    ['no address at all', 'nonsense'],
  ])('has nothing for %s', (_, url) => {
    expect(appFile(root, url)).toBeNull()
  })
})
