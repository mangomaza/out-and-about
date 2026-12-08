import type { LookChoice } from './look.ts'
import Sheet, { Pill, type PillOption, type SheetProps } from './Sheet.tsx'

const LOOKS: PillOption<LookChoice>[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'day', label: 'Day' },
  { value: 'night', label: 'Night' },
]

interface AboutSheetProps extends Pick<
  SheetProps,
  'open' | 'opener' | 'close'
> {
  lookChoice: LookChoice
  changeLook: (choice: LookChoice) => void
}

function AboutSheet({ lookChoice, changeLook, ...sheet }: AboutSheetProps) {
  return (
    <Sheet title="About" {...sheet}>
      <div className="sheet-row">
        <Pill
          label="Look"
          options={LOOKS}
          value={lookChoice}
          onChange={changeLook}
        />
        <p className="about-note">
          Auto is the day look from sunrise and the night look from sunset, by
          Perth's sun.
        </p>
      </div>
      <div className="sheet-row">
        <h3 className="sheet-label">How picks are chosen</h3>
        <p>
          Closest first, taking turns between kinds when there's a mix, and
          things you can go to sooner before ones that start later. Sunset,
          rain, heat or the dark can shift the order.
        </p>
      </div>
      <div className="sheet-row">
        <h3 className="sheet-label">Your location</h3>
        <p>
          The picks are worked out on your phone, so where you are stays on it.
          The Map tab's tiles come from OpenFreeMap, which sees roughly the area
          you're looking at.
        </p>
      </div>
    </Sheet>
  )
}

export default AboutSheet
