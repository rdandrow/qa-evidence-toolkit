# `@qa-evidence-toolkit/core`

The shared evidence model for the QA Evidence Toolkit (suite handoff, section 8). Compare,
Report, and Triage all read and write a `Finding`.

## What's here

- **`Finding`**: a versioned (`schemaVersion: 2`), plain, JSON-serializable bug-evidence
  record: id, title, summary (may be empty), ISO 8601 timestamps, environment (`os`, `browser`, `appVersion`, `build`,
  `url`), steps, expected, actual, optional severity, notes, attachments (`screenshot`,
  `annotated-image`, `log`, `har`, `trace-link`), and the redactions applied.
- **`validateFinding(input: unknown)`**: checks untrusted input, such as a saved file or
  another module's output. It returns `{ ok: true, finding }` or `{ ok: false, errors }`, with
  every problem listed and each one given a path such as `attachments[0].url`. On success the
  finding is a fresh copy with only the known fields: unknown keys are dropped, and changing
  it never changes the input. Only plain JSON objects pass (not a `Map`, `Date`, or class
  instance), timestamps must be real calendar date-times (no Feb 31, no `24:00`), and a
  redaction's `ruleId` must look like a rule id (`email`, `url-token`), as it's printed in reports. A
  version 1 finding (from before `summary`) is upgraded first, so saved files keep opening;
  a later version is refused.

- **`redact(text, options?)`**: the redaction engine (suite handoff, section 8). It returns
  `{ text, matches }`: the text with each secret replaced by a placeholder such as
  `[REDACTED:email-1]` (the same value always gets the same number), and every match with its
  rule, its position in the original text, the value, and the placeholder, so a preview can show
  each one. `allow` lists values to leave alone (a string must equal the value, a pattern is
  tested against it); `deny` adds text to redact, labelled `custom`. `summarizeRedactions`
  turns the matches into a `Finding`'s `redactions`. `redactTexts(texts, options?)` does the
  same for several texts with one numbering, so a value reads the same in all of them.
- **`BUILT_IN_RULES`**: what `redact` looks for, in priority order (`src/redaction/rules.ts`):
  AWS, GitHub, Stripe, Slack, Google, OpenAI and Anthropic keys by their prefixes, JWTs, bearer
  tokens, Authorization and Cookie headers, tokens in URL query strings, passwords in URLs
  (`postgres://user:password@host`), email addresses, IPv4
  and IPv6 addresses (not loopback or the unspecified address, `0.0.0.0` and `::`), and phone
  numbers in strict formats.

**Redaction reduces risk; it can't guarantee that nothing sensitive remains.** It finds the
formats above and nothing else, it reads text only (a secret in a screenshot stays), and
whoever shares the output should still read it. Known gaps, each one a choice or a limit of
matching line by line:

- Headers as name and value pairs (a HAR file's `{"name": "Authorization", "value": "…"}`) and
  lists spread over several lines. A HAR goes through `trimHar` first, which keeps no header
  but `Content-Type`.
- Names it wasn't given: `X-Api-Key` and other custom headers, `password=` or `"password":`,
  and a `token=` that doesn't follow `?`, `&`, `#` or `;`. There's no generic `key=value` rule.
  Use `deny` for these.
- A URL password holding a raw `/`, and a cookie value holding an apostrophe (`note=it's`), are
  cut there. A URL password holding a raw `@` is redacted along with the host after it.
- A secret touching a placeholder already in the text, with nothing between them.
- An IP address right after a capitalised word and a slash (`Kafka/10.1.2.3`) is read as a
  product version, like `Chrome/120.0.0.0` in a user agent, and left.
- An address with more than 64 characters before the `@` (or its `%40`), and a phone number
  whose `+` or separators are percent-encoded (`%2B1%20415…`), or an IPv6 address whose
  colons are (`2001%3Adb8%3A%3A1`): a browser encodes both in a query string, so in a HAR's
  URLs these two rules find only what a page left raw. A `%` inside an address's
  local part (`user%name@example.test`) is read as an escape, so only `name@example.test`
  goes: an address may start right after an escape, as one inside an encoded URL does. An
  encoded `+` (`%2B`) is the exception, and is part of a plus address.
- In a HAR, a secret right after an escape inside a string (`"line1\nsk-ant-…"`, or a header
  in a body written as JSON inside JSON): the rules read the file as written, where the `n` of
  `\n` is a letter in front of the secret. `trimHar` keeps no bodies, so Report's HARs hold
  none; a HAR given to `redactFinding` untrimmed can.
- `allow` is checked against each match on its own: an allowed value inside a larger match (an
  allowed email inside a `Cookie` header) is still redacted with it.

- **`redactFinding(finding, options?)`**: the only way into an exporter. It checks the finding
  (as `validateFinding` does), redacts every text field (id, title, summary, environment, steps,
  expected, actual, notes, and each attachment's name, text and link) with one numbering, and
  adds the counts to its `redactions`. It returns `{ finding, matches }`: a `RedactedFinding`,
  frozen and holding only the model's fields, and every match with the `field` it was in
  (`steps[1]`, `attachments[0].text`), for a preview. A HAR that is JSON is still JSON
  afterwards: the rules read it as written, but only the insides of its strings are replaced,
  never a quote or half of an escape, and a number a rule finds becomes a string
  (`redaction/jsonShape.ts`); a match's `value` is what the string says (`abc\def`), not how
  JSON writes it. Timestamps, severity and image data are
  left alone, except for the text before an image data URL's payload: its parameters are dropped
  (`;name=…`, not counted as matches), and its type is read by the rules and written as
  `x-redacted` when one matches (listed as a match in `attachments[0].dataUrl`), since
  `data:image/<an access key>` is a valid data URL. **Images aren't redacted:** text drawn in a screenshot, the text inside an SVG (or any payload that isn't base64, which is plain text), and
  metadata such as EXIF go out as they came in. A trace link is redacted like any text, and
  `validateFinding` accepts the result (`http://[REDACTED:ipv4-1]:8080/trace`) as long as it
  holds no whitespace and starts with `http:`, `https:` or no scheme at all (a `deny` can cut
  into the scheme: `h[REDACTED:custom-1]s://…`), so an exported finding reads back and is
  never a `javascript:` link. `isRedactedFinding` is true only for a finding it returned, not a copy.
- **`exportMarkdown(finding)`** and **`exportJson(finding)`**: take only a `RedactedFinding`,
  by type and at run time. The Markdown is a report for Jira and GitHub; each image and text
  attachment comes back as a separate file (`files`), safely named (no path, no hidden file,
  the right extension: a log keeps `.log`, `.txt` or `.json` and gets `.log` added otherwise,
  at most 100 characters and 200 bytes before it, in Unicode's composed form, unique ignoring case) and linked by that name, since Jira doesn't take
  embedded data URLs. The JSON is the whole finding, which `validateFinding` reads back.

- **`trimHar(text)`**: a HAR file cut down to what a report keeps (owner's choice, suite
  handoff section 4): each entry's method, URL, status, timings, and the content type and size
  of the request and response. No header but `Content-Type`, no cookies, no bodies, no pages
  or server address. The result is still a HAR 1.2 a viewer opens, one field to a line, and
  stays one when `redactFinding` redacts it. It throws `Not a HAR file. <why>.` for anything else.
- **`@qa-evidence-toolkit/core/samples`**: the known secrets and safe strings the redaction
  tests are driven by, exported for other workspaces' tests (Report's end-to-end export
  check). Test data only: the app never imports it.

The AI provider interface will land here when the phase plan reaches it.

## Conventions

- **Source-only package.** `exports` points at `src/index.ts` (and `./samples`, the
  redaction test data, at `src/redaction/samples.ts`), and consumers (Vite, Vitest,
  `tsc` with bundler resolution) compile it themselves, so there's no build step. Import it by
  workspace name (`@qa-evidence-toolkit/core`), never by relative path.
- **Environment-neutral.** No DOM or Node globals (`tsconfig` has `lib: ES2023` and
  `types: []`), so the same code runs in the browser, in Electron, and in the Triage CLI.
- **Loadable by plain Node.** Relative imports inside core include the `.ts` extension
  (`./finding.ts`), because Node's type stripping doesn't resolve extensionless paths the way
  Vite does. `npm run check:node-import` (also a CI step) proves it.
- **Changing the shape:** bump `FINDING_SCHEMA_VERSION` and add a migration. Never change what
  an existing version means.
- **Redaction rules.** A rule starts with a lookbehind on its own characters or with fixed
  text, so it can start only at the beginning of a run, and a rule that can start again inside
  its own body (GitHub's, after a `.`) must not be able to fail after reading the whole run:
  that keeps matching linear on long logs, and lets a secret be any length (a capped one would leave its tail showing).
  Separators are spaces and tabs, never `\s`, so a header name never takes the next line. The
  rules read each placeholder already in the text as `0xx…x`, which their lookarounds treat
  like the secret it replaced, and a match that reaches into one is dropped (a header value is
  cut down to the stretches around it instead): that's what makes redacting twice give the
  same result as once. A rule's `accept` check sees a placeholder as spaces, so neither the
  digits in its number nor the spaces it replaced can change the answer on a second run. And
  `redact` looks again with what it found masked the same way (up to four rounds), because
  redacting a quote that ended a header value would let a second run read further. A seeded fuzz test checks it on mixed samples. To add a rule or a case, add a line to `SECRET_SAMPLES` or `SAFE_STRINGS` in
  `src/redaction/samples.ts`; a sample shaped like a real vendor key is joined from parts
  (`join`), because the repo is public and GitHub's secret scanning reads it.
- **Test-first.** Tests sit next to the code. `vitest.config.ts` is this package's Vitest
  project (node environment, `test.name: 'core'`). Run them with `npx vitest run --project core`
  or `npm test -w @qa-evidence-toolkit/core`.
