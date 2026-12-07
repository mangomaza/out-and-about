import {
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type Ref,
} from 'react'
import type { Suburb } from './place.ts'
import { matchSuburbs } from './spot.ts'

interface SearchProps {
  ref: Ref<HTMLInputElement>
  suburbs: Suburb[]
  pick: (suburb: Suburb) => void
  backToLocation: () => void
  close: () => void
}

// Only there while the picker's open, so it starts empty every time
function Search({ ref, suburbs, pick, backToLocation, close }: SearchProps) {
  const [typed, setTyped] = useState('')
  const matches = matchSuburbs(suburbs, typed)

  // Go on the phone's keyboard picks the top match
  const pickFirst = (event: FormEvent) => {
    event.preventDefault()
    if (matches.length > 0) pick(matches[0])
  }

  return (
    <div className="picker-inside">
      <form className="picker-search" onSubmit={pickFirst}>
        <label id="picker-label" htmlFor="picker-field">
          Search a suburb
        </label>
        <button type="button" className="picker-close" onClick={close}>
          Close
        </button>
        <input
          ref={ref}
          id="picker-field"
          type="search"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder="Like Fremantle or Joondalup"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
        />
      </form>
      {/* Safari drops the list role once list-style is none */}
      <ul className="picker-list" role="list">
        <li>
          <button
            type="button"
            className="picker-here"
            onClick={backToLocation}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M13.5 2.5 2.5 7.2l5.2 1.1 1.1 5.2z" />
            </svg>
            Use my location
          </button>
        </li>
        {matches.map((suburb) => (
          <li key={suburb.name}>
            <button type="button" onClick={() => pick(suburb)}>
              {suburb.name}
            </button>
          </li>
        ))}
      </ul>
      {typed.trim() && matches.length === 0 && (
        <p className="picker-none">Nothing in Perth by that name.</p>
      )}
    </div>
  )
}

type SpotPickerProps = Omit<SearchProps, 'ref'> & { open: boolean }

// A native modal dialog, so VoiceOver can't wander onto the page behind it, Escape works and it sits
// above the tab bar without a z-index. Whether it's open is React's call. Every way out goes through
// close, since headless Chrome stops firing the dialog's close event after the second Escape.
function SpotPicker({ open, close, ...search }: SpotPickerProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLInputElement>(null)

  useLayoutEffect(() => {
    const element = dialog.current
    if (!open || !element) return
    element.showModal()
    field.current?.focus()
    return () => element.close()
  }, [open])

  return (
    <dialog
      ref={dialog}
      className="picker"
      aria-labelledby="picker-label"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClose={close}
      // A tap on the dimmed page around it lands on the dialog itself
      onClick={(event) => event.target === event.currentTarget && close()}
    >
      {open && <Search ref={field} close={close} {...search} />}
    </dialog>
  )
}

export default SpotPicker
