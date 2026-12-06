// The one live region, in index.html outside the app, so it's on the page before anything changes
// and VoiceOver reads a short line instead of every word on every card
export function announce(text: string) {
  const region = document.getElementById('announcer')
  if (!region) return
  // Emptied first, so the same line twice in a row still gets read
  region.textContent = ''
  setTimeout(() => {
    region.textContent = text
  }, 100)
}
