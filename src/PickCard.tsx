import { Fragment, useState } from 'react'
import { describeAfter, type After } from './after.ts'
import type { Event } from './event.ts'
import { describeEvent, eventLabel } from './event-details.ts'
import { describeFacilities, type AboutLine } from './facilities.ts'
import Icon from './icons/Icon.tsx'
import { describeOnHere } from './on-here.ts'
import {
  appleDirectionsUrl,
  canShare,
  describePick,
  describeSunset,
  googleDirectionsUrl,
  googleMapsUrl,
  openFor,
  photoCredit,
  placeLabel,
  shareData,
  shareUrlFor,
} from './pick-details.ts'
import type { Photo, Place } from './place.ts'
import type { Mode } from './ranking.ts'
import Scene from './Scene.tsx'
import { sceneFor } from './scene-for.ts'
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

// Where it opens comes from openFor, the same as Let's go under the deck, so it's directions the way
// the switch says. A beach or a lookout gets the sunset time when it's coming up.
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
      ...openFor(pick, mode),
    }
  }
  return {
    label: placeLabel(pick),
    detail: describePick(
      km,
      mode,
      describeOpening(pick, when, now) ?? describeSunset(pick.kind, sunset),
    ),
    ...openFor(pick, mode),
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

// A photo the phone has never seen can't load offline, so it falls back to the kind's scene
function usePhoto(pick: Place | Event) {
  const [failed, setFailed] = useState(false)
  return {
    photo: 'photo' in pick && !failed ? pick.photo : undefined,
    fail: () => setFailed(true),
  }
}

interface PictureProps {
  pick: Place | Event
  photo?: Photo
  fail: () => void
}

// The place's photo with the soft grade over it, or the drawn scene for its kind or event type, which gets none
// (ADR-031). The next card on the deck is drawn behind the top one, so its photo's already in by the
// time it comes up.
function Picture({ pick, photo, fail }: PictureProps) {
  if (!photo) return <Scene scene={sceneFor(pick)} />
  return (
    <span className="pick-picture pick-photo">
      <img
        src={`${import.meta.env.BASE_URL}${photo.src}`}
        width={photo.width}
        height={photo.height}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={fail}
      />
    </span>
  )
}

// "After: Gelare, ice cream · 200 m · till 10 pm" under an outdoor pick (ADR-020). VoiceOver
// gets the whole line as the link's name, so the text around the link is hidden from it to save
// reading it twice. The comma goes with the name, so it never starts the second line.
function AfterLine({ after }: { after: After }) {
  const { name, kind, detail, label } = describeAfter(after)
  return (
    <p className="pick-after">
      <span aria-hidden="true">After: </span>
      <span className="pick-after-name">
        <a
          href={googleMapsUrl(after.place)}
          target="_blank"
          rel="noreferrer"
          aria-label={label}
        >
          {name}
        </a>
        <span aria-hidden="true">, </span>
      </span>
      <span aria-hidden="true">
        <span className="pick-after-kind">{kind}</span> · {detail}
      </span>
    </p>
  )
}

export function ShareButton({ name, url }: { name: string; url: string }) {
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

export function PickWays({ pick, mode }: { pick: Place | Event; mode: Mode }) {
  return (
    <div className="pick-ways">
      <span>Or by</span>
      <a
        href={googleDirectionsUrl(pick, 'transit')}
        target="_blank"
        rel="noreferrer"
        aria-label={`Train or bus to ${pick.name}, in Google Maps`}
        draggable={false}
      >
        <Icon name="transit" />
        Train or bus
      </a>
      <a
        href={appleDirectionsUrl(pick, mode)}
        target="_blank"
        rel="noreferrer"
        aria-label={`Directions to ${pick.name} in Apple Maps`}
        draggable={false}
      >
        Apple Maps
      </a>
    </div>
  )
}

export function PickKind({
  kind,
  label,
}: {
  kind: Place['kind']
  label: string
}) {
  return (
    <span className="pick-kind">
      <Icon name={kind} />
      {label}
    </span>
  )
}

export function PickGo({
  name,
  href,
  opens,
}: {
  name: string
  href: string
  opens: string
}) {
  return (
    <a
      className="deck-go"
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`Let's go to ${name}, in ${opens}`}
    >
      Let's go
      <Icon name="go" />
    </a>
  )
}

export function PickActionSave({ name, isSaved, toggle }: SaveButtonProps) {
  return (
    <button
      type="button"
      className="deck-round deck-save"
      aria-pressed={isSaved}
      aria-label={`Save ${name}`}
      onClick={toggle}
    >
      <Icon name={isSaved ? 'saved-fill' : 'saved'} />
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
      <Icon name={isSaved ? 'saved-fill' : 'saved'} />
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
  // On the deck the card isn't a link, since Let's go and the heart sit in the row under it
  // (ADR-031). In a list, like a shared link's, it's the link it's always been.
  inDeck?: boolean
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
  inDeck = false,
}: PickCardProps) {
  const { photo, fail } = usePhoto(pick)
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
  const content = (
    <>
      <Picture pick={pick} photo={photo} fail={fail} />
      <PickKind kind={pick.kind} label={label} />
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
    </>
  )
  const Card = inDeck ? 'div' : 'li'

  return (
    <Card className="pick" data-kind={pick.kind}>
      {inDeck ? (
        <div className="pick-main">{content}</div>
      ) : (
        <a
          className="pick-main"
          href={href}
          target="_blank"
          rel="noreferrer"
          aria-label={`${pick.name}, ${label}, ${detail}${spoken}, in ${opens}`}
        >
          {content}
        </a>
      )}
      {!inDeck && (
        <SaveButton name={pick.name} isSaved={isSaved} toggle={toggleSaved} />
      )}
      {canShare && (
        <span className="pick-links">
          <ShareButton name={pick.name} url={shareUrlFor(pick)} />
        </span>
      )}
      <PickWays pick={pick} mode={mode} />
      {after && <AfterLine after={after} />}
      {photo && <PhotoCredit photo={photo} />}
    </Card>
  )
}

interface SavedRowProps {
  pick: Place | Event
  km: number
  mode: Mode
  when: When
  now: Date
  sunset?: Date
  // Taken off the list since the tab opened, so it stays dimmed with Undo until the tab opens again
  // (ADR-021)
  removed: boolean
  toggleSaved: () => void
}

// One line of the Saved tab: a small picture, the kind, the name and the detail, opening the
// same link the card does, with remove on the end
export function SavedRow({
  pick,
  km,
  mode,
  when,
  now,
  sunset,
  removed,
  toggleSaved,
}: SavedRowProps) {
  const { photo, fail } = usePhoto(pick)
  const { label, detail, href, opens } = cardText(
    pick,
    km,
    mode,
    when,
    now,
    sunset,
  )
  return (
    <li className="saved-row" data-kind={pick.kind} data-removed={removed}>
      <a className="saved-main" href={href} target="_blank" rel="noreferrer">
        <Picture pick={pick} photo={photo} fail={fail} />
        <span className="saved-words">
          <span className="saved-kind">{label}</span>
          <h3 className="saved-name">{pick.name}</h3>
          <span className="saved-detail">{detail}</span>
          <span className="visually-hidden">, in {opens}</span>
        </span>
      </a>
      <button
        type="button"
        className="saved-remove"
        aria-label={
          removed ? `Undo removing ${pick.name}` : `Remove ${pick.name}`
        }
        onClick={toggleSaved}
      >
        {removed ? 'Undo' : <Icon name="skip" />}
      </button>
      {photo && <PhotoCredit photo={photo} />}
    </li>
  )
}

export default PickCard
