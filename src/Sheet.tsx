import {
  useId,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react'

interface SheetProps {
  open: boolean
  title: string
  opener: RefObject<HTMLButtonElement | null>
  close: () => void
  children: ReactNode
}

export type { SheetProps }

export default function Sheet({
  open,
  title,
  opener,
  close,
  children,
}: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const titleId = useId()

  useLayoutEffect(() => {
    const element = dialog.current
    if (!open || !element) return
    const trigger = opener.current
    element.showModal()
    heading.current?.focus()
    return () => {
      element.close()
      trigger?.focus()
    }
  }, [open, opener])

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClose={(event) => {
        if (!event.currentTarget.open) close()
      }}
      onClick={(event) => event.target === event.currentTarget && close()}
    >
      {open && (
        <div className="sheet-inside">
          <div className="sheet-top">
            <h2 id={titleId} ref={heading} tabIndex={-1}>
              {title}
            </h2>
            <button type="button" className="picker-close" onClick={close}>
              Done
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}

export interface PillOption<T extends string> {
  value: T
  label: string
}

interface PillProps<T extends string> {
  label: string
  options: PillOption<T>[]
  value: T
  onChange: (value: T) => void
}

export function Pill<T extends string>({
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
