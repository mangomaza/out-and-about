import { expect, test, type Locator, type Page } from '@playwright/test'
import { savedToShare } from '../src/shared-round.ts'
import { keyOf } from '../src/pick-key.ts'
import { storeSaved } from '../src/saved.ts'
import type { Place, Suburb } from '../src/place.ts'
import type { Event, EventsFile } from '../src/event.ts'
import type { WeatherFile } from '../src/weather.ts'
import places from './fixtures/places.json' with { type: 'json' }
import events from './fixtures/events.json' with { type: 'json' }
import weather from './fixtures/weather.json' with { type: 'json' }
import { checkLayout } from './layout.ts'
import { slug } from './sizes.ts'

const here = { lat: -31.947, lon: 115.857 }
const now = new Date('2026-12-09T17:30:00+08:00')
// The Corner Bar has no listed hours, so its card says "Hours not listed" (ADR-062)
const cornerBar = places.places.find(({ id }) => id === 'node/20')
const saved = [places.places[0], events.events[0], cornerBar] as [
  Place,
  Event,
  Place,
]
const fixtures = {
  'places.json': places as { places: Place[]; suburbs: Suburb[] },
  'events.json': events as EventsFile,
  'weather.json': weather satisfies WeatherFile,
}

// Use the real storage writer without serialising its imported module into the page.
const savedStorage: Record<string, string> = {}
storeSaved(
  () => ({
    setItem: (key, value) => {
      savedStorage[key] = value
    },
  }),
  [
    { id: saved[0].id },
    { id: keyOf(saved[1]), ends: saved[1].end },
    { id: saved[2].id },
  ],
)

const shared = savedToShare('./', places.suburbs, here, saved, {
  mode: 'walk',
  when: 'now',
})
if (!shared) throw new Error('The fixtures must produce a shared list link')

type OpenScreen = (
  page: Page,
  activate: (locator: Locator) => Promise<void>,
) => Promise<void>

const tileOrigin = 'https://tiles.openfreemap.org'

async function mapReady(page: Page, map: Locator) {
  const drawable = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return gl !== null
  })
  if (!drawable) {
    await expect(map.locator('.problem')).toContainText(
      "This browser can't draw the map.",
    )
    test.info().annotations.push({
      type: 'WebGL 2 unavailable',
      description: test.info().project.name,
    })
    return false
  }

  await expect(map.locator('.map-view')).toBeVisible()
  await expect(map.locator('.map-loading')).toBeHidden({ timeout: 17_000 })
  await expect(map.locator('.map-view')).toBeVisible()
  return true
}

// The pin list is only on screen for the keyboard and VoiceOver, so it's opened the way they
// would, with Enter. A tap lands on the map under it in WebKit.
async function openPin(map: Locator) {
  const pin = map.locator('.map-list button').first()
  await pin.focus()
  await pin.press('Enter')
  await expect(map.locator('.map-card')).toBeVisible()
}

// The two free kids' events are about 6 km and 18.7 km from Northbridge.
const emptyWalk: OpenScreen = async (page, activate) => {
  await activate(page.getByRole('button', { name: "What's on", exact: true }))
  await activate(page.locator('.switch-line'))
  const sheet = page.getByRole('dialog', { name: 'How and when' })
  for (const name of ['Free only', 'With kids', 'Done'])
    await activate(sheet.getByRole('button', { name, exact: true }))
  await expect(page.locator('.nothing')).toContainText('within 2 km')
  await expect(page.locator('.widen button').first()).toHaveText(
    'Try Drive, 1 pick',
  )
  await expect(page.locator('.widen button').nth(1)).toHaveAccessibleName(
    /Try 25 km, 2 picks.*by car/,
  )
}

const screens: {
  name: string
  path?: string
  width?: 'wide' | 'narrow'
  saved?: boolean
  open: OpenScreen
}[] = [
  {
    name: 'Picks',
    open: async (page) => {
      await expect(page.locator('.deck-top .pick-picture')).toBeVisible()
      await expect(
        page.locator('footer').getByRole('link', { name: 'Visit Rockingham' }),
      ).toHaveAttribute('href', 'https://www.visitrockingham.com.au/events')
      await expect(page.locator('.deck-actions .deck-go')).toBeVisible()
    },
  },
  {
    name: 'Try 25 km',
    open: emptyWalk,
  },
  {
    name: 'End of Drive',
    open: async (page, activate) => {
      await emptyWalk(page, activate)
      await activate(page.getByRole('button', { name: 'Try Drive, 1 pick' }))
      await activate(page.getByRole('button', { name: 'Skip Story time' }))
      await expect(page.locator('.deck-end')).toContainText('within 15 km')
      await expect(page.locator('.widen button').first()).toHaveAccessibleName(
        /Try 25 km, 1 more.*by car/,
      )
    },
  },
  {
    name: 'Driving 25 km',
    open: async (page, activate) => {
      await emptyWalk(page, activate)
      await activate(page.getByRole('button', { name: /Try 25 km, 2 picks/ }))
      await expect(page.locator('.switch-line')).toHaveAccessibleName(
        /Driving 25 km\s*, Now\s*, Free only\s*, With kids/,
      )
      await expect(page.locator('.deck-top')).toContainText('Story time')
      await expect(page.locator('.deck-actions .deck-go')).toBeVisible()
      expect(
        await page.evaluate(() => localStorage.getItem('out-and-about:mode')),
      ).toBe('walk')
      const map = page.getByRole('region', { name: 'Map', exact: true })
      if ((await map.isVisible()) && (await mapReady(page, map)))
        await expect(map.locator('.map-list button')).toHaveCount(2)
    },
  },
  {
    name: 'Far away',
    path: './?at=-33.8688,151.2093',
    open: async (page) => {
      await expect(page.locator('.deck-top .pick-picture')).toBeVisible()
      await expect(page.locator('.deck-actions .deck-go')).toBeVisible()
      await expect(page.locator('.picks-why')).toContainText(
        "You're 3,290 km from Perth, so here's Northbridge.",
      )
    },
  },
  {
    name: 'How and when',
    open: async (page, activate) => {
      await activate(page.locator('.switch-line'))
      await expect(
        page.getByRole('dialog', { name: 'How and when' }),
      ).toBeVisible()
    },
  },
  {
    name: 'About',
    open: async (page, activate) => {
      await activate(page.getByRole('button', { name: 'About', exact: true }))
      await expect(page.getByRole('dialog', { name: 'About' })).toBeVisible()
    },
  },
  {
    name: 'Map',
    width: 'narrow',
    open: async (page, activate) => {
      await activate(page.getByRole('tab', { name: 'Map' }))
      const panel = page.getByRole('tabpanel', { name: 'Map' })
      if (await mapReady(page, panel)) await openPin(panel)
    },
  },
  {
    name: 'Saved',
    width: 'narrow',
    saved: true,
    open: async (page, activate) => {
      await activate(page.getByRole('tab', { name: 'Saved' }))
      await expect(page.locator('.saved-row')).toHaveCount(saved.length)
    },
  },
  {
    name: 'Wide Saved',
    width: 'wide',
    saved: true,
    open: async (page, activate) => {
      await activate(page.getByRole('tab', { name: 'Saved' }))
      await expect(page.locator('.saved-row')).toHaveCount(saved.length)
      const map = page.getByRole('region', { name: 'Map' })
      if (await mapReady(page, map)) {
        await expect(map.locator('.map-list button')).toHaveCount(saved.length)
        await expect(map.locator('.map-card')).toBeHidden()
        await openPin(map)
      }
    },
  },
  {
    name: 'Shared list',
    path: shared.url,
    open: async (page) => {
      await expect(page.locator('.shared')).toBeVisible()
      await expect(page.locator('.picks li')).toHaveCount(saved.length)
      await expect(
        page.locator('.picks').getByText('Hours not listed'),
      ).toBeVisible()
    },
  },
]

for (const look of ['day', 'night']) {
  for (const screen of screens) {
    test(`${look} / ${screen.name}`, async ({
      page,
      context,
      baseURL,
      hasTouch,
      browserName,
    }, testInfo) => {
      const wide = (page.viewportSize()?.width ?? 0) >= 1024
      test.skip(
        Boolean(screen.width) && screen.width !== (wide ? 'wide' : 'narrow'),
      )
      const size = String(testInfo.project.metadata.size)
      const label = `${size}, ${look === 'day' ? 'Day' : 'Night'}, ${screen.name}`
      if (!baseURL) throw new Error(label + ': preview URL is missing')
      const site = new URL(baseURL)
      try {
        await context.route('**/*', async (route) => {
          const url = new URL(route.request().url())
          if (url.origin === tileOrigin && url.pathname === '/planet') {
            await route.fulfill({
              headers: { 'access-control-allow-origin': '*' },
              json: {
                tilejson: '3.0.0',
                tiles: [tileOrigin + '/size-test/{z}/{x}/{y}.pbf'],
                attribution:
                  '<a href="https://openfreemap.org/">OpenFreeMap</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
              },
            })
            return
          }
          if (
            url.origin === tileOrigin &&
            /^\/(fonts|size-test)\/.*\.pbf$/.test(url.pathname)
          ) {
            await route.fulfill({
              status: 200,
              headers: { 'access-control-allow-origin': '*' },
              contentType: 'application/x-protobuf',
              body: '',
            })
            return
          }
          if (url.origin !== site.origin) {
            await route.abort()
            return
          }
          const file = Object.entries(fixtures).find(
            ([name]) => url.pathname === site.pathname + name,
          )
          if (file) await route.fulfill({ json: file[1] })
          else await route.continue()
        })
        await page.clock.setFixedTime(now)
        await page.addInitScript(
          ({ look, savedStorage }) => {
            localStorage.setItem('out-and-about:look', look)
            for (const [key, value] of Object.entries(savedStorage))
              localStorage.setItem(key, value)
          },
          { look, savedStorage: screen.saved ? savedStorage : {} },
        )
        await page.goto(screen.path ?? './')
        if (!screen.path)
          await expect(page.getByRole('tab', { name: 'Picks' })).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('data-look', look)
        await expect(page.getByText('Northbridge · 25° clear')).toBeVisible()
        if (wide) {
          await expect(page.getByRole('tab', { name: 'Map' })).toHaveCount(0)
          await expect(page.locator('.tabs')).toHaveCount(0)
          const map = page.getByRole('region', { name: 'Map' })
          await expect(map).toBeInViewport({ ratio: 0.99 })
          if (
            ['Picks', 'Shared list', 'Far away'].includes(screen.name) &&
            (await mapReady(page, map))
          ) {
            const pins = map.locator('.map-list button')
            if (screen.name === 'Shared list')
              await expect(pins).toHaveCount(saved.length)
            if (screen.name === 'Far away')
              await expect.poll(() => pins.count()).toBeGreaterThan(0)
          }
        }
        await screen.open(page, (locator) =>
          hasTouch ? locator.tap() : locator.click(),
        )
        await page.evaluate(async () => {
          await document.fonts.ready
          window.scrollTo({ top: 0, behavior: 'instant' })
        })
        const input = await page.evaluate(() => ({
          coarse: matchMedia('(pointer: coarse)').matches,
          noHover: matchMedia('(hover: none)').matches,
          wraps:
            getComputedStyle(document.querySelector('.moods') ?? document.body)
              .flexWrap === 'wrap',
          hasMoods: document.querySelector('.moods') !== null,
        }))
        expect
          .soft(input.coarse && input.noHover, `${label}: touch media queries`)
          .toBe(hasTouch)
        if (input.hasMoods)
          expect.soft(input.wraps, `${label}: mood wrapping`).toBe(!hasTouch)
        await checkLayout(
          page,
          label,
          hasTouch,
          ['Picks', 'Far away', 'Driving 25 km'].includes(screen.name),
        )
      } finally {
        await page.screenshot({
          path: `test-results/sizes/${browserName}/${slug(size)}-${look}-${slug(screen.name)}.png`,
          fullPage: true,
          animations: 'disabled',
          timeout: 5_000,
        })
      }
    })
  }
}
