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
const saved = [places.places[0], events.events[0]] as [Place, Event]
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
  [{ id: saved[0].id }, { id: keyOf(saved[1]), ends: saved[1].end }],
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

const screens: { name: string; path?: string; open: OpenScreen }[] = [
  {
    name: 'Picks',
    open: async (page) => {
      await expect(page.locator('.deck-top .pick-picture')).toBeVisible()
      await expect(page.locator('.deck-actions .deck-go')).toBeVisible()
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
    open: async (page, activate) => {
      await activate(page.getByRole('tab', { name: 'Map' }))
      const panel = page.getByRole('tabpanel', { name: 'Map' })
      // Tiled basemap requests are blocked. Use the keyboard pin list when the map
      // can start, and verify the app's settled fallback if it cannot.
      const pin = panel.locator('.map-list button').first()
      const map = panel.locator('.map-view')
      await expect(panel.locator('.map-view, .problem')).toBeVisible()
      await expect(panel.locator('.map-loading')).toBeHidden({
        timeout: 17_000,
      })
      if (await map.isVisible()) {
        await pin.focus()
        await activate(pin)
        await expect(panel.locator('.map-card')).toBeVisible()
      } else {
        await expect(panel.locator('.problem')).toBeVisible()
      }
    },
  },
  {
    name: 'Saved',
    open: async (page, activate) => {
      await activate(page.getByRole('tab', { name: 'Saved' }))
      await expect(page.locator('.saved-row')).toHaveCount(2)
    },
  },
  {
    name: 'Shared list',
    path: shared.url,
    open: async (page) => {
      await expect(page.locator('.shared')).toBeVisible()
      await expect(page.locator('.picks li')).toHaveCount(2)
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
      const size = String(testInfo.project.metadata.size)
      const label = `${size}, ${look === 'day' ? 'Day' : 'Night'}, ${screen.name}`
      if (!baseURL) throw new Error(label + ': preview URL is missing')
      const site = new URL(baseURL)
      try {
        await context.route('**/*', async (route) => {
          const url = new URL(route.request().url())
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
          { look, savedStorage: screen.name === 'Saved' ? savedStorage : {} },
        )
        await page.goto(screen.path ?? './')
        if (!screen.path)
          await expect(page.getByRole('tab', { name: 'Picks' })).toBeVisible()
        await expect(page.locator('html')).toHaveAttribute('data-look', look)
        await expect(page.getByText('Northbridge · 25° clear')).toBeVisible()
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
        await checkLayout(page, label, hasTouch, screen.name === 'Picks')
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
