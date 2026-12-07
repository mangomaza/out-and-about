import { Fragment, useState } from 'react'
import { describeAfter, type After } from './after.ts'
import type { Event } from './event.ts'
import { describeEvent, eventLabel } from './event-details.ts'
import { describeFacilities, type AboutLine } from './facilities.ts'
import { describeOnHere } from './on-here.ts'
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
import { describeSea } from './sea.ts'
import { describeOpening, type When } from './switches.ts'
import { describeWalk } from './walk-details.ts'
import type { WeatherFile } from './weather.ts'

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

// How long a walk is, what's at a park or beach and the sea at a beach, a line each (ADR-024,
// ADR-027, ADR-028)
function aboutLines(
  pick: Place | Event,
  when: When,
  now: Date,
  weather: WeatherFile | null | undefined,
): AboutLine[] {
  if ('venue' in pick) return []
  const lines = [
    pick.walk && describeWalk(pick.walk),
    describeFacilities(pick.facilities),
    pick.sea && weather ? describeSea(weather, pick, when, now) : undefined,
  ]
  return lines.filter((line) => line !== undefined)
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

// "After: Gelare, ice cream · 200 m · till 10 pm" under an outdoor pick (ADR-020). VoiceOver
// gets the whole line as the link's name, so the text around the link is hidden from it to save
// reading it twice.
function AfterLine({ after }: { after: After }) {
  const { kind, detail, label } = describeAfter(after)
  return (
    <p className="pick-after">
      <span aria-hidden="true">After: </span>
      <a
        href={googleMapsUrl(after.place)}
        target="_blank"
        rel="noreferrer"
        aria-label={label}
      >
        {after.place.name}
      </a>
      <span aria-hidden="true">
        , <span className="pick-after-kind">{kind}</span> · {detail}
      </span>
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
  // Somewhere open a short walk away, for an outdoor pick (ADR-020)
  after?: After
  // For the sea at a beach (ADR-028)
  weather?: WeatherFile | null
  // The soonest event on at a place, when its venue is the place (ADR-026)
  onHere?: Event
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
  after,
  weather,
  onHere,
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
  // Information about the place, so it's inside the card's link and in its name (ADR-024)
  const on = onHere && describeOnHere(onHere, now)
  const about = aboutLines(pick, when, now, weather)
  const spoken = [on, ...about.map(({ spoken }) => spoken)]
    .filter(Boolean)
    .map((part) => `, ${part}`)
    .join('')

  return (
    <li className="pick" data-kind={pick.kind}>
      <a
        className="pick-main"
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={`${pick.name}, ${label}, ${detail}${spoken}, in ${opens}`}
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
        {on && <span className="pick-on">{on}</span>}
        {about.length > 0 && (
          <span className="pick-facilities">
            {about.map(({ line }) => (
              <span key={line}>{line}</span>
            ))}
          </span>
        )}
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
      {after && <AfterLine after={after} />}
      {photo && <PhotoCredit photo={photo} />}
    </li>
  )
}

export default PickCard
