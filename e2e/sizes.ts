export const sizes = [
  { name: 'Small phone', width: 320, height: 568, touch: true },
  { name: 'iPhone SE', width: 375, height: 667, touch: true },
  { name: 'iPhone in Safari', width: 390, height: 664, touch: true },
  { name: 'iPhone', width: 390, height: 844, touch: true },
  { name: 'Phone on its side', width: 844, height: 390, touch: true },
  { name: 'iPad', width: 820, height: 1180, touch: true },
  { name: 'Short laptop window', width: 1280, height: 600, touch: false },
  { name: 'MacBook', width: 1470, height: 956, touch: false },
  { name: 'Desktop', width: 1920, height: 1080, touch: false },
] as const

export const slug = (name: string) => name.toLowerCase().replaceAll(' ', '-')
