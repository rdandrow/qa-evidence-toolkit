import type { ParsedReport, ParseResult } from '../report.ts'

/** Thrown inside a parser for input it refuses; `parseResult` turns it into a result. */
export class ParseError extends Error {}

/** Runs a parser, giving what it refuses as a result. Anything else it throws is a bug, and goes on. */
export function parseResult(parse: () => ParsedReport): ParseResult {
  try {
    return { ok: true, report: parse() }
  } catch (error) {
    if (error instanceof ParseError) return { ok: false, error: error.message }
    throw error
  }
}

/** Far deeper than any real report nests its suites, and far shallower than the call stack. */
const MAX_DEPTH = 200

/** For a reader that calls itself: refuses a file nested deeply enough to overflow the stack. */
export function checkDepth(depth: number): void {
  if (depth > MAX_DEPTH) throw new ParseError(`suites are nested too deeply (more than ${MAX_DEPTH})`)
}

const DATE_TIME = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?$/i

/**
 * An ISO 8601 time, or undefined for text that isn't one (`new Date` alone reads "run 1" as a
 * year). A time with no zone is read as UTC, so the result doesn't depend on this machine's.
 */
export function isoTime(text: string): string | undefined {
  const match = DATE_TIME.exec(text.trim())
  if (!match) return undefined
  // `Date` reads February 30 as March 2. (24:00:00 is the next day's start, and stays.)
  const day = new Date(`${match[1]}T00:00:00Z`)
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== match[1]) return undefined
  const time = new Date(`${match[1]}T${match[2]}${match[3] ?? 'Z'}`)
  return Number.isNaN(time.getTime()) ? undefined : time.toISOString()
}
