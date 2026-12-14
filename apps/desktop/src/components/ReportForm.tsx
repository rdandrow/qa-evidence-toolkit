import { ENVIRONMENT_FIELDS, SEVERITIES, type Attachment, type Environment, type Finding, type Severity } from '@qa-evidence-toolkit/core'
import { memo, useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { useReportStore } from '../store/report'
import { addPastedLog, addReportFiles, setEnvironmentFromMachine } from '../store/reportActions'
import { Button } from './Button'
import { CloseIcon } from './icons'
import { Select } from './Select'
import { TextArea, TextInput } from './TextField'

const ENVIRONMENT_LABELS: Record<keyof Environment, string> = {
  os: 'OS',
  browser: 'Browser',
  appVersion: 'App version',
  build: 'Build',
  url: 'URL',
}

const capitalized = (word: string) => `${word[0].toUpperCase()}${word.slice(1)}`

/** A text's size, for the attachments list. */
function size(text: string): string {
  const bytes = new TextEncoder().encode(text).length
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function describe(attachment: Attachment): string {
  switch (attachment.kind) {
    case 'screenshot':
      return `Screenshot, ${attachment.width} × ${attachment.height}`
    case 'annotated-image':
      return `Annotated comparison, ${attachment.width} × ${attachment.height}`
    case 'log':
      return `Log, ${size(attachment.text)}`
    case 'har':
      return `HAR, ${size(attachment.text)}`
    case 'trace-link':
      return 'Trace link'
  }
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-ui font-medium">
      {label}
      {children}
    </label>
  )
}

function Group({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  // Named by its heading row and not a legend: the action sits beside the title, outside the name.
  const id = useId()
  return (
    <fieldset aria-labelledby={id} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span id={id} className="text-ui font-semibold">
          {title}
        </span>
        {action}
      </div>
      {children}
    </fieldset>
  )
}

/** A hidden file input's choice, handed on; emptied after, so the same file can be chosen again. */
function chosenFiles(event: ChangeEvent<HTMLInputElement>) {
  const files = [...(event.target.files ?? [])]
  event.target.value = ''
  if (files.length > 0) void addReportFiles(files)
}

/** "Add log": a box to paste console output into, or a log file to choose. */
function LogPaste({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  return (
    <div className="flex flex-col gap-2 rounded-card border border-line p-2">
      <TextArea
        aria-label="Log text"
        rows={5}
        className="font-mono"
        placeholder="Paste console output or a log here"
        value={text}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- it opens because the person asked to paste into it
        autoFocus
        onChange={(event) => setText(event.target.value)}
      />
      <div className="flex items-center gap-2">
        <Button variant="primary" disabled={!text.trim()} onClick={() => addPastedLog(text) && onDone()}>
          Add
        </Button>
        <Button onClick={onDone}>Cancel</Button>
        <Button variant="link" className="ml-auto" onClick={() => fileInput.current?.click()}>
          Choose a file…
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".log,.txt,text/plain"
          multiple
          aria-label="Choose a log file"
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            chosenFiles(event)
            onDone()
          }}
        />
      </div>
    </div>
  )
}

// Memoized: typing in another field keeps the same list, and a log's size isn't measured again.
const Attachments = memo(function Attachments({ attachments }: { attachments: Attachment[] }) {
  const removeAttachment = useReportStore((state) => state.removeAttachment)
  const [pasting, setPasting] = useState(false)
  const harInput = useRef<HTMLInputElement>(null)
  return (
    <Group
      title="Attachments"
      action={
        <div className="flex gap-3">
          <Button variant="link" aria-expanded={pasting} onClick={() => setPasting(true)}>
            Add log
          </Button>
          <Button variant="link" onClick={() => harInput.current?.click()}>
            Add HAR
          </Button>
          <input
            ref={harInput}
            type="file"
            accept=".har"
            multiple
            aria-label="Choose a HAR file"
            className="sr-only"
            tabIndex={-1}
            onChange={chosenFiles}
          />
        </div>
      }
    >
      {pasting && <LogPaste onDone={() => setPasting(false)} />}
      {attachments.length === 0 ? (
        <p className="text-ui text-ink-muted">None.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {attachments.map((attachment, i) => (
            <li key={i} className="flex items-center gap-2 text-ui">
              <span className="min-w-0 flex-1 truncate" title={attachment.name}>
                {attachment.name}
              </span>
              <span className="shrink-0 text-note text-ink-muted">{describe(attachment)}</span>
              <Button variant="quiet" icon aria-label={`Remove ${attachment.name}`} onClick={() => removeAttachment(i)}>
                <CloseIcon />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Group>
  )
})

/** The report's fields. Each change goes straight to the store, and the preview follows. */
export function ReportForm({ draft }: { draft: Finding }) {
  const { update, setEnvironment, addStep, setStep, removeStep } = useReportStore.getState()

  return (
    <form className="flex flex-col gap-5" aria-label="Report" onSubmit={(event) => event.preventDefault()}>
      <Field label="Title">
        <TextInput value={draft.title} onChange={(event) => update({ title: event.target.value })} />
      </Field>
      <Field label="Summary">
        <TextArea rows={2} value={draft.summary} onChange={(event) => update({ summary: event.target.value })} />
      </Field>
      <Field label="Severity">
        <Select
          className="self-start"
          value={draft.severity ?? ''}
          onChange={(event) => update({ severity: (event.target.value || undefined) as Severity | undefined })}
        >
          <option value="">None</option>
          {SEVERITIES.map((severity) => (
            <option key={severity} value={severity}>
              {capitalized(severity)}
            </option>
          ))}
        </Select>
      </Field>

      <Group
        title="Environment"
        action={
          <Button
            variant="link"
            onClick={() => void setEnvironmentFromMachine()}
            title="Set the OS and browser to this machine’s, in place of what’s there"
          >
            Use this machine
          </Button>
        }
      >
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2">
          {ENVIRONMENT_FIELDS.map((field) => (
            <label key={field} className="contents text-ui">
              <span className="text-ink-muted">{ENVIRONMENT_LABELS[field]}</span>
              <TextInput
                value={draft.environment[field] ?? ''}
                onChange={(event) => setEnvironment(field, event.target.value)}
              />
            </label>
          ))}
        </div>
      </Group>

      <Group title="Steps to reproduce">
        {draft.steps.length > 0 && (
          <ol className="flex flex-col gap-2">
            {draft.steps.map((step, i) => (
              <li key={i} className="flex items-center gap-2 text-ui">
                <span className="w-5 shrink-0 text-right text-ink-muted">{i + 1}.</span>
                <TextInput aria-label={`Step ${i + 1}`} value={step} onChange={(event) => setStep(i, event.target.value)} />
                <Button variant="quiet" icon aria-label={`Remove step ${i + 1}`} onClick={() => removeStep(i)}>
                  <CloseIcon />
                </Button>
              </li>
            ))}
          </ol>
        )}
        <Button className="self-start" onClick={addStep}>
          + Add step
        </Button>
      </Group>

      <Field label="Expected">
        <TextArea value={draft.expected} onChange={(event) => update({ expected: event.target.value })} />
      </Field>
      <Field label="Actual">
        <TextArea value={draft.actual} onChange={(event) => update({ actual: event.target.value })} />
      </Field>
      <Field label="Notes">
        <TextArea rows={2} value={draft.notes} onChange={(event) => update({ notes: event.target.value })} />
      </Field>

      <Attachments attachments={draft.attachments} />
    </form>
  )
}
