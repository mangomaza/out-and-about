import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import {
  chromium,
  expect,
  type Browser,
  type Locator,
  type Page,
} from '@playwright/test'
import sharp from 'sharp'
import { sizes } from '../e2e/sizes.ts'
import { WEBP_QUALITY } from './photos.ts'

const site = 'https://mangomaza.github.io/out-and-about/'
const perthOffset = 8 * 60 * 60 * 1_000
const shotTimeout = 30_000
const ready = expect.configure({ timeout: shotTimeout })

function comingSaturday(now: Date) {
  // Perth stays at UTC+8. Shift into its calendar so the runner's timezone never enters the maths.
  const perth = new Date(now.getTime() + perthOffset)
  const days = (6 - perth.getUTCDay() + 7) % 7
  const saturday = new Date(perth)
  saturday.setUTCDate(perth.getUTCDate() + days)
  saturday.setUTCHours(18, 40, 0, 0)
  if (saturday < perth) saturday.setUTCDate(saturday.getUTCDate() + 7)
  return new Date(saturday.getTime() - perthOffset)
}

async function pictureReady(picture: Locator) {
  await ready(picture).toBeVisible()
  // A card can have a photo or a drawn scene, and a failed photo falls back to a scene.
  await ready
    .poll(() =>
      picture.evaluate((element) => {
        const image = element.querySelector('img')
        return !image || (image.complete && image.naturalWidth > 0)
      }),
    )
    .toBe(true)
}

async function mapReady(map: Locator) {
  await ready(map.locator('.map-view:not(:has(.map-loading))')).toBeVisible()
  // The pin list changes straight away, but MapLibre redraws the pins and loads tiles after it,
  // so a shot taken at once can still show the last list's pins.
  await map.page().waitForLoadState('networkidle')
  await map.page().waitForTimeout(2_000)
}

const wideMap = (page: Page) => page.getByRole('region', { name: 'Map' })

async function picks(page: Page) {
  await ready(page.locator('.deck-actions .deck-go')).toBeVisible()
  await pictureReady(page.locator('.deck-top .pick-picture'))
}

async function widePicks(page: Page) {
  await picks(page)
  await mapReady(wideMap(page))
}

async function saved(page: Page) {
  await picks(page)
  const save = page
    .locator('.deck-actions')
    .getByRole('button', { name: /^Save / })
  const firstName = await save.getAttribute('aria-label')
  await save.click()
  await ready(save).not.toHaveAttribute('aria-label', firstName ?? '')
  await save.click()
  await page.getByRole('tab', { name: 'Saved' }).click()
  await ready(page.locator('.saved-row')).toHaveCount(2)
  const map = wideMap(page)
  await ready(map.locator('.map-list button')).toHaveCount(2)
  await mapReady(map)
}

async function howAndWhen(page: Page) {
  await picks(page)
  await page.locator('.switch-line').tap()
  const sheet = page.getByRole('dialog', { name: 'How and when' })
  await ready(sheet.getByRole('group', { name: 'Who' })).toBeVisible()
}

async function about(page: Page) {
  await picks(page)
  await page.getByRole('button', { name: 'About', exact: true }).tap()
  const sheet = page.getByRole('dialog', { name: 'About' })
  await ready(sheet.getByRole('group', { name: 'Look' })).toBeVisible()
}

async function pinCard(page: Page) {
  await picks(page)
  await page.getByRole('tab', { name: 'Map' }).tap()
  const map = page.getByRole('tabpanel', { name: 'Map' })
  await mapReady(map)
  const pin = map.locator('.map-list button').first()
  await pin.focus()
  await pin.press('Enter')
  await ready(map.locator('.map-card')).toBeVisible()
}

type Shot = readonly [
  file: string,
  size: (typeof sizes)[number]['name'],
  look: 'day' | 'night',
  open: (page: Page) => Promise<void>,
  query?: string,
]

const shots: Shot[] = [
  ['01-desktop-day', 'Desktop', 'day', widePicks],
  ['02-desktop-night', 'Desktop', 'night', widePicks],
  ['03-macbook', 'MacBook', 'day', widePicks],
  ['04-macbook-saved', 'MacBook', 'day', saved],
  ['05-short-laptop', 'Short laptop window', 'day', widePicks],
  ['06-ipad', 'iPad', 'day', picks],
  ['07-phone-side', 'Phone on its side', 'night', picks],
  ['08-iphone', 'iPhone', 'day', picks],
  ['09-iphone-night', 'iPhone', 'night', picks],
  ['10-iphone-safari', 'iPhone in Safari', 'day', picks],
  ['11-how-and-when', 'iPhone', 'day', howAndWhen],
  ['12-about', 'iPhone', 'night', about],
  ['13-pin-card', 'iPhone', 'day', pinCard],
  ['14-far-away', 'MacBook', 'day', widePicks, '?at=-33.8688,151.2093'],
]

async function capture(
  page: Page,
  url: string,
  at: Date,
  look: Shot[2],
  open: Shot[3],
) {
  await page.clock.setFixedTime(at)
  await page.addInitScript((look) => {
    localStorage.setItem('out-and-about:look', look)
  }, look)
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' })
  if (!response?.ok())
    throw new Error(`The site returned HTTP ${response?.status()}`)
  await ready(page.getByRole('tab', { name: 'Picks' })).toBeVisible()
  await ready(page.locator('html')).toHaveAttribute('data-look', look)
  await open(page)
  await page.evaluate(async () => {
    await document.fonts.ready
    window.scrollTo({ top: 0, behavior: 'instant' })
  })
  return page.screenshot({ animations: 'disabled' })
}

async function writeShot(
  browser: Browser,
  shot: Shot,
  folder: string,
  url: string,
  at: Date,
) {
  const [file, size, look, open, query] = shot
  try {
    const preset = sizes.find(({ name }) => name === size)
    if (!preset) throw new Error(`Unknown size ${size}`)
    const { width, height, touch } = preset
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      deviceScaleFactor: touch ? 2 : 1,
      permissions: ['geolocation'],
      geolocation: { latitude: -31.947, longitude: 115.857 },
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
      timezoneId: 'Australia/Perth',
    })
    const deadline = AbortSignal.timeout(shotTimeout)
    const onTimeout = () =>
      void context.close({ reason: 'The screen took more than 30 seconds' })
    deadline.addEventListener('abort', onTimeout)
    let png: Buffer
    try {
      const shotUrl = query ? new URL(query, url).href : url
      png = await capture(await context.newPage(), shotUrl, at, look, open)
    } finally {
      deadline.removeEventListener('abort', onTimeout)
      await context.close()
    }
    const path = join(folder, `${file}.webp`)
    const { size: bytes } = await sharp(png)
      .webp({ quality: WEBP_QUALITY })
      .toFile(path)
    console.log(`${path} (${bytes.toLocaleString('en-AU')} bytes)`)
  } catch (error) {
    throw new Error(
      `${file}: ${error instanceof Error ? error.message : error}`,
      { cause: error },
    )
  }
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { url: { type: 'string' }, at: { type: 'string' } },
  })
  const [folder] = positionals
  if (!folder || positionals.length !== 1) {
    throw new Error(
      'Usage: npm run showcase -- <folder> [--url <url>] [--at <ISO time>]',
    )
  }
  const url = new URL(values.url ?? site).href
  const at =
    values.at === undefined ? comingSaturday(new Date()) : new Date(values.at)
  if (Number.isNaN(at.getTime())) throw new Error('--at needs an ISO time')
  await mkdir(folder, { recursive: true })
  const browser = await chromium.launch()
  try {
    for (const shot of shots) await writeShot(browser, shot, folder, url, at)
  } finally {
    await browser.close()
  }
}

await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
