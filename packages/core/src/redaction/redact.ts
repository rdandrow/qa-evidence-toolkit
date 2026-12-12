/**
 * The redaction engine (suite handoff, section 8): deterministic, text only. It returns the
 * redacted text and every match, so the Report preview can show each one.
 *
 * Redaction reduces risk; it can't promise that nothing sensitive remains, and it can't see
 * text inside a screenshot. Whoever shares the output should still read it.
 */

import type { RedactionRecord } from '../finding.ts'
import { BUILT_IN_RULES, type RedactionRule } from './rules.ts'

export interface RedactionMatch {
  ruleId: string
  /** Where the secret was in the original text: `text.slice(start, end) === value`. */
  start: number
  end: number
  value: string
  /** What replaced it, e.g. `[REDACTED:email-1]`. The same value always gets the same one. */
  placeholder: string
}

export interface RedactionResult {
  text: string
  /** In order of position. */
  matches: RedactionMatch[]
}

export interface RedactOptions {
  /**
   * Values to leave alone, even when a rule (or `deny`) finds them. A string must equal the
   * value; a pattern is tested against it (anchor it to require the whole value).
   */
  allow?: ReadonlyArray<string | RegExp>
  /** More text to redact, labelled `custom`. A string is matched literally. */
  deny?: ReadonlyArray<string | RegExp>
}

/** The id of the rule built from `deny`. */
export const CUSTOM_RULE_ID = 'custom'

// What `redact` writes. Text between placeholders is matched on its own, so a second pass
// never finds a placeholder, and redacting twice gives the same result as once.
const PLACEHOLDER = /\[REDACTED:([a-z0-9-]{1,64})-(\d{1,9})\]/g

interface Candidate {
  ruleId: string
  start: number
  end: number
  priority: number
}

export function redact(text: string, options: RedactOptions = {}): RedactionResult {
  const rules = [...BUILT_IN_RULES, ...denyRules(options.deny ?? [])]
  const allowed = allowTest(options.allow ?? [])

  const candidates: Candidate[] = []
  for (const [from, to] of gapsBetweenPlaceholders(text)) {
    const segment = text.slice(from, to)
    rules.forEach((rule, priority) => {
      for (const match of segment.matchAll(rule.pattern)) {
        const [start, end] = secretRange(match)
        if (start === end) continue
        const value = segment.slice(start, end)
        if (rule.accept && !rule.accept(value)) continue
        if (allowed(value)) continue
        candidates.push({ ruleId: rule.id, start: from + start, end: from + end, priority })
      }
    })
  }

  const numbers = new Numbering(text)
  const matches = merge(candidates).map(({ ruleId, start, end }): RedactionMatch => {
    const value = text.slice(start, end)
    return { ruleId, start, end, value, placeholder: numbers.placeholder(ruleId, value) }
  })

  let out = ''
  let at = 0
  for (const m of matches) {
    out += text.slice(at, m.start) + m.placeholder
    at = m.end
  }
  return { text: out + text.slice(at), matches }
}

/** The saved summary for a `Finding`: how many matches each rule had, in order of first match. */
export function summarizeRedactions(matches: readonly RedactionMatch[]): RedactionRecord[] {
  const counts = new Map<string, number>()
  for (const m of matches) counts.set(m.ruleId, (counts.get(m.ruleId) ?? 0) + 1)
  return [...counts].map(([ruleId, count]) => ({ ruleId, count }))
}

function denyRules(deny: ReadonlyArray<string | RegExp>): RedactionRule[] {
  // An empty entry, or a pattern that matches nothing but the empty string, finds nothing:
  // `redact` skips empty matches.
  return deny.map((entry) => ({
    id: CUSTOM_RULE_ID,
    pattern:
      typeof entry === 'string'
        ? new RegExp(entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gd')
        : new RegExp(entry.source, withFlags(entry.flags, 'gd', 'y')),
  }))
}

function allowTest(allow: ReadonlyArray<string | RegExp>): (value: string) => boolean {
  const exact = new Set(allow.filter((entry) => typeof entry === 'string'))
  // Copies without `g` or `y`, so `test` keeps no position between values.
  const patterns = allow
    .filter((entry) => entry instanceof RegExp)
    .map((entry) => new RegExp(entry.source, withFlags(entry.flags, '', 'gy')))
  return (value) => exact.has(value) || patterns.some((pattern) => pattern.test(value))
}

function withFlags(flags: string, add: string, remove: string): string {
  return [...new Set(flags + add)].filter((flag) => !remove.includes(flag)).join('')
}

function gapsBetweenPlaceholders(text: string): Array<[number, number]> {
  const gaps: Array<[number, number]> = []
  let at = 0
  for (const match of text.matchAll(PLACEHOLDER)) {
    gaps.push([at, match.index])
    at = match.index + match[0].length
  }
  gaps.push([at, text.length])
  return gaps.filter(([from, to]) => to > from)
}

function secretRange(match: RegExpExecArray): [number, number] {
  const groups = match.indices?.groups ?? {}
  for (const [name, range] of Object.entries(groups)) {
    if (name.startsWith('secret') && range) return range
  }
  return [match.index, match.index + match[0].length]
}

/**
 * One match per stretch of text. Sorted by start, then the longer first, then rule priority:
 * a match inside another is dropped, and one that partly overlaps extends it, so everything
 * any rule found is covered. The first match of a stretch names it.
 */
function merge(candidates: Candidate[]): Candidate[] {
  const sorted = candidates.toSorted(
    (a, b) => a.start - b.start || b.end - a.end || a.priority - b.priority,
  )
  const merged: Candidate[] = []
  for (const c of sorted) {
    const last = merged.at(-1)
    if (last && c.start < last.end) last.end = Math.max(last.end, c.end)
    else merged.push({ ...c })
  }
  return merged
}

/** Numbers each rule's values from 1 in order, skipping numbers already in the text. */
class Numbering {
  private readonly taken = new Map<string, Set<number>>()
  private readonly given = new Map<string, Map<string, number>>()

  constructor(text: string) {
    for (const [, label, n] of text.matchAll(PLACEHOLDER)) this.takenFor(label).add(Number(n))
  }

  placeholder(ruleId: string, value: string): string {
    let values = this.given.get(ruleId)
    if (!values) this.given.set(ruleId, (values = new Map()))
    let n = values.get(value)
    if (n === undefined) {
      const taken = this.takenFor(ruleId)
      n = 1
      while (taken.has(n)) n++
      taken.add(n)
      values.set(value, n)
    }
    return `[REDACTED:${ruleId}-${n}]`
  }

  private takenFor(label: string): Set<number> {
    let set = this.taken.get(label)
    if (!set) this.taken.set(label, (set = new Set()))
    return set
  }
}
