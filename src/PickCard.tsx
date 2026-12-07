import { Fragment, useState } from 'react'
import { describeAfter, type After } from './after.ts'
import type { Event } from './event.ts'
import { describeEvent, eventLabel } from './event-details.ts'
import { describeFacilities } from './facilities.ts'
import Icon from './icons/Icon.tsx'
import {
  appleDirectionsUrl,
  describePick,
  describeSunset,
  googleDirectionsUrl,
  googleMapsUrl,
  kindLabel,
  openFor,
  photoCredit,
  shareData,
  shareUrlFor,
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
    label: kindLabel(pick.kind),
    detail: describePick(
      km,
      mode,
      describeOpening(pick, when, now) ?? describeSunset(pick.kind, sunset),
    ),
    ...openFor(pick, mode),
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

// The place's photo with the soft grade over it, or the drawn scene for its kind, which gets none
// (ADR-031). The next card on the deck is drawn behind the top one, so its photo's already in by the
// time it comes up.
function Picture({ pick, photo, fail }: PictureProps) {
  if (!photo) return <Scene kind={pick.kind} />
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
  const facilities =
    'venue' in pick ? undefined : describeFacilities(pick.facilities)
  const spokenFacilities = facilities ? `, ${facilities.spoken}` : ''
  const about = (
    <>
      <Picture pick={pick} photo={photo} fail={fail} />
      <span className="pick-kind">
        <Icon name={pick.kind} />
        {label}
      </span>
      <h2 className="pick-name">{pick.name}</h2>
      <span className="pick-detail">{detail}</span>
      {facilities && <span className="pick-facilities">{facilities.line}</span>}
    </>
  )
  const Card = inDeck ? 'div' : 'li'

  return (
    <Card className="pick" data-kind={pick.kind}>
      {inDeck ? (
        <div className="pick-main">{about}</div>
      ) : (
        <a
          className="pick-main"
          href={href}
          target="_blank"
          rel="noreferrer"
          aria-label={`${pick.name}, ${label}, ${detail}${spokenFacilities}, in ${opens}`}
        >
          {about}
        </a>
      )}
      {!inDeck && (
        <SaveButton name={pick.name} isSaved={isSaved} toggle={toggleSaved} />
      )}
      <span className="pick-links">
        {canShare && <ShareButton name={pick.name} url={shareUrlFor(pick)} />}
        <a
          className="pick-apple"
          href={appleDirectionsUrl(pick, mode)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Directions to ${pick.name} in Apple Maps`}
          draggable={false}
        >
          Apple Maps
        </a>
      </span>
      {/* Quieter than Let's go, for the times walking's too far and there's no car (ADR-007) */}
      <a
        className="pick-transit"
        href={googleDirectionsUrl(pick, 'transit')}
        target="_blank"
        rel="noreferrer"
        aria-label={`Train or bus to ${pick.name}, in Google Maps`}
        draggable={false}
      >
        <Icon name="transit" />
        Train or bus
      </a>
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

// One line of the Saved tab: a small picture, the name and the detail, opening the same link the
// card does, with remove on the end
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
          <h3 className="saved-name">{pick.name}</h3>
          <span className="saved-detail">{detail}</span>
          <span className="visually-hidden">
            , {label}, in {opens}
          </span>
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
