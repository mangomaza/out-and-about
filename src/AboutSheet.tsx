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
          Kinds take turns, closest first. Places with listed hours come before
          others of their kind that usually open then. Later starts, sunset,
          rain, heat and the dark can shift the order.
        </p>
        <p className="about-note">
          Places come from © OpenStreetMap contributors (ODbL), Overture Maps
          Foundation (CDLA Permissive 2.0) and All the Places (CC0).
        </p>
      </div>
      <div className="sheet-row">
        <h3 className="sheet-label">Your location</h3>
        <p>
          The app works out your picks on this device. The map's tiles come from
          OpenFreeMap, which sees roughly the area you're looking at.
        </p>
      </div>
    </Sheet>
  )
}

export default AboutSheet
