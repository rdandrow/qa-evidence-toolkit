/**
 * Redacting JSON so that it's still JSON afterwards (a HAR in a report). The rules read the text
 * as it's written, so a key and its value are read together (`"Authorization": "Token …"`), but
 * what they find is cut down to what can be replaced without breaking the file: the inside of a
 * string, never a quote or the punctuation between strings, and never half of an escape: a
 * match that starts or ends inside one takes all of it (`\u0041lice@example.test` is Alice's
 * address). Read as plain text, a token that ended at `\"` took the backslash and left a bare
 * quote, and the file no longer opened.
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

/** How `text` may be cut and read when it's JSON; null when it isn't. */
export function jsonShape(text: string): TextShape | null {
  try {
    JSON.parse(text)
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

  return {
    within(start, end) {
      const pieces: Range[] = []
      for (let s = firstEndingAfter(strings, start); s < strings.length && strings[s][0] < end; s++) {
        let from = Math.max(start, strings[s][0])
        let to = Math.min(end, strings[s][1])
        // An end inside an escape moves out to take all of it: the escape is one character of
        // what the string says, and it lies inside the string, so the piece still does.
        const first = escapes[firstEndingAfter(escapes, from)]
        if (first && first[0] < from) from = first[0]
        const last = escapes[firstEndingAfter(escapes, to)]
        if (last && last[0] < to) to = last[1]
        if (from < to) pieces.push([from, to])
      }
      return pieces
    },
    // A piece holds whole escapes only, so it reads as a string of its own.
    read: (written) => (written.includes('\\') ? (JSON.parse(`"${written}"`) as string) : written),
  }
}
