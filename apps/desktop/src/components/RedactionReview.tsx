import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'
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

/**
 * "Add to safe list". An address can go on the list alone or with everyone at its domain, so
 * for an email it asks which, in words, before saving anything (owner's choice, 2026-12-14: two
 * buttons side by side looked like the same action). The choice opens in the row's own line, not
 * a dropdown, so the review's scrolling list can't cut it off and the row keeps its height.
 */
function AddToSafeList({
  onValue,
  domain,
  onDomain,
}: {
  onValue: () => void
  domain: string | null
  onDomain: (domain: string) => void
}) {
  const [choosing, setChoosing] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const first = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (choosing) first.current?.focus()
  }, [choosing])

  if (!domain) {
    return (
      <Button variant="link" onClick={onValue}>
        Add to safe list
      </Button>
    )
  }

  const close = () => {
    setChoosing(false)
    trigger.current?.focus()
  }
  /** Escape on any choice closes it, as it would a menu. */
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    close()
  }
  return (
    <>
      <Button ref={trigger} variant="link" aria-expanded={choosing} onClick={() => (choosing ? close() : setChoosing(true))}>
        Add to safe list
        <span aria-hidden="true">{choosing ? '▾' : '▸'}</span>
      </Button>
      {choosing && (
        <span
          role="group"
          aria-label="Add to safe list"
          className="flex items-center gap-x-3 border-l border-line pl-3"
        >
          <Button ref={first} variant="link" onKeyDown={onKeyDown} onClick={onValue}>
            This address
          </Button>
          <Button variant="link" onKeyDown={onKeyDown} onClick={() => onDomain(domain)}>
            Everyone at @{domain}
          </Button>
          <Button variant="link" onKeyDown={onKeyDown} onClick={close}>
            Cancel
          </Button>
        </span>
      )}
    </>
  )
}

function Row({ item }: { item: ReviewItem }) {
  const setKept = useReportStore((state) => state.setKept)
  const { keepValue, keepDomain, removeValue, removeDomain } = useKeepListStore.getState()
  const domain = item.ruleId === 'email' ? emailDomain(item.value) : null
  const { listedBy } = item

  // Putting a value on the safe list, or taking it off, removes the button that was pressed, and
  // focus would fall to the page with it. It goes to the control the row offers next, once the
  // review has taken the press in (it follows a key press behind), unless the person has moved
  // on. The next review ends the wait whatever it shows: a press that left the row as it was
  // (a value still listed by its domain) mustn't pull focus here on some later change.
  const keepOrRedact = useRef<HTMLButtonElement>(null)
  const remove = useRef<HTMLButtonElement>(null)
  const followFocus = useRef(false)
  // Before the browser paints, so focus is never seen on the page in between.
  useLayoutEffect(() => {
    if (!followFocus.current) return
    followFocus.current = false
    if (document.activeElement !== null && document.activeElement !== document.body) return
    ;(item.state === 'listed' ? remove : keepOrRedact).current?.focus()
  }, [item])
  const following = (act: () => void) => () => {
    followFocus.current = true
    act()
  }

  return (
    <li className="flex flex-col gap-1 border-b border-line py-1.5 last:border-b-0">
      {/* As tall as a button whether or not the row has one, so a row keeps its height as its
          value is kept, listed or redacted again, and the preview below doesn't jump. */}
      <div className="flex min-h-control items-center gap-2 text-ui">
        <span className="w-24 shrink-0 text-note text-ink-muted">{ruleName(item.ruleId)}</span>
        <Value item={item} />
        {item.count > 1 && <span className="shrink-0 text-note text-ink-muted">×{item.count}</span>}
        {/* One button for both, so it's still there, and focused, once it's pressed. */}
        {item.state !== 'listed' && (
          <Button ref={keepOrRedact} onClick={() => setKept(item.value, item.state === 'redacted')}>
            {item.state === 'redacted' ? 'Keep' : 'Redact'}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-26 text-note text-ink-muted">
        {item.state === 'redacted' ? (
          <span className="font-mono">{item.placeholder}</span>
        ) : (
          <span>{KEPT_NOTE[item.state]}</span>
        )}
        {item.state !== 'listed' && item.saveable && (
          <AddToSafeList
            onValue={following(() => keepValue(item.value, item.ruleId))}
            domain={domain}
            onDomain={(saved) => following(() => keepDomain(saved))()}
          />
        )}
        {listedBy && (
          <Button
            ref={remove}
            variant="link"
            onClick={following(() => ('value' in listedBy ? removeValue(listedBy.value) : removeDomain(listedBy.domain)))}
          >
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
  // An entry's button goes with the entry. Focus moves to the entry that takes its place (the
  // one before, for the last), so the next can be removed from where the person is, and to the
  // list's heading once nothing is left.
  const heading = useRef<HTMLElement>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const removedAt = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (removedAt.current === null) return
    const next = buttons.current[Math.min(removedAt.current, entries.length - 1)]
    removedAt.current = null
    ;(next ?? heading.current)?.focus()
  }, [entries.length])
  return (
    <details className="text-note">
      <summary ref={heading} className="cursor-default text-ink-muted">
        Safe list ({entries.length})
      </summary>
      {entries.length === 0 ? (
        <p className="pt-1 text-ink-muted">
          Nothing on it yet. Choose Add to safe list on an email address, IP address or phone number, such as a
          test account, to keep it in every report.
        </p>
      ) : (
        <ul aria-label="Safe list" className="flex flex-col pt-1">
          {entries.map((entry, i) => (
            <li key={entry.label} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-mono">{entry.label}</span>
              <Button
                ref={(button) => {
                  buttons.current[i] = button
                }}
                variant="quiet"
                icon
                aria-label={`Remove ${entry.label} from safe list`}
                onClick={() => {
                  removedAt.current = i
                  entry.remove()
                }}
              >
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
