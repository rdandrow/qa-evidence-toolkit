import { redactFinding, type FieldMatch, type Finding, type RedactedFinding } from '@qa-evidence-toolkit/core'

/**
 * The redaction review (suite handoff, section 4, "What Report keeps unredacted"): everything a
 * rule finds is redacted by default; the person can keep a value for this report, kept
 * everywhere in it, and an "Always keep" list saved in the app keeps test accounts, a staging
 * server's address or a test phone number in every report. Credentials can be kept for one
 * report, never saved to the list.
 */

/** The saved "Always keep" list: exact values, and email domains (`example.test`). Plain data. */
export interface KeepList {
  values: string[]
  domains: string[]
}

export const EMPTY_KEEP_LIST: KeepList = { values: [], domains: [] }

/** What the person chose: the values kept for this report, and the saved list. */
export interface ReportChoices {
  kept: readonly string[]
  list: KeepList
}

export const NO_CHOICES: ReportChoices = { kept: [], list: EMPTY_KEEP_LIST }

/**
 * The rules whose values may go on the saved list: the ones a test account, a server or a test
 * phone is found by. Everything else is a credential (keys, tokens, JWTs, cookies, Authorization,
 * URL passwords), or a person's own `deny` text, and is kept for one report at most.
 */
const SAVEABLE_RULES: ReadonlySet<string> = new Set(['email', 'ipv4', 'ipv6', 'phone'])

export const canSave = (ruleId: string): boolean => SAVEABLE_RULES.has(ruleId)

/** The domain of an email address, in lower case, or null for anything else. */
export function emailDomain(value: string): string | null {
  const at = value.lastIndexOf('@')
  return at > 0 && at < value.length - 1 ? value.slice(at + 1).toLowerCase() : null
}

/**
 * How the review shows a credential until it's asked to show it whole: enough to recognize it,
 * not enough to copy it off a shared screen.
 */
export function shortened(value: string): string {
  return value.length >= 24 ? `${value.slice(0, 6)}…${value.slice(-4)}` : `${value.slice(0, 2)}…`
}

export interface ReviewItem {
  /** The text a rule found. Shown on screen, never in the report unless it's kept. */
  value: string
  /** The rule that found it first. */
  ruleId: string
  /** How many times it was found. */
  count: number
  /** Redacted; kept for this report; or kept by the saved list. */
  state: 'redacted' | 'kept' | 'listed'
  /** Whether it may go on the saved list: every rule that found it is one that may. */
  saveable: boolean
  /** What it was replaced with, while it's redacted. */
  placeholder?: string
  /** The entry on the saved list that keeps it: the value itself, or the domain as it was saved. */
  listedBy?: { value: string } | { domain: string }
}

export interface RedactedReport {
  finding: RedactedFinding
  /** The matches the report was redacted by. */
  matches: FieldMatch[]
  /** Every value found, redacted or kept, once each, in the order the report shows them. */
  items: ReviewItem[]
}

/** The entry on the saved list that keeps `value`, found by the rules in `rules`, if one does. */
function listEntry(value: string, rules: ReadonlySet<string>, list: KeepList): ReviewItem['listedBy'] {
  if (![...rules].every(canSave)) return undefined
  if (list.values.includes(value)) return { value }
  const domain = rules.size === 1 && rules.has('email') ? emailDomain(value) : null
  const saved = domain === null ? undefined : list.domains.find((entry) => entry.toLowerCase() === domain)
  return saved === undefined ? undefined : { domain: saved }
}

const RULE_NAMES: Record<string, string> = {
  email: 'Email',
  ipv4: 'IP address',
  ipv6: 'IP address',
  phone: 'Phone',
  jwt: 'JWT',
  'bearer-token': 'Bearer token',
  authorization: 'Authorization',
  cookie: 'Cookie',
  'url-token': 'Token in a URL',
  'url-password': 'Password in a URL',
  'slack-webhook': 'Webhook',
  custom: 'Custom',
}

/** What a rule finds, in words, for the review. */
export function ruleName(ruleId: string): string {
  return RULE_NAMES[ruleId] ?? (ruleId.endsWith('-key') ? 'Key' : 'Token')
}

/**
 * The report redacted as the person chose. Found first with nothing kept, so the review can list
 * what's kept too; then redacted again with the kept values left alone (`redactFinding`'s
 * `allow`, exact values only, so a list entry can't reach past the rules it's for).
 */
export function redactReport(draft: Finding, { kept, list }: ReportChoices): RedactedReport {
  const found = redactFinding(draft)

  const rulesOf = new Map<string, Set<string>>()
  for (const match of found.matches) {
    const rules = rulesOf.get(match.value) ?? new Set<string>()
    rules.add(match.ruleId)
    rulesOf.set(match.value, rules)
  }
  const entries = new Map<string, NonNullable<ReviewItem['listedBy']>>()
  for (const [value, rules] of rulesOf) {
    const entry = listEntry(value, rules, list)
    if (entry) entries.set(value, entry)
  }
  const listed = new Set(entries.keys())
  const keptHere = new Set(kept.filter((value) => rulesOf.has(value) && !listed.has(value)))

  const allow = [...listed, ...keptHere]
  const { finding, matches } = allow.length === 0 ? found : redactFinding(draft, { allow })

  const placeholders = new Map<string, string>()
  for (const match of matches) if (!placeholders.has(match.value)) placeholders.set(match.value, match.placeholder)

  const counts = new Map<string, number>()
  for (const match of found.matches) counts.set(match.value, (counts.get(match.value) ?? 0) + 1)

  const items = new Map<string, ReviewItem>()
  // A value only the second reading found (something kept had hidden it) is listed after the rest.
  for (const match of [...found.matches, ...matches]) {
    if (items.has(match.value)) continue
    const rules = rulesOf.get(match.value) ?? new Set([match.ruleId])
    items.set(match.value, {
      value: match.value,
      ruleId: match.ruleId,
      count: counts.get(match.value) ?? 1,
      state: listed.has(match.value) ? 'listed' : keptHere.has(match.value) ? 'kept' : 'redacted',
      saveable: [...rules].every(canSave),
      placeholder: placeholders.get(match.value),
      listedBy: entries.get(match.value),
    })
  }
  return { finding, matches, items: [...items.values()] }
}
