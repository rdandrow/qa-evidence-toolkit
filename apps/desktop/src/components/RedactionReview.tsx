import { useState } from 'react'
import { emailDomain, ruleName, shortened, type ReviewItem } from '../lib/redactionReview'
import { useKeepListStore } from '../store/keepList'
import { useReportStore } from '../store/report'
import { Button } from './Button'
import { CloseIcon, EyeIcon, EyeOffIcon } from './icons'

/** What a row says about a value that isn't redacted. */
const KEPT_NOTE = { kept: 'Kept in this report', listed: 'On your safe list' } as const

/** How a review row shows its value: a credential shortened, until the person asks to see it. */
function Value({ item }: { item: ReviewItem }) {
  const [shown, setShown] = useState(false)
  if (item.saveable) {
    return (
      <span className="min-w-0 flex-1 truncate font-mono text-note" title={item.value}>
        {item.value}
      </span>
    )
  }
  return (
    <>
      <span className="min-w-0 flex-1 truncate font-mono text-note">{shown ? item.value : shortened(item.value)}</span>
      <Button
        variant="quiet"
        icon
        aria-pressed={shown}
        aria-label={shown ? 'Hide the value' : 'Show the whole value'}
        onClick={() => setShown(!shown)}
      >
        {shown ? <EyeOffIcon /> : <EyeIcon />}
      </Button>
    </>
  )
}

function Row({ item }: { item: ReviewItem }) {
  const setKept = useReportStore((state) => state.setKept)
  const { keepValue, keepDomain, removeValue, removeDomain } = useKeepListStore.getState()
  const domain = item.ruleId === 'email' ? emailDomain(item.value) : null
  const { listedBy } = item

  return (
    <li className="flex flex-col gap-1 border-b border-line py-1.5 last:border-b-0">
      {/* As tall as a button whether or not the row has one, so a row keeps its height as its
          value is kept, listed or redacted again, and the preview below doesn't jump. */}
      <div className="flex min-h-control items-center gap-2 text-ui">
        <span className="w-24 shrink-0 text-note text-ink-muted">{ruleName(item.ruleId)}</span>
        <Value item={item} />
        {item.count > 1 && <span className="shrink-0 text-note text-ink-muted">×{item.count}</span>}
        {item.state === 'redacted' && <Button onClick={() => setKept(item.value, true)}>Keep</Button>}
        {item.state === 'kept' && <Button onClick={() => setKept(item.value, false)}>Redact</Button>}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-26 text-note text-ink-muted">
        {item.state === 'redacted' ? (
          <span className="font-mono">{item.placeholder}</span>
        ) : (
          <span>{KEPT_NOTE[item.state]}</span>
        )}
        {item.state !== 'listed' && item.saveable && (
          <Button variant="link" onClick={() => keepValue(item.value, item.ruleId)}>
            Add to safe list
          </Button>
        )}
        {item.state !== 'listed' && item.saveable && domain && (
          <Button variant="link" onClick={() => keepDomain(domain)}>
            Add @{domain} to safe list
          </Button>
        )}
        {listedBy && (
          <Button variant="link" onClick={() => ('value' in listedBy ? removeValue(listedBy.value) : removeDomain(listedBy.domain))}>
            {'domain' in listedBy ? `Remove @${listedBy.domain} from safe list` : 'Remove from safe list'}
          </Button>
        )}
      </div>
    </li>
  )
}

/** Every entry on the saved list, including those this report doesn't hold, each with Remove. */
function SavedList() {
  const values = useKeepListStore((state) => state.values)
  const domains = useKeepListStore((state) => state.domains)
  const { removeValue, removeDomain } = useKeepListStore.getState()
  const entries = [
    ...values.map((value) => ({ label: value, remove: () => removeValue(value) })),
    ...domains.map((domain) => ({ label: `@${domain}`, remove: () => removeDomain(domain) })),
  ]
  return (
    <details className="text-note">
      <summary className="cursor-default text-ink-muted">Safe list ({entries.length})</summary>
      {entries.length === 0 ? (
        <p className="pt-1 text-ink-muted">
          Nothing on it yet. Choose Add to safe list on an email address, IP address or phone number, such as a
          test account, to keep it in every report.
        </p>
      ) : (
        <ul aria-label="Safe list" className="flex flex-col pt-1">
          {entries.map((entry) => (
            <li key={entry.label} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-mono">{entry.label}</span>
              <Button variant="quiet" icon aria-label={`Remove ${entry.label} from safe list`} onClick={entry.remove}>
                <CloseIcon />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </details>
  )
}

/**
 * The redaction review, above the preview (owner's choice, 2026-12-14): each value a rule found,
 * redacted until the person keeps it for this report or on the saved list. Credentials are shown
 * shortened, with a button to see them whole, and can't go on the list.
 */
export function RedactionReview({ items }: { items: ReviewItem[] }) {
  return (
    <section aria-labelledby="redaction-review-heading" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="redaction-review-heading" className="text-ui font-semibold">
          Redactions
        </h2>
        <span className="text-note text-ink-muted">
          {items.length === 0 ? 'Nothing found' : `${items.length} found`}
        </span>
      </div>
      {items.length > 0 && (
        <ul
          aria-label="Found in the report"
          className="max-h-64 overflow-auto rounded-card border border-line bg-raised px-3"
        >
          {items.map((item) => (
            <Row key={item.value} item={item} />
          ))}
        </ul>
      )}
      <p className="text-note text-ink-muted">
        Only text is redacted. Text in screenshots isn’t: check each image before you share the report.
      </p>
      <SavedList />
    </section>
  )
}
