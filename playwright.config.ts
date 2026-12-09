import { defineConfig } from '@playwright/test'
import { sizes, slug } from './e2e/sizes.ts'

const baseURL = 'http://127.0.0.1:4173/out-and-about/'

export default defineConfig({
  testDir: './e2e',
  outputDir: 'test-results/playwright',
  fullyParallel: true,
  workers: 4,
  use: {
    baseURL,
    permissions: ['geolocation'],
    geolocation: { latitude: -31.947, longitude: 115.857 },
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  },
  projects: (['chromium', 'webkit'] as const).flatMap((browserName) =>
    sizes
      .filter(({ touch }) => browserName === 'chromium' || touch)
      .map(({ name, width, height, touch }) => ({
        name: `${browserName}-${slug(name)}`,
        use: {
          browserName,
          viewport: { width, height },
          isMobile: touch,
          hasTouch: touch,
        },
        metadata: { size: name },
      })),
  ),
  webServer: {
    command:
      'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
  },
})
