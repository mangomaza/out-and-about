import { Fragment, useState } from 'react'
import type { Event } from './event.ts'
import { describeEvent, eventLabel } from './event-details.ts'
import {
  appleMapsUrl,
  describePick,
  describeSunset,
  googleMapsUrl,
  kindLabel,
  photoCredit,
  shareData,
} from './pick-details.ts'
import type { Photo, Place } from './place.ts'
import type { Mode } from './ranking.ts'
import Scene from './Scene.tsx'
import { describeOpening, type When } from './switches.ts'

interface CardText {
  label: string
  detail: string
  href: string
  opens: string
}

// An event with a listing opens it, since you need to know what it is and when before you go.
// Anything else searches the maps for it, and an event for its venue. A beach or a lookout gets the
// sunset time when it's coming up.
function cardText(
  pick: Place | Event,
  km: number,
  mode: Mode,
  when: When,
  now: Date,
  sunset: Date | undefined,
): CardText {
  if ('venue' in pick) {
    return {
      label: eventLabel(pick),
      detail: describeEvent(pick, km, now),
      href: pick.url ?? googleMapsUrl(pick),
      opens: pick.url ? 'its listing' : 'Google Maps',
    }
  }
  return {
    label: kindLabel(pick.kind),
    detail: describePick(
      km,
      mode,
      describeOpening(pick, when, now) ?? describeSunset(pick.kind, sunset),
    ),
    href: googleMapsUrl(pick),
    opens: 'Google Maps',
  }
}

function PhotoCredit({ photo }: { photo: Photo }) {
  return (
    <p className="pick-credit">
      {photoCredit(photo).map((part, index) => (
        <Fragment key={index}>
          {typeof part === 'string' ? (
            part
          ) : (
            <a href={part.href} target="_blank" rel="noreferrer">
              {part.text}
            </a>
          )}
        </Fragment>
      ))}
    </p>
  )
}

// iPhones and most phones have a share sheet. Where there isn't one, there's no button.
const canShare =
  typeof navigator !== 'undefined' && typeof navigator.share === 'function'

function ShareButton({ name, url }: { name: string; url: string }) {
  const share = () => {
    // Closing the sheet without sending counts as a failure, and there's nothing to tell anyone
    navigator.share(shareData(name, url)).catch(() => undefined)
  }
  return (
    <button
      type="button"
      className="pick-share"
      onClick={share}
      aria-label={`Share ${name}`}
    >
      Share
    </button>
  )
}

interface SaveButtonProps {
  name: string
  isSaved: boolean
  toggle: () => void
}

// A toggle with the same name either way, so VoiceOver reads "Save Kings Park" and then whether it's
// on. It sits outside the card's link like Share, so a tap saves it rather than opening the maps.
function SaveButton({ name, isSaved, toggle }: SaveButtonProps) {
  return (
    <button
      type="button"
      className="pick-save"
      aria-pressed={isSaved}
      aria-label={`Save ${name}`}
      onClick={toggle}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 20.2c-3-1.9-8.4-5.8-8.4-10.9a4.2 4.2 0 0 1 8.4-1.7 4.2 4.2 0 0 1 8.4 1.7c0 5.1-5.4 9-8.4 10.9z" />
      </svg>
    </button>
  )
}

interface PickCardProps {
  pick: Place | Event
  km: number
  mode: Mode
  when: When
  now: Date
  // Only while the sunset's coming up for Now (ADR-017)
  sunset?: Date
  isSaved: boolean
  toggleSaved: () => void
}

function PickCard({
  pick,
  km,
  mode,
  when,
  now,
  sunset,
  isSaved,
  toggleSaved,
}: PickCardProps) {
  // A photo the phone has never seen can't load offline, so it falls back to the kind's scene
  const [photoFailed, setPhotoFailed] = useState(false)
  const photo = 'photo' in pick && !photoFailed ? pick.photo : undefined
  const { label, detail, href, opens } = cardText(
    pick,
    km,
    mode,
    when,
    now,
    sunset,
  )

  return (
    <li className="pick" data-kind={pick.kind}>
      <a
        className="pick-main"
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={`${pick.name}, ${label}, ${detail}, in ${opens}`}
      >
        {photo ? (
          <span className="pick-picture">
            <img
              src={`${import.meta.env.BASE_URL}${photo.src}`}
              width={photo.width}
              height={photo.height}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setPhotoFailed(true)}
            />
          </span>
        ) : (
          <Scene kind={pick.kind} />
        )}
        <span className="pick-kind">{label}</span>
        <h2 className="pick-name">{pick.name}</h2>
        <span className="pick-detail">{detail}</span>
      </a>
      <SaveButton name={pick.name} isSaved={isSaved} toggle={toggleSaved} />
      <span className="pick-links">
        {canShare && <ShareButton name={pick.name} url={href} />}
        <a
          className="pick-apple"
          href={appleMapsUrl(pick)}
          target="_blank"
          rel="noreferrer"
          aria-label={`${pick.name} in Apple Maps`}
        >
          Apple Maps
        </a>
      </span>
      {photo && <PhotoCredit photo={photo} />}
    </li>
  )
}

export default PickCard
