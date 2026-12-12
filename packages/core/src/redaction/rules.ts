/**
 * The built-in detection rules (suite handoff, section 8). Each rule is one regular expression.
 *
 * Guarding against slow patterns, because logs are large:
 * - every quantifier has an upper bound;
 * - a token rule starts with a lookbehind on its own characters, so it can start only at the
 *   beginning of a run, never at each character inside one. Every rule is tested against
 *   100,000-character hostile input in `redact.test.ts`.
 *
 * Vendor rules key on the documented prefix and accept a wide range of lengths: the vendors
 * document prefixes, but rarely the length or alphabet of what follows, and those change
 * (GitHub's installation tokens grew to about 520 characters in 2026).
 *
 * A rule may capture the secret in a named group starting with `secret` (for instance, an
 * Authorization header keeps its name and scheme); otherwise the whole match is the secret.
 */

export interface RedactionRule {
  /** Kebab-case; the label in `[REDACTED:<id>-1]`. */
  id: string
  /** Must have the `g` and `d` flags. */
  pattern: RegExp
  /** A further check on the secret, for what a pattern can't express cheaply. */
  accept?: (value: string) => boolean
}

const BOUNDARY = String.raw`(?<![\w-])`
const END = String.raw`(?![\w-])`

function ipv4IsRedacted(value: string): boolean {
  const octets = value.split('.').map(Number)
  if (octets.some((octet) => octet > 255)) return false
  // Loopback and the unspecified address reveal nothing (owner, 2026-12-12).
  return octets[0] !== 127 && value !== '0.0.0.0'
}

function ipv6IsRedacted(value: string): boolean {
  const groups = value.split(':').filter(Boolean)
  // Two groups and a digit at least, so `std::abs` or `abc::def` isn't an address. All-zero
  // apart from a last 0 or 1 is the unspecified or loopback address, written out.
  if (groups.length < 2 || !/\d/.test(value)) return false
  return !(groups.slice(0, -1).every((g) => /^0+$/.test(g)) && /^0*[01]$/.test(groups.at(-1) ?? ''))
}

function digitCount(value: string): number {
  return value.replace(/\D/g, '').length
}

const HEADER_SCHEMES = 'Bearer|Basic|Digest|Token|Negotiate|NTLM|ApiKey|AWS4-HMAC-SHA256'
// A header value: up to a closing quote, or to the end of the line. A scheme on its own isn't
// one: after redaction, `Authorization: Basic ` is followed by a placeholder.
const HEADER_VALUE = String.raw`(?:(?:${HEADER_SCHEMES})\s{1,10})?(?!(?:${HEADER_SCHEMES})(?:\s|$))(?<secret>[^\s"'][^"'\r\n]{0,8191})(?<!\s)`

const QUERY_NAMES = [
  'access_token', 'refresh_token', 'id_token', 'token', 'auth', 'code', 'api_key', 'apikey', 'key',
  'secret', 'client_secret', 'password', 'passwd', 'pwd', 'sig', 'signature', 'session',
  'sessionid', 'session_id', 'jsessionid', 'sid', 'x-amz-signature', 'x-amz-credential',
  'x-amz-security-token',
].join('|')

const H = '[0-9A-Fa-f]{1,4}'

/** In priority order: when two rules find the same text, the earlier one names it. */
export const BUILT_IN_RULES: readonly RedactionRule[] = [
  {
    id: 'anthropic-key',
    pattern: new RegExp(String.raw`${BOUNDARY}sk-ant-[A-Za-z0-9_-]{20,1024}${END}`, 'gd'),
  },
  {
    id: 'openai-key',
    pattern: new RegExp(String.raw`${BOUNDARY}sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,1024}${END}`, 'gd'),
  },
  {
    id: 'aws-access-key',
    pattern: new RegExp(String.raw`(?<![A-Za-z0-9])(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16,124}(?![A-Za-z0-9])`, 'gd'),
  },
  {
    // `ghs_` installation tokens now hold a JWT, so dots are allowed, but not as the last
    // character: a token at the end of a sentence keeps its full stop.
    id: 'github-token',
    pattern: new RegExp(
      String.raw`${BOUNDARY}(?:gh[pousr]_[A-Za-z0-9_.-]{29,1023}[A-Za-z0-9_]|github_pat_[A-Za-z0-9_]{30,1024})(?![\w-])`,
      'gd',
    ),
  },
  {
    // Publishable keys (`pk_`) are left alone: Stripe documents them as safe to expose.
    id: 'stripe-key',
    pattern: new RegExp(String.raw`${BOUNDARY}(?:sk|rk)_(?:org_)?(?:live|test)_[A-Za-z0-9]{10,255}${END}`, 'gd'),
  },
  {
    id: 'slack-token',
    pattern: new RegExp(
      String.raw`(?<![\w.-])(?:xoxe\.)?(?:xox[abprse]|xapp)-[A-Za-z0-9-]{9,511}[A-Za-z0-9]${END}`,
      'gd',
    ),
  },
  {
    id: 'slack-webhook',
    pattern: new RegExp(
      String.raw`hooks\.slack\.com/(?:services|workflows|triggers)/(?<secret>[A-Za-z0-9+/_-]{20,256})`,
      'gd',
    ),
  },
  {
    id: 'google-api-key',
    pattern: new RegExp(String.raw`${BOUNDARY}AIza[A-Za-z0-9_-]{30,100}${END}`, 'gd'),
  },
  {
    id: 'jwt',
    pattern: new RegExp(
      String.raw`${BOUNDARY}eyJ[\w-]{4,8192}\.eyJ[\w-]{4,8192}\.[\w-]{0,8192}${END}`,
      'gd',
    ),
  },
  {
    // A digit is required, so prose like "Bearer token missing" stays.
    id: 'bearer-token',
    pattern: new RegExp(String.raw`${BOUNDARY}Bearer\s{1,10}(?<secret>[A-Za-z0-9._~+/-]{8,8192}={0,8})`, 'gdi'),
    accept: (value) => /\d/.test(value),
  },
  {
    // `Authorization: Basic x`, or `"authorization": "Token x"` in JSON. A Digest value with
    // quotes in it is cut at the first quote.
    id: 'authorization',
    pattern: new RegExp(String.raw`${BOUNDARY}(?:Proxy-)?Authorization["']?\s{0,5}[:=]\s{0,5}["']?${HEADER_VALUE}`, 'gdi'),
  },
  {
    id: 'cookie',
    pattern: new RegExp(String.raw`${BOUNDARY}(?:Set-)?Cookie["']?\s{0,5}:\s{0,5}["']?${HEADER_VALUE}`, 'gdi'),
  },
  {
    id: 'url-token',
    pattern: new RegExp(String.raw`[?&#;](?:${QUERY_NAMES})=(?<secret>[^&#\s"'<>]{1,4096})`, 'gdi'),
  },
  {
    // Not after `//`: in `https://user@host` that's a URL's user, not an email address.
    id: 'email',
    pattern: new RegExp(
      String.raw`(?<![\w.%+-]|//)[A-Za-z0-9._%+-]{1,64}@(?:[A-Za-z0-9-]{1,63}\.){1,10}[A-Za-z]{2,24}(?![\w-]|\.[A-Za-z0-9])`,
      'gd',
    ),
  },
  {
    // Not after a word and a slash, so `Chrome/120.0.0.0` in a user agent stays.
    id: 'ipv4',
    pattern: new RegExp(String.raw`(?<![\w.]|[A-Za-z]/)(?:\d{1,3}\.){3}\d{1,3}(?!\w|\.\d)`, 'gd'),
    accept: ipv4IsRedacted,
  },
  {
    id: 'ipv6',
    pattern: new RegExp(
      String.raw`(?<![\w:])(?:(?:${H}:){7}${H}|(?:${H}(?::${H}){0,6})?::(?:${H}(?::${H}){0,6})?)(?![\w:])`,
      'gd',
    ),
    accept: ipv6IsRedacted,
  },
  {
    // Strict formats only (owner, 2026-12-12): international with a `+`, or North American
    // with separators. Bare digit runs are IDs and timestamps far more often than phones.
    id: 'phone',
    pattern: new RegExp(
      String.raw`(?<![\w+])\+(?:\d{8,15}|\d{1,3}(?:[ .-]?\(\d{1,4}\))?(?:[ .-]\d{1,5}){1,5})(?!\w)` +
        String.raw`|(?<![\w+(.-])(?:\(\d{3}\) ?|\d{3}[-.])\d{3}[-.]\d{4}(?![\w-]|\.\d)`,
      'gd',
    ),
    accept: (value) => value.startsWith('+') ? digitCount(value) >= 8 && digitCount(value) <= 15 : true,
  },
]
