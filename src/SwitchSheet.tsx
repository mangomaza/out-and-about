import { useLayoutEffect, useRef } from 'react'
import { weekendName } from './event-filters.ts'
import type { LookChoice } from './look.ts'
import type { Mode } from './ranking.ts'
import type { When } from './switches.ts'
import type { Choices } from './widen.ts'

interface PillOption<T extends string> {
  value: T
  label: string
}

interface PillProps<T extends string> {
  label: string
  options: PillOption<T>[]
  value: T
  onChange: (value: T) => void
}

function Pill<T extends string>({
  label,
  options,
  value,
  onChange,
}: PillProps<T>) {
  return (
    <div className="sheet-row">
      <span className="sheet-label" aria-hidden="true">
        {label}
      </span>
      <div className="pill" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => {
              // Tapping the side that's already on isn't a change, so it doesn't leave a shared link
              if (option.value !== value) onChange(option.value)
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

const MODES: PillOption<Mode>[] = [
  { value: 'walk', label: 'Walk' },
  { value: 'drive', label: 'Drive' },
]

// The sheet has the room for the weekend's whole name, which turns into Next weekend on a Sunday
// night (ADR-023)
const whensAt = (now: Date): PillOption<When>[] => [
  { value: 'now', label: 'Now' },
  { value: 'tonight', label: 'Tonight' },
  { value: 'weekend', label: weekendName(now) },
]

const LOOKS: PillOption<LookChoice>[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'day', label: 'Day' },
  { value: 'night', label: 'Night' },
]

interface SwitchSheetProps {
  open: boolean
  choices: Choices
  lookChoice: LookChoice
  now: Date
  change: (next: Partial<Choices>) => void
  changeLook: (choice: LookChoice) => void
  close: () => void
}

// The switches, in a sheet from the bottom that the line under where and when opens (ADR-031). A
// change goes straight to the deck behind it, so you can see what it did before closing.
function SwitchSheet({
  open,
  choices,
  lookChoice,
  now,
  change,
  changeLook,
  close,
}: SwitchSheetProps) {
  const dialog = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const element = dialog.current
    if (!open || !element) return
    element.showModal()
    return () => element.close()
  }, [open])

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby="sheet-title"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClose={close}
      onClick={(event) => event.target === event.currentTarget && close()}
    >
      {open && (
        <div className="sheet-inside">
          <div className="sheet-top">
            <h2 id="sheet-title">How and when</h2>
            <button type="button" className="picker-close" onClick={close}>
              Done
            </button>
          </div>
          <Pill
            label="How far to go"
            options={MODES}
            value={choices.mode}
            onChange={(mode) => change({ mode })}
          />
          <Pill
            label="When"
            options={whensAt(now)}
            value={choices.when}
            onChange={(when) => change({ when })}
          />
          <div className="sheet-row">
            <span className="sheet-label" aria-hidden="true">
              Price
            </span>
            <button
              type="button"
              className="chip"
              aria-pressed={choices.freeOnly}
              onClick={() => change({ freeOnly: !choices.freeOnly })}
            >
              Free only
            </button>
          </div>
          <Pill
            label="Look"
            options={LOOKS}
            value={lookChoice}
            onChange={changeLook}
          />
        </div>
      )}
    </dialog>
  )
}

export default SwitchSheet
