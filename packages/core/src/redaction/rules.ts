/**
 * The built-in detection rules (suite handoff, section 8). Each rule is one regular expression.
 *
 * Guarding against slow patterns, because logs are large: a rule starts with a lookbehind on
 * its own characters or with fixed text, so it can start only at the beginning of a run, never
 * at each character inside one, and a failed attempt costs at most one scan of that run. So a
 * secret's own length has no upper bound (a capped one would leave its tail showing), while
 * short, fixed parts (separators, an email's local part) do. Every rule is tested against
 * 100,000-character hostile input in `redact.test.ts`.
 *
 * Separators are spaces and tabs, never `\s`: a header name at the end of a line must not take
 * the next line as its value.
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
  /**
   * For a value that runs to the end of a line (a header): when it holds a placeholder already
   * in the text, redact the stretches around it. Other rules drop such a match, since a piece
   * of a token (`ghp_`) would read differently on a second pass.
   */
  clip?: boolean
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
  // A digit, and two groups or one of four characters (`2001::`), so `std::abs`, `abc::def`,
  // `f64::` and `10::` aren't addresses. All-zero apart from a last 0 or 1 is the unspecified
  // or loopback address, written out.
  if (!/\d/.test(value) || !(groups.length >= 2 || groups[0]?.length === 4)) return false
  return !(groups.slice(0, -1).every((g) => /^0+$/.test(g)) && /^0*[01]$/.test(groups.at(-1) ?? ''))
}

function digitCount(value: string): number {
  return value.replace(/\D/g, '').length
}

const HEADER_SCHEMES = 'Bearer|Basic|Digest|Token|Negotiate|NTLM|ApiKey|AWS4-HMAC-SHA256'
// A header value: up to a closing quote, or to the end of the line, without the space or the
// `,` `;` `}` `)` `]` that ends it in prose or unquoted JSON. A scheme on its own isn't one.
const HEADER_VALUE = String.raw`(?:(?:${HEADER_SCHEMES})[ \t]{1,10})?(?!(?:${HEADER_SCHEMES})(?:\s|$))(?<secret>[^\s"'][^"'\r\n]*)(?<![\s,;})\]])`
const HEADER_NAME_END = String.raw`["']?[ \t]{0,5}`

// JSON's empty values, as in `"authorization": null`.
const notEmptyValue = (value: string): boolean => !/^(?:null|true|false|undefined|none)$/i.test(value)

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
    pattern: new RegExp(String.raw`${BOUNDARY}sk-ant-[A-Za-z0-9_-]{20,}${END}`, 'gd'),
  },
  {
    id: 'openai-key',
    pattern: new RegExp(String.raw`${BOUNDARY}sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}${END}`, 'gd'),
    // A digit, so a kebab-case name such as `sk-loading-spinner-container` stays.
    accept: (value) => /\d/.test(value),
  },
  {
    id: 'aws-access-key',
    pattern: new RegExp(String.raw`(?<![A-Za-z0-9])(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16,}(?![A-Za-z0-9])`, 'gd'),
  },
  {
    // `ghs_` installation tokens now hold a JWT, so dots are allowed, but not as the last
    // character: a token at the end of a sentence keeps its full stop.
    id: 'github-token',
    pattern: new RegExp(
      String.raw`${BOUNDARY}(?:gh[pousr]_[A-Za-z0-9_.-]{29,}[A-Za-z0-9_]|github_pat_[A-Za-z0-9_]{30,})(?![\w-])`,
      'gd',
    ),
  },
  {
    // Publishable keys (`pk_`) are left alone: Stripe documents them as safe to expose.
    id: 'stripe-key',
    pattern: new RegExp(String.raw`${BOUNDARY}(?:sk|rk)_(?:org_)?(?:live|test)_[A-Za-z0-9]{10,}${END}`, 'gd'),
  },
  {
    id: 'slack-token',
    pattern: new RegExp(
      String.raw`(?<![\w.-])(?:xoxe\.)?(?:xox[abprse]|xapp)-[A-Za-z0-9-]{9,}[A-Za-z0-9]${END}`,
      'gd',
    ),
  },
  {
    id: 'slack-webhook',
    pattern: new RegExp(
      String.raw`hooks\.slack\.com/(?:services|workflows|triggers)/(?<secret>[A-Za-z0-9+/_-]{20,})`,
      'gd',
    ),
  },
  {
    id: 'google-api-key',
    pattern: new RegExp(String.raw`${BOUNDARY}AIza[A-Za-z0-9_-]{30,}${END}`, 'gd'),
  },
  {
    id: 'jwt',
    pattern: new RegExp(
      String.raw`${BOUNDARY}eyJ[\w-]{4,}\.eyJ[\w-]{4,}\.[\w-]*${END}`,
      'gd',
    ),
  },
  {
    // A digit is required, so prose like "Bearer token missing" stays.
    id: 'bearer-token',
    pattern: new RegExp(String.raw`${BOUNDARY}Bearer[ \t]{1,10}(?<secret>[A-Za-z0-9._~+/-]{8,}=*)`, 'gdi'),
    accept: (value) => /\d/.test(value),
  },
  {
    // `Authorization: Basic x`, or `"authorization": "Token x"` in JSON. A Digest value with
    // quotes in it is cut at the first quote.
    id: 'authorization',
    pattern: new RegExp(String.raw`${BOUNDARY}(?:Proxy-)?Authorization${HEADER_NAME_END}[:=][ \t]{0,5}["']?${HEADER_VALUE}`, 'gdi'),
    accept: notEmptyValue,
    clip: true,
  },
  {
    // A `name=value`, or one opaque token with a digit, so `cookie: it expired` stays.
    id: 'cookie',
    pattern: new RegExp(String.raw`${BOUNDARY}(?:Set-)?Cookie${HEADER_NAME_END}:[ \t]{0,5}["']?${HEADER_VALUE}`, 'gdi'),
    accept: (value) => value.includes('=') || (/^\S{8,}$/.test(value) && /\d/.test(value)),
    clip: true,
  },
  {
    id: 'url-token',
    // Without punctuation that ends a sentence or a bracket: `see ?code=abc), then`.
    pattern: new RegExp(String.raw`[?&#;](?:${QUERY_NAMES})=(?<secret>[^&#\s"'<>]+)(?<![.,;:!?)\]])`, 'gdi'),
  },
  {
    // The password in `scheme://user:password@host`, as in a database URL, up to the last `@`
    // before the path, query or fragment: a password may hold a raw `@`. A raw `/` ends it
    // (a URL must encode one), so `user:ab/cd@host` isn't caught.
    id: 'url-password',
    pattern: new RegExp(String.raw`(?<![\w+.-])[A-Za-z][A-Za-z0-9+.-]*://[^\s/:@]*:(?<secret>[^\s/?#]+)@`, 'gd'),
  },
  {
    // Not after `//` or `scheme://user:`: in `https://user@host` or `https://user:password@host`
    // that's part of the URL (`url-password` takes the password), not an email address.
    id: 'email',
    pattern: new RegExp(
      String.raw`(?<![\w.%+-]|//|[A-Za-z][A-Za-z0-9+.-]{0,30}://[^\s/:@]{0,256}:)[A-Za-z0-9._%+-]{1,64}@(?:[A-Za-z0-9-]{1,63}\.){1,10}[A-Za-z]{2,24}(?![\w-]|\.[A-Za-z0-9])`,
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
