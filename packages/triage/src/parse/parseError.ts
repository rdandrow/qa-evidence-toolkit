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

/** An ISO 8601 time, or undefined for text that isn't a date. A time with no zone is read as UTC. */
export function isoTime(text: string): string | undefined {
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)
  const time = new Date(/T\d/.test(text) && !hasZone ? `${text}Z` : text)
  return Number.isNaN(time.getTime()) ? undefined : time.toISOString()
}
