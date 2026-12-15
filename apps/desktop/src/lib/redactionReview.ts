import { redactFinding, type FieldMatch, type Finding, type RedactedFinding } from '@qa-evidence-toolkit/core'

/**
 * The redaction review (suite handoff, section 4, "What Report keeps unredacted"): everything a
 * rule finds is redacted by default; the person can keep a value for this report, kept
 * everywhere in it, and a safe list saved in the app keeps test accounts, a staging
 * server's address or a test phone number in every report. Credentials can be kept for one
 * report, never saved to the list.
 */

/** The saved safe list ("Always keep" in the plan): exact values, and email domains (`example.test`). Plain data. */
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

/** The domain of an email address (its `@` written or percent-encoded), in lower case, or null. */
export function emailDomain(value: string): string | null {
  const domain = /.(?:@|%40)([^@%]+)$/i.exec(value)?.[1]
  return domain ? domain.toLowerCase() : null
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
 * At most this many readings. Each one after the first is because keeping a value let a smaller
 * one inside it be found (an email inside a Cookie header); real reports need two or three.
 */
const MAX_READINGS = 8

/**
 * The report redacted as the person chose. Found first with nothing kept, so the review can list
 * what's kept too; then redacted again with the kept values left alone (`redactFinding`'s
 * `allow`, exact values only, so a list entry can't reach past the rules it's for). Keeping a
 * value can let a smaller one inside it be found, which may itself be kept: the reading repeats
 * until what's kept stops changing.
 */
export function redactReport(
  draft: Finding,
  { kept, list }: ReportChoices,
  maxReadings = MAX_READINGS,
): RedactedReport {
  const found = redactFinding(draft)

  // Every value any reading found, the rules that found it, and how often in the first reading
  // that found it, in the order they were first found.
  const rulesOf = new Map<string, Set<string>>()
  const counts = new Map<string, number>()
  const firstMatch = new Map<string, FieldMatch>()
  function record(matches: readonly FieldMatch[]) {
    const fresh = new Set<string>()
    for (const match of matches) {
      if (!rulesOf.has(match.value)) {
        rulesOf.set(match.value, new Set())
        firstMatch.set(match.value, match)
        fresh.add(match.value)
      }
      rulesOf.get(match.value)?.add(match.ruleId)
      if (fresh.has(match.value)) counts.set(match.value, (counts.get(match.value) ?? 0) + 1)
    }
  }

  const entries = new Map<string, NonNullable<ReviewItem['listedBy']>>()
  function allowed(): string[] {
    entries.clear()
    for (const [value, rules] of rulesOf) {
      const entry = listEntry(value, rules, list)
      if (entry) entries.set(value, entry)
    }
    return [...entries.keys(), ...kept.filter((value) => rulesOf.has(value) && !entries.has(value))]
  }

  // `result` is always the reading made with `used`: what the review calls kept is exactly
  // what the report was last redacted with, even when the readings run out.
  record(found.matches)
  let result = found
  let used = new Set<string>()
  for (let reading = 1; reading < maxReadings; reading++) {
    const next = new Set(allowed())
    if (next.size === used.size && [...next].every((value) => used.has(value))) break
    used = next
    result = redactFinding(draft, { allow: [...used] })
    record(result.matches)
  }
  allowed()
  const { finding, matches } = result

  const placeholders = new Map<string, string>()
  for (const match of matches) if (!placeholders.has(match.value)) placeholders.set(match.value, match.placeholder)

  const items = [...firstMatch.values()].map(
    (match): ReviewItem => ({
      value: match.value,
      ruleId: match.ruleId,
      count: counts.get(match.value) ?? 1,
      state: !used.has(match.value) ? 'redacted' : entries.has(match.value) ? 'listed' : 'kept',
      saveable: [...(rulesOf.get(match.value) ?? [])].every(canSave),
      placeholder: placeholders.get(match.value),
      listedBy: used.has(match.value) ? entries.get(match.value) : undefined,
    }),
  )
  return { finding, matches, items }
}
