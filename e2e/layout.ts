import { expect, type Page } from '@playwright/test'

export async function checkLayout(
  page: Page,
  label: string,
  touch: boolean,
  picks: boolean,
) {
  // isMobile lets the browser zoom out to fit a page that's too wide, which stretches innerWidth
  // and innerHeight to match, so every check measures against the size the test set instead
  const viewport = page.viewportSize()
  if (!viewport) throw new Error(`${label}: no viewport size`)
  const problems = await page.evaluate(
    ({ touch, picks, viewport }) => {
      const innerWidth = viewport.width
      const innerHeight = viewport.height
      const problems: string[] = []
      const report = (description: string, pixels: number) => {
        if (pixels > 0.5)
          problems.push(`${description} by ${Math.ceil(pixels)} px`)
      }
      const root = document.documentElement
      const sheet = document.querySelector<HTMLDialogElement>('.sheet[open]')
      const tabs = document.querySelector('.tabs')
      const bottomEdge = () => tabs?.getBoundingClientRect().top ?? innerHeight
      const edgeName = tabs ? 'the tab bar' : 'the window'
      const map = document.querySelector('.wide-map')

      report('Page overflows horizontally', root.scrollWidth - innerWidth)

      if (map) {
        const box = map.getBoundingClientRect()
        const left = document
          .querySelector('.screen > header')
          ?.getBoundingClientRect()
        if (!left) throw new Error('Wide layout has no left column')
        report('The map overlaps the left column', left.right - box.left)
        report('The map starts below the window top', box.top)
        report('The map ends above the window bottom', innerHeight - box.bottom)
        report('The map ends short of the window edge', innerWidth - box.right)
      }

      if (picks) {
        const topCard = document.querySelector('.deck-top')
        const picture = topCard?.querySelector('.pick-picture')
        const actions = document.querySelector('.deck-actions')
        if (!topCard || !picture || !actions)
          throw new Error('Deck layout is missing')
        const card = topCard.getBoundingClientRect()
        const rem = parseFloat(getComputedStyle(root).fontSize)
        report('Top card exceeds 42rem', card.height - 42 * rem)
        report(
          'Picture falls short of 80 px',
          80 - picture.getBoundingClientRect().height,
        )
        // The deck should stretch into the room it has, up to the screen's 56rem cap, unless the
        // card has already reached 42rem. 48 px covers the gaps above the tab bar.
        const screenTop =
          document.querySelector('.screen')?.getBoundingClientRect().top ?? 0
        const room = Math.min(bottomEdge(), screenTop + 56 * rem)
        if (card.height < 42 * rem - 1)
          report(
            "Deck leaves room unused under Let's go",
            room - actions.getBoundingClientRect().bottom - 48,
          )
        // Only the next card's plain edge should show under the top card, not its words or buttons.
        // Only what draws itself counts, since on a short phone a box like .pick-main runs past the
        // card with its hidden words and the card clips it.
        for (const element of Array.from(
          document.querySelectorAll('.deck-next .pick *'),
        )) {
          const box = element.getBoundingClientRect()
          if (
            element.childElementCount > 0 ||
            box.height === 0 ||
            getComputedStyle(element).visibility !== 'visible'
          )
            continue
          report(
            `The next card's ${element.getAttribute('class') || element.tagName} shows under the top card`,
            box.bottom - card.bottom,
          )
        }
        if (innerHeight >= 664) {
          report(`Top card ends below ${edgeName}`, card.bottom - bottomEdge())
          report(
            `Let's go action row ends below ${edgeName}`,
            actions.getBoundingClientRect().bottom - bottomEdge(),
          )
        }
      }

      if (sheet) {
        const box = sheet.getBoundingClientRect()
        report('Sheet extends above the window', -box.top)
        report('Sheet extends below the window', box.bottom - innerHeight)
        report('Sheet extends left of the window', -box.left)
        report('Sheet extends right of the window', box.right - innerWidth)
        if (map) {
          report('Sheet is inset from the left edge', box.left)
          report(
            'Sheet overlaps the map',
            box.right - map.getBoundingClientRect().left,
          )
        }
        const overflow = sheet.scrollHeight - sheet.clientHeight
        if (overflow > 0) {
          sheet.scrollTop = overflow
          const scrollable = ['auto', 'scroll'].includes(
            getComputedStyle(sheet).overflowY,
          )
          report(
            'Sheet content cannot scroll into view',
            overflow - (scrollable ? sheet.scrollTop : 0),
          )
          sheet.scrollTop = 0
        }
      }

      // A modal makes the page behind it inert. The next deck card and unfocused
      // pin list are likewise hidden from interaction.
      const scope = sheet ?? document
      const controls =
        'button, a[href], [role="button"], [role="link"], [role="tab"]'
      const visible = (element: Element) =>
        element.getClientRects().length > 0 &&
        !element.closest(
          '[inert], .visually-hidden, .map-list:not(:focus-within)',
        ) &&
        getComputedStyle(element).visibility === 'visible'
      const describe = (element: Element) =>
        (
          element.getAttribute('aria-label') ||
          element.textContent?.trim().replace(/\s+/g, ' ') ||
          element.tagName
        ).slice(0, 110)
      const clickable = Array.from(scope.querySelectorAll(controls)).filter(
        visible,
      )

      for (const element of Array.from(
        scope.querySelectorAll(
          `${controls}, h1, h2, h3, h4, h5, h6, [role="heading"], .chip`,
        ),
      ).filter(visible)) {
        const box = element.getBoundingClientRect()
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
        while (walker.nextNode()) {
          const node = walker.currentNode
          if (
            !node.textContent?.trim() ||
            !node.parentElement ||
            !visible(node.parentElement)
          )
            continue
          const range = document.createRange()
          range.selectNodeContents(node)
          // A child can own its ellipsis or clip text before it reaches the control's edge.
          let container: Element | null = node.parentElement
          let left = box.left
          let right = box.right
          let ellipsis = false
          while (container) {
            const style = getComputedStyle(container)
            if (style.textOverflow === 'ellipsis') {
              ellipsis = true
              break
            }
            if (
              ['hidden', 'clip', 'auto', 'scroll'].includes(style.overflowX) &&
              container !== element
            ) {
              const clip = container.getBoundingClientRect()
              left = Math.max(left, clip.left + container.clientLeft)
              right = Math.min(
                right,
                clip.left + container.clientLeft + container.clientWidth,
              )
            }
            if (container === element) break
            container = container.parentElement
          }
          if (ellipsis) continue
          const overflow = Math.max(
            0,
            ...Array.from(range.getClientRects(), (line) =>
              Math.max(left - line.left, line.right - right),
            ),
          )
          report(`“${describe(element)}” text exceeds its box`, overflow)
        }
      }

      if (touch) {
        for (const element of clickable) {
          // Credits and the After recommendation are inline links in running text.
          if (
            element.matches(
              'footer a, .pick-after a, .maplibregl-ctrl-attrib a',
            )
          )
            continue
          const { width, height } = element.getBoundingClientRect()
          report(
            `“${describe(element)}” tap width falls short of 44 px`,
            44 - width,
          )
          report(
            `“${describe(element)}” tap height falls short of 44 px`,
            44 - height,
          )
        }
      }

      if ((tabs || map) && !sheet) {
        const before = window.scrollY
        window.scrollTo({ top: root.scrollHeight, behavior: 'instant' })
        for (const element of clickable) {
          if (tabs?.contains(element)) continue
          const { top, bottom, left, right } = element.getBoundingClientRect()
          if (right <= 0 || left >= innerWidth) continue
          report(
            `“${describe(element)}” extends below ${edgeName}`,
            tabs
              ? Math.min(bottom, innerHeight) - Math.max(top, bottomEdge())
              : bottom - bottomEdge(),
          )
        }
        if (map)
          report(
            'The map scrolls off the top',
            -map.getBoundingClientRect().top,
          )
        window.scrollTo({ top: before, behavior: 'instant' })
      }

      return [...new Set(problems)]
    },
    { touch, picks, viewport },
  )

  expect(
    problems,
    problems.map((problem) => `${label}: ${problem}`).join('\n'),
  ).toEqual([])
}
