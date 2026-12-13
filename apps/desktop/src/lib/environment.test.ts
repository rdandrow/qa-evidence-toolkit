import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDesktopApp } from '../test/fakeDesktopApp'
import { describeEnvironment, detectEnvironment } from './environment'

const CHROME_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36'
const EDGE_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36 Edg/145.0.3800.97'
const FIREFOX_LINUX = 'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0'
const SAFARI_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15'
const ELECTRON_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) qa-evidence-toolkit/0.0.0 Chrome/142.0.0.0 Electron/45.6.1 Safari/537.36'

describe('describeEnvironment', () => {
  it('names the browser and its major version', () => {
    expect(describeEnvironment({ userAgent: CHROME_MAC }).browser).toBe('Chrome 145')
    expect(describeEnvironment({ userAgent: EDGE_WINDOWS }).browser).toBe('Edge 145')
    expect(describeEnvironment({ userAgent: FIREFOX_LINUX }).browser).toBe('Firefox 146')
    expect(describeEnvironment({ userAgent: SAFARI_MAC }).browser).toBe('Safari 26.1')
  })

  it("takes the Mac's version from the platform version, since the user agent's is frozen at 10.15.7", () => {
    expect(describeEnvironment({ userAgent: CHROME_MAC, platformVersion: '26.1.0' }).os).toBe('macOS 26.1')
    expect(describeEnvironment({ userAgent: CHROME_MAC }).os).toBe('macOS')
  })

  it('tells Windows 11 from 10 by the platform version', () => {
    expect(describeEnvironment({ userAgent: EDGE_WINDOWS, platformVersion: '19.0.0' }).os).toBe('Windows 11')
    expect(describeEnvironment({ userAgent: EDGE_WINDOWS, platformVersion: '10.0.0' }).os).toBe('Windows 10')
    expect(describeEnvironment({ userAgent: EDGE_WINDOWS }).os).toBe('Windows')
    expect(describeEnvironment({ userAgent: FIREFOX_LINUX }).os).toBe('Linux')
  })

  it('gives no Windows version for a client hint below 1 (Windows 7 and 8)', () => {
    expect(describeEnvironment({ userAgent: EDGE_WINDOWS, platformVersion: '0.3.0' }).os).toBe('Windows')
  })

  it("uses the desktop app's system version for macOS only, whose format it knows", () => {
    expect(describeEnvironment({ userAgent: EDGE_WINDOWS, systemVersion: '10.0.22631' }).os).toBe('Windows')
  })

  it("leaves the browser out in the desktop app, whose own browser isn't the one being tested", () => {
    expect(describeEnvironment({ userAgent: ELECTRON_MAC, systemVersion: '26.1.0' })).toEqual({ os: 'macOS 26.1' })
  })

  it('leaves out what it cannot tell', () => {
    expect(describeEnvironment({ userAgent: 'curl/8.0' })).toEqual({})
  })
})

describe('detectEnvironment', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("asks the browser for the platform version when it can", async () => {
    vi.stubGlobal('navigator', {
      userAgent: CHROME_MAC,
      userAgentData: { getHighEntropyValues: () => Promise.resolve({ platformVersion: '26.1.0' }) },
    })

    expect(await detectEnvironment()).toEqual({ os: 'macOS 26.1', browser: 'Chrome 145' })
  })

  it("still answers when the browser refuses or doesn't know the platform version", async () => {
    vi.stubGlobal('navigator', {
      userAgent: CHROME_MAC,
      userAgentData: { getHighEntropyValues: () => Promise.reject(new Error('NotAllowedError')) },
    })
    expect(await detectEnvironment()).toEqual({ os: 'macOS', browser: 'Chrome 145' })

    vi.stubGlobal('navigator', { userAgent: SAFARI_MAC })
    expect(await detectEnvironment()).toEqual({ os: 'macOS', browser: 'Safari 26.1' })
  })

  it('asks for the platform version in the desktop app on Windows, where the system version is the kernel’s', async () => {
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Electron/45.6.1 Safari/537.36',
      userAgentData: { getHighEntropyValues: () => Promise.resolve({ platformVersion: '19.0.0' }) },
    })
    const app = fakeDesktopApp()
    Object.assign(window.desktopApp!, { systemVersion: '10.0.22631' })
    void app

    expect(await detectEnvironment()).toEqual({ os: 'Windows 11' })
  })

  it("uses the desktop app's system version", async () => {
    vi.stubGlobal('navigator', { userAgent: ELECTRON_MAC })
    fakeDesktopApp()

    expect(await detectEnvironment()).toEqual({ os: 'macOS 26.1' })
  })
})
