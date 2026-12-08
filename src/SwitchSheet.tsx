import { weekendName } from './event-filters.ts'
import type { Mode } from './ranking.ts'
import type { When } from './switches.ts'
import type { Choices } from './widen.ts'

import Sheet, { Pill, type PillOption, type SheetProps } from './Sheet.tsx'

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

interface SwitchSheetProps extends Pick<
  SheetProps,
  'open' | 'opener' | 'close'
> {
  choices: Choices
  now: Date
  saved: boolean
  change: (next: Partial<Choices>) => void
}

function SwitchSheet({
  choices,
  now,
  saved,
  change,
  ...sheet
}: SwitchSheetProps) {
  return (
    <Sheet title="How and when" {...sheet}>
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
      {!saved && (
        <>
          <div className="sheet-row" role="group" aria-label="Price">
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
          <div className="sheet-row" role="group" aria-label="Who">
            <span className="sheet-label" aria-hidden="true">
              Who
            </span>
            <button
              type="button"
              className="chip"
              aria-pressed={choices.withKids}
              onClick={() => change({ withKids: !choices.withKids })}
            >
              With kids
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}

export default SwitchSheet
