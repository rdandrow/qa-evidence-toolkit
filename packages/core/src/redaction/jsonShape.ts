/**
 * Redacting JSON so that it's still JSON afterwards (a HAR in a report). The rules read the text
 * as it's written, so a key and its value are read together (`"Authorization": "Token …"`), but
 * what they find is cut down to what can be replaced without breaking the file:
 *
 * - the inside of a string, never a quote or the punctuation between strings;
 * - never half of an escape. A match that starts or ends inside a short one (`\"`, `\t`) leaves
 *   it out: the rules read its letter as text, which it isn't, and a token before `\"` ends
 *   there as it does before a quote in plain text. One inside a `A` takes all of it: that
 *   is a character of the value (`Alice@example.test` is Alice's address);
 * - a number (or `true`, `false`, `null`) a rule finds, whole, written as a string.
 *
 * Read as plain text, a token that ended at `\"` took the backslash and left a bare quote, and
 * the file no longer opened.
 */

import type { TextShape } from './redact.ts'

type Range = readonly [number, number]

/** The index of the first range that ends after `at`, in sorted, separate ranges. */
function firstEndingAfter(ranges: readonly Range[], at: number): number {
  let lo = 0
  let hi = ranges.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (ranges[mid][1] <= at) lo = mid + 1
    else hi = mid
  }
  return lo
}

// A file may start with a byte-order mark, which JSON itself doesn't allow.
const BOM = '﻿'

// Outside a string, anything that isn't space or punctuation is part of a number or a literal.
const inScalar = (char: string | undefined) => char !== undefined && !/[\s,:[\]{}"]/.test(char)

/** How `text` may be cut and read when it's JSON; null when it isn't. */
export function jsonShape(text: string): TextShape | null {
  try {
    JSON.parse(text.startsWith(BOM) ? text.slice(1) : text)
  } catch {
    return null
  }

  // The inside of every string (keys too), and every escape in one. In JSON a quote outside a
  // string opens one, and inside one only an escaped quote isn't its end.
  const strings: Range[] = []
  const escapes: Range[] = []
  for (let i = text.indexOf('"'); i !== -1; i = text.indexOf('"', i)) {
    const start = ++i
    while (text[i] !== '"') {
      if (text[i] !== '\\') {
        i++
        continue
      }
      const length = text[i + 1] === 'u' ? 6 : 2
      escapes.push([i, i + length])
      i += length
    }
    strings.push([start, i])
    i++
  }

  /** [from, to) inside one string, with its ends moved off any escape they fall inside. */
  function inString(from: number, to: number): Range {
    const first = escapes[firstEndingAfter(escapes, from)]
    if (first && first[0] < from) from = first[1] - first[0] > 2 ? first[0] : first[1]
    const last = escapes[firstEndingAfter(escapes, to)]
    if (last && last[0] < to && to < last[1]) to = last[1] - last[0] > 2 ? last[1] : last[0]
    return [from, to]
  }

  /** The numbers and literals [from, to) touches, each whole. Both ends are outside any string. */
  function scalars(from: number, to: number): Range[] {
    while (inScalar(text[from - 1])) from--
    while (inScalar(text[to])) to++
    const found: Range[] = []
    for (let i = from; i < to; i++) {
      if (!inScalar(text[i])) continue
      const start = i
      while (i < to && inScalar(text[i])) i++
      found.push([start, i])
    }
    return found
  }

  /** The string `at` is inside, if it's inside one. */
  function stringAt(at: number): Range | undefined {
    const string = strings[firstEndingAfter(strings, at)]
    return string && string[0] <= at ? string : undefined
  }

  return {
    within(start, end) {
      const pieces: Range[] = []
      let at = start
      while (at < end) {
        // The first string that ends after `at`: `at` is inside it, or in the gap before it.
        const next = strings[firstEndingAfter(strings, at)]
        if (next && next[0] <= at) {
          const [from, to] = inString(at, Math.min(end, next[1]))
          if (from < to) pieces.push([from, to])
          at = next[1] + 1
        } else {
          // Up to the quote that opens the next string, or the end of the text.
          const gapEnd = next ? next[0] - 1 : text.length
          if (at < gapEnd) pieces.push(...scalars(at, Math.min(end, gapEnd)))
          at = next ? next[0] : end
        }
      }
      return pieces
    },
    // A piece holds whole escapes only, so it reads as a string of its own.
    read: (written) => (written.includes('\\') ? (JSON.parse(`"${written}"`) as string) : written),
    write: (start, placeholder) => (stringAt(start) ? placeholder : `"${placeholder}"`),
  }
}
