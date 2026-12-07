import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { afterFor } from './after.ts'
import { announce } from './announce.ts'
import {
  addsSomething,
  deckOf,
  describeTop,
  pass,
  startAgain,
  viewDeck,
  type Passed,
} from './deck.ts'
import { distanceKm, type LatLon } from './distance.ts'
import type { Event } from './event.ts'
import { weekendName } from './event-filters.ts'
import Icon from './icons/Icon.tsx'
import { inMood } from './mood.ts'
import PickCard from './PickCard.tsx'
import { eventsAtPlaces } from './on-here.ts'
import { kindLabel, openFor } from './pick-details.ts'
import { keyOf } from './pick-key.ts'
import type { Place } from './place.ts'
import { roundsOf } from './ranking.ts'
import { sunTimes } from './sun.ts'
import { conditionsFor, eventsFor, placesFor } from './switches.ts'
import { useSwipe } from './use-swipe.ts'
import type { Forecast, WeatherFile } from './weather.ts'
import { describeOrder } from './why-this-order.ts'
import {
  describeEnd,
  describeNothing,
  wideningsFor,
  type Choices,
  type Widening,
} from './widen.ts'

const WIDEN_LABELS: Record<Widening, (now: Date) => string> = {
  drive: () => 'Try Drive',
  tonight: () => 'Try tonight',
  weekend: (now) => `Try ${weekendName(now).toLowerCase()}`,
  'paid too': () => 'Show paid ones too',
  'all kinds': () => 'Show all kinds',
}

interface WidenButtonsProps {
  widenings: { widening: Widening; choices: Choices }[]
  now: Date
  choose: (choices: Choices) => void
}

function WidenButtons({ widenings, now, choose }: WidenButtonsProps) {
  return widenings.map(({ widening, choices: wider }) => (
    <button
      key={widening}
      type="button"
      className="retry"
      onClick={() => choose(wider)}
    >
      {WIDEN_LABELS[widening](now)}
    </button>
  ))
}

// The coral Save and teal Skip that fade in on the top card as it's dragged. They're only a picture
// of what letting go will do, and the buttons under the deck say it in words.
function Stamps() {
  return (
    <>
      <span className="stamp stamp-save" aria-hidden="true">
        Save
      </span>
      <span className="stamp stamp-skip" aria-hidden="true">
        Skip
      </span>
    </>
  )
}

interface PicksProps {
  places: Place[]
  events: Event[]
  here: LatLon
  choices: Choices
  now: Date
  // Null when weather.json didn't load (ADR-019)
  weather: WeatherFile | null
  forecast?: Forecast
  choose: (choices: Choices) => void
  savedIds: ReadonlySet<string>
  toggleSaved: (pick: Place | Event) => void
}

// The Picks tab, one card at a time (ADR-031). App gives this a key per choice and location, so a
// new one starts back at the top of a new deck.
function Picks({
  places,
  events,
  here,
  choices,
  now,
  weather,
  forecast,
  choose,
  savedIds,
  toggleSaved,
}: PicksProps) {
  // Sunrise and sunset where the picks are measured from, on the same clock as the picks, so the
  // sunset and after dark rules move on when the app comes back after a while (ADR-017)
  const sun = useMemo(() => sunTimes(now, here), [now, here])
  // Places and events go round in the same rounds, since an event has a kind and a position too, and
  // the deck is the rounds one after another. With a mood chosen, only its kinds go in.
  const roundsFor = useCallback(
    (wanted: Choices) => {
      const conditions = conditionsFor(wanted.when, now, sun, forecast)
      return roundsOf<Place | Event>(
        inMood(
          [
            ...placesFor(places, wanted, now, sun, conditions),
            ...eventsFor(events, wanted, now),
          ],
          wanted,
        ),
        here,
        wanted.mode,
        conditions,
        wanted.mood !== 'all',
      )
    },
    [places, events, now, sun, forecast, here],
  )
  const conditions = conditionsFor(choices.when, now, sun, forecast)
  // A wet sunset gets no sunset time on its cards, since it gets no boost either
  const sunset = conditions === 'sunset' ? sun.sunset : undefined
  const rounds = useMemo(() => roundsFor(choices), [roundsFor, choices])
  const order = useMemo(() => deckOf(rounds), [rounds])
  // What's on at the places, from the same events the switches would show (ADR-026)
  const onAtPlaces = useMemo(
    () => eventsAtPlaces(eventsFor(events, choices, now), places),
    [events, choices, now, places],
  )
  const [passed, setPassed] = useState<Passed[]>([])
  const { top, next, position, total } = viewDeck(order, passed, keyOf)
  const topIsSaved = top ? savedIds.has(keyOf(top)) : false

  const deck = useRef<HTMLElement>(null)
  const end = useRef<HTMLDivElement>(null)
  // Set when focus was on the card that went, so it can go to the one that came up
  const refocus = useRef(false)
  const topCard = useRef<HTMLElement>(null)
  const { fling, handlers } = useSwipe(
    topCard,
    (outcome) => {
      if (outcome === 'saved' && top && !savedIds.has(keyOf(top))) {
        toggleSaved(top)
      }
    },
    (outcome) => {
      if (!top) return
      refocus.current = Boolean(deck.current?.contains(document.activeElement))
      setPassed((current) => pass(current, keyOf(top), outcome))
    },
  )

  const widenings = top
    ? []
    : wideningsFor(choices, (wider) =>
        total === 0
          ? roundsFor(wider).length > 0
          : addsSomething(deckOf(roundsFor(wider)), order, keyOf),
      )
  const isSaved = (key: string) => savedIds.has(key)
  const again = startAgain(passed, isSaved)
  const canStartAgain = again.length < passed.length
  const spoken = top
    ? describeTop(top.name, kindLabel(top.kind), position, total)
    : total > 0
      ? describeEnd(choices, total, now)
      : describeNothing(choices, widenings.length > 0, now)
  // When the deck first shows and each time a new card comes up
  useEffect(() => announce(spoken), [spoken])

  const topKey = top && keyOf(top)
  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    // The card that had focus has gone, and the buttons under it go at the end of the deck
    const lost =
      !document.activeElement || document.activeElement === document.body
    if (lost) (topCard.current ?? end.current)?.focus()
  }, [topKey])

  // Left and right do Skip and Save from anywhere in the deck, like a swipe
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!top || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      fling(event.key === 'ArrowLeft' ? 'skipped' : 'saved')
    }
  }

  if (total === 0) {
    return (
      <div className="nothing">
        <p>{spoken}</p>
        {widenings.length > 0 && (
          <div className="widen">
            <WidenButtons widenings={widenings} now={now} choose={choose} />
          </div>
        )}
      </div>
    )
  }

  const card = (pick: Place | Event) => (
    <PickCard
      pick={pick}
      km={distanceKm(here, pick)}
      mode={choices.mode}
      when={choices.when}
      now={now}
      sunset={sunset}
      after={afterFor(pick, places, [pick.id], choices, now)}
      weather={weather}
      onHere={'venue' in pick ? undefined : onAtPlaces.get(pick.id)}
      isSaved={savedIds.has(keyOf(pick))}
      toggleSaved={() => toggleSaved(pick)}
      inDeck
    />
  )
  const go = top && openFor(top, choices.mode)
  // Why the cards are in this order, from the round the top card came from (ADR-031)
  const topRound = top ? rounds.findIndex((round) => round.includes(top)) : -1
  const why =
    topRound >= 0 &&
    describeOrder(
      rounds[topRound].map(({ kind }) => kind),
      conditions,
      topRound,
      sunset,
    )

  return (
    <section
      ref={deck}
      className="deck"
      aria-label="Picks, swipe or use the arrow keys"
      onKeyDown={onKeyDown}
    >
      {why && <p className="picks-why">{why}</p>}
      <div className="deck-stack">
        {/* Behind the top card and drawn first, so its photo's in by the time it comes up. Keyed by
            the pick, so it's the same element that moves up and the step up can be animated. */}
        {next && (
          <article
            key={keyOf(next)}
            className="deck-card deck-next"
            aria-hidden="true"
            inert
          >
            <Stamps />
            {card(next)}
          </article>
        )}
        {top ? (
          <article
            key={keyOf(top)}
            ref={topCard}
            className="deck-card deck-top"
            aria-label={top.name}
            tabIndex={-1}
            {...handlers}
          >
            <Stamps />
            {card(top)}
          </article>
        ) : (
          <div ref={end} className="deck-card deck-end" tabIndex={-1}>
            <p>{spoken}</p>
            <div className="widen">
              <WidenButtons widenings={widenings} now={now} choose={choose} />
              {canStartAgain && (
                <button
                  type="button"
                  className="start-again"
                  onClick={() => setPassed(again)}
                >
                  Start again
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      {top && go && (
        <div className="deck-actions">
          <button
            type="button"
            className="deck-round"
            aria-label={`Skip ${top.name}`}
            onClick={() => fling('skipped')}
          >
            <Icon name="skip" />
          </button>
          <a
            className="deck-go"
            href={go.href}
            target="_blank"
            rel="noreferrer"
            aria-label={`Let's go to ${top.name}, in ${go.opens}`}
          >
            Let's go
            <Icon name="go" />
          </a>
          {/* The same toggle as the heart on a listed card. A saved card that's back on the deck
              comes off the list with it and stays put. */}
          <button
            type="button"
            className="deck-round deck-save"
            aria-label={`Save ${top.name}`}
            aria-pressed={topIsSaved}
            onClick={() => (topIsSaved ? toggleSaved(top) : fling('saved'))}
          >
            <Icon name={topIsSaved ? 'saved-fill' : 'saved'} />
          </button>
        </div>
      )}
    </section>
  )
}

export default Picks
