import type { Environment } from '@qa-evidence-toolkit/core'
import { desktopApp } from './desktopApp'

/**
 * Environment auto-fill for a report (suite handoff, section 7.2): the OS and browser this
 * machine can tell about itself. The app version, build and URL are the tested app's, which
 * only the person knows, so they're left to them.
 */

export interface EnvironmentClues {
  userAgent: string
  /** The browser's `platformVersion` client hint: the real OS version, where the user agent's is frozen. */
  platformVersion?: string
  /** The desktop app's OS version (`process.getSystemVersion()`). */
  systemVersion?: string
}

/** A version without its trailing `.0`s: `26.1.0` is `26.1`. */
const short = (version: string) => version.replace(/(?:\.0)+$/, '')

function osName(userAgent: string): string | undefined {
  if (/iPhone|iPad/.test(userAgent)) return 'iOS'
  if (/Mac OS X|Macintosh/.test(userAgent)) return 'macOS'
  if (/Android/.test(userAgent)) return 'Android'
  if (/Windows/.test(userAgent)) return 'Windows'
  if (/CrOS/.test(userAgent)) return 'ChromeOS'
  if (/Linux/.test(userAgent)) return 'Linux'
  return undefined
}

function osVersion(os: string, version: string | undefined): string | undefined {
  if (!version?.trim()) return undefined
  // Windows reports 13 or later for Windows 11, and 1 to 10 for Windows 10.
  // Windows 7 and 8 report 0.x.
  if (os === 'Windows') {
    const major = Number.parseInt(version, 10)
    return major >= 13 ? '11' : major >= 1 ? '10' : undefined
  }
  if (os === 'macOS') return short(version)
  return undefined
}

// In order: Edge and Opera also say Chrome, and Chrome also says Safari.
const BROWSERS: [name: string, pattern: RegExp][] = [
  ['Edge', /Edg\/(\d+)/],
  ['Opera', /OPR\/(\d+)/],
  ['Firefox', /Firefox\/(\d+)/],
  ['Chrome', /Chrome\/(\d+)/],
  ['Safari', /Version\/(\d+(?:\.\d+)?).*Safari\//],
]

function browserName(userAgent: string): string | undefined {
  for (const [name, pattern] of BROWSERS) {
    const version = pattern.exec(userAgent)?.[1]
    if (version) return `${name} ${version}`
  }
  return undefined
}

/** What the clues say about this machine. In the desktop app, the browser is left out: it's the app's own. */
export function describeEnvironment({ userAgent, platformVersion, systemVersion }: EnvironmentClues): Environment {
  const environment: Environment = {}
  const os = osName(userAgent)
  if (os) {
    // The desktop app's version is used for macOS only: on Windows it's the kernel's
    // (10.0.22631 on Windows 11), which the client hint's rule would misread.
    const version = osVersion(os, os === 'macOS' && systemVersion !== undefined ? systemVersion : platformVersion)
    environment.os = version ? `${os} ${version}` : os
  }
  const browser = systemVersion === undefined ? browserName(userAgent) : undefined
  if (browser) environment.browser = browser
  return environment
}

interface UserAgentData {
  getHighEntropyValues: (hints: string[]) => Promise<{ platformVersion?: string }>
}

/** The real OS version, from a browser that offers it; undefined when it doesn't or won't. */
async function platformVersion(): Promise<string | undefined> {
  const data = (navigator as Navigator & { userAgentData?: UserAgentData }).userAgentData
  if (!data) return undefined
  try {
    return (await data.getHighEntropyValues(['platformVersion'])).platformVersion
  } catch {
    return undefined
  }
}

/** This machine's OS, and in a browser the browser. */
export async function detectEnvironment(): Promise<Environment> {
  const systemVersion = desktopApp()?.systemVersion
  return describeEnvironment({
    userAgent: navigator.userAgent,
    systemVersion,
    // Wanted everywhere but the desktop app on macOS: on Windows its system version is the kernel's.
    platformVersion: await platformVersion(),
  })
}
