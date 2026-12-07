# ADR-015: Scenes as light and dark SVG files

## Status

Accepted (decided 6 Dec 2026), amended by ADR-030

## Context

Each card in the new look has a small drawn scene for its kind, used whenever the place has no photo. There are ten of them, traced to an eight colour palette, and together they're about 40 KB gzipped. They have to change colour in dark mode, keep working offline, and not slow down the first open on 4G. The JS bundle was 72 KB gzipped before any of this, so putting the art in it would make it more than half as big again, for pictures a phone only ever shows a few of.

My first plan was one SVG file per scene, with its fills as classes and a `<style>` inside holding the light palette and a `@media (prefers-color-scheme: dark)` block with the dark one. It worked in Chrome. Then I checked WebKit, since this app lives on my iPhone. WebKit bug 199134 has been open since 2019 for exactly this, an SVG shown with `<img>` ignoring dark mode. A fix went in on 4 Dec 2025 (bug 283489), but people still saw it fail in Safari Technology Preview in February 2026, and the `<img>` case was still flaky in May, when a fix went in for the same image showing up twice on one page (bug 314270), which is two beach cards in a row. None of it names a Safari release, and I couldn't test Safari from here.

## Decision

Each scene is two SVG files in `src/scenes/`, `park.svg` and `park-dark.svg`. They have the same paths with fills as classes (`class="leaf"`), and each one's `<style>` holds one palette. `src/Scene.tsx` imports all twenty, so Vite gives them hashed names under `assets/`, which the service worker precaches and serves cache first (ADR-010). It shows a scene with `<picture>`, with a `<source>` for the dark file under `media="(prefers-color-scheme: dark)"` and an `<img alt="">` for the light one. The page picks the file, so it never depends on the image reading the media query itself.

## Consequences

Dark mode works the same in every browser, because choosing a `<picture>` source by media query is old and well supported, Safari included. The JS bundle only grows by the twenty URLs and the component, from 72.06 to 72.61 KB gzipped. The art lives in its own files, so changing a scene doesn't touch the code bundle, and the files are under 8 KB gzipped each.

The cost is twice the bytes on disk and in the precache, about 80 KB gzipped for both sets when a phone only shows one. The worker downloads both at install, which is once per deploy that changes them. The two files of a scene can also drift apart if someone edits one by hand, so they get regenerated together from the traces instead.

Inline SVG components with fills like `var(--scene-leaf)` would follow the page's dark mode perfectly, but they'd put all 40 KB into the main bundle, or need lazy loading per kind and an empty strip while it loads. One file with the media query inside is the neatest, and I'd switch back to it once Safari's fix is in a release I can check on my phone, since it halves the bytes. A CSS `filter` to darken the light scenes can't map each colour to its own dark value, so the sun would go muddy along with the sky.

## Update, 7 Dec 2026

With the Sky pool and Pink Lake look (ADR-030), night comes on after sunset as well as in dark mode, and a `<picture>` media query only knows the phone's mode. So the files became `park.svg` and `park-night.svg`, and `Scene.tsx` reads the app's look from React context and shows that file in a plain `<img>`. Both are still precached, so switching at sunset doesn't need the network. The Safari reasons for two files instead of one still hold, and now there's a second one, since a media query inside the file couldn't know about the sunset either.
