import type { CSSProperties } from 'react'
import './Icon.css'

// Inline 16x16 stroke/solid glyphs so Stageshow needs no extra icon package.
const STROKE_PATHS = {
  check: 'M3.5 8.5 6.5 11.5 12.5 4.5',
  plus: 'M8 3.5v9M3.5 8h9',
  close: 'M4 4l8 8M12 4l-8 8',
  'chevron-right': 'M6 3.5 10.5 8 6 12.5',
  'chevron-down': 'M3.5 6 8 10.5 12.5 6',
  search: 'M7 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10ZM10.8 10.8 14 14',
  globe: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2ZM2.2 8h11.6M8 2c1.8 1.6 2.7 3.8 2.7 6s-.9 4.4-2.7 6C6.2 12.4 5.3 10.2 5.3 8S6.2 3.6 8 2Z',
  external: 'M5 11 11 5M6 5h5v5',
  clock: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2Zm0 3v3.3l2.2 1.3',
  archive: 'M2.5 3.5h11v2.5h-11zM3.5 6v6.5h9V6M6.5 8.5h3',
  trash: 'M3 4.5h10M6 4.5V3h4v1.5M5 4.5v8h6v-8',
  more: 'M3.5 8h.01M8 8h.01M12.5 8h.01',
  arrow: 'M3 8h10M9 4l4 4-4 4',
  file: 'M4.5 2h5l3 3v9h-8zM9.5 2v3h3',
  user: 'M8 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM3 13.5c.6-2.5 2.4-3.7 5-3.7s4.4 1.2 5 3.7',
  bell: 'M4.5 6.5a3.5 3.5 0 1 1 7 0c0 3 1.2 4.2 1.5 4.8H3c.3-.6 1.5-1.8 1.5-4.8ZM6.5 13a1.5 1.5 0 0 0 3 0',
  card: 'M2.2 4h11.6v8H2.2zM2.2 6.8h11.6',
  bolt: 'M8.8 1.8 3.6 8.6h4.2L7.2 14.2l5.2-6.8H8.2z',
  lock: 'M4 7.2h8v6H4zM5.5 7.2V5.3a2.5 2.5 0 0 1 5 0v1.9',
  play: 'M4.8 3.2 12.2 8l-7.4 4.8z',
  pause: 'M4.5 3.5h2.3v9H4.5zM9.2 3.5h2.3v9H9.2z',
  faceid: 'M2.5 5V3.5A1 1 0 0 1 3.5 2.5H5M11 2.5h1.5a1 1 0 0 1 1 1V5M13.5 11v1.5a1 1 0 0 1-1 1H11M5 13.5H3.5a1 1 0 0 1-1-1V11M5.5 6v1M10.5 6v1M6 10.2c.6.6 1.3.9 2 .9s1.4-.3 2-.9',
  wifi: 'M2.5 6.2a8 8 0 0 1 11 0M4.8 8.8a5 5 0 0 1 6.4 0M7.2 11.4a1.5 1.5 0 0 1 1.6 0',
  heart: 'M8 13.3s-5.3-3.2-5.3-6.8a3 3 0 0 1 5.3-1.9 3 3 0 0 1 5.3 1.9c0 3.6-5.3 6.8-5.3 6.8Z',
  star: 'm8 2.2 1.8 3.6 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6z',
  calendar: 'M2.5 4h11v9.5h-11zM2.5 6.8h11M5.5 2.5v2.2M10.5 2.5v2.2',
  mail: 'M2.2 3.8h11.6v8.4H2.2zM2.5 4.2 8 8.6l5.5-4.4',
  send: 'm13.5 2.5-11 4.5 4.2 1.8 1.8 4.2zM6.7 8.8l6.8-6.3',
  home: 'M2.5 7.2 8 2.6l5.5 4.6v6.3h-3.8V9.8H6.3v3.7H2.5z',
  gear: 'M8 5.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8ZM8 2.2v1.3M8 12.5v1.3M2.2 8h1.3M12.5 8h1.3M3.9 3.9l.9.9M11.2 11.2l.9.9M12.1 3.9l-.9.9M4.8 11.2l-.9.9',
  grip: 'M5.5 4h.01M10.5 4h.01M5.5 8h.01M10.5 8h.01M5.5 12h.01M10.5 12h.01',
  chip: 'M3.5 2.5h9a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12V4a1.5 1.5 0 0 1 1.5-1.5zM2 6h4M2 10h4M10 6h4M10 10h4M6 2.5v11M10 2.5v11M6 8h4',
  contactless: 'M6.8 6.2a2.5 2.5 0 0 1 0 3.6M8.5 4.5a5 5 0 0 1 0 7M10.3 2.7a7.5 7.5 0 0 1 0 10.6',
} as const

export type IconName = keyof typeof STROKE_PATHS

const FILLED: Partial<Record<IconName, string>> = {
  bolt: 'M9.6 1.2 3.2 8.9a.6.6 0 0 0 .5 1H7.4l-1 4.9a.4.4 0 0 0 .7.3l6.4-7.7a.6.6 0 0 0-.5-1H9.3l1-4.9a.4.4 0 0 0-.7-.3Z',
  card: 'M3 3h10a1.75 1.75 0 0 1 1.75 1.75V5.6H1.25v-.85A1.75 1.75 0 0 1 3 3Zm-1.75 4.4h13.5v3.85A1.75 1.75 0 0 1 13 13H3a1.75 1.75 0 0 1-1.75-1.75Zm2.25 2.6v1h3v-1Z',
  bell: 'M8 1.25a4.25 4.25 0 0 0-4.25 4.25v3.1l-1.3 2.1a.6.6 0 0 0 .5.9h10.1a.6.6 0 0 0 .5-.9l-1.3-2.1V5.5A4.25 4.25 0 0 0 8 1.25ZM6.2 13.1a1.9 1.9 0 0 0 3.6 0Z',
  user: 'M8 1.5a3.1 3.1 0 1 1 0 6.2 3.1 3.1 0 0 1 0-6.2Zm0 7.4c3.1 0 5.4 1.8 5.9 4.6a.7.7 0 0 1-.7.8H2.8a.7.7 0 0 1-.7-.8C2.6 10.7 4.9 8.9 8 8.9Z',
  clock: 'M8 1.25a6.75 6.75 0 1 1 0 13.5 6.75 6.75 0 0 1 0-13.5Zm-.75 3v4.2l2.9 1.75.75-1.25-2.15-1.3V4.25Z',
  check: 'M8 1.25a6.75 6.75 0 1 1 0 13.5 6.75 6.75 0 0 1 0-13.5Zm3 4.3-.95-.8-3.3 3.95-1.85-1.8-.85.9 2.8 2.75Z',
  lock: 'M8 1.25A3.25 3.25 0 0 0 4.75 4.5v2H4.5A1.5 1.5 0 0 0 3 8v5.25a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5V8a1.5 1.5 0 0 0-1.5-1.5h-.25v-2A3.25 3.25 0 0 0 8 1.25Zm-1.75 5.25v-2a1.75 1.75 0 0 1 3.5 0v2Z',
  play: 'M4.5 2.6v10.8a.8.8 0 0 0 1.2.7l8.6-5.4a.8.8 0 0 0 0-1.4L5.7 1.9a.8.8 0 0 0-1.2.7Z',
  pause: 'M4 2.5h2.6a.6.6 0 0 1 .6.6v9.8a.6.6 0 0 1-.6.6H4a.6.6 0 0 1-.6-.6V3.1a.6.6 0 0 1 .6-.6Zm5.4 0H12a.6.6 0 0 1 .6.6v9.8a.6.6 0 0 1-.6.6H9.4a.6.6 0 0 1-.6-.6V3.1a.6.6 0 0 1 .6-.6Z',
  heart: 'M8 14.2c-.2 0-6.6-3.7-6.6-8.4a3.6 3.6 0 0 1 6.6-2 3.6 3.6 0 0 1 6.6 2c0 4.7-6.4 8.4-6.6 8.4Z',
  star: 'M8 1.2a.6.6 0 0 1 .55.35l1.75 3.6 3.95.55a.6.6 0 0 1 .33 1.03l-2.86 2.8.68 3.94a.6.6 0 0 1-.87.63L8 12.25 4.47 14.1a.6.6 0 0 1-.87-.63l.68-3.94-2.86-2.8a.6.6 0 0 1 .33-1.03l3.95-.55 1.75-3.6A.6.6 0 0 1 8 1.2Z',
  home: 'M7.5 1.6a.8.8 0 0 1 1 0l5.7 4.6a.8.8 0 0 1 .3.6v6.7a1 1 0 0 1-1 1H10V10.3H6v4.2H2.5a1 1 0 0 1-1-1V6.8a.8.8 0 0 1 .3-.6Z',
  calendar: 'M3.5 2h9A2 2 0 0 1 14.5 4v8.5a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm-.5 4.5v6a.5.5 0 0 0 .5.5h9a.5.5 0 0 0 .5-.5v-6ZM4.2 7.6h1.6v1.6h-1.6ZM7.2 7.6h1.6v1.6h-1.6ZM10.2 7.6h1.6v1.6h-1.6ZM4.2 10.2h1.6v1.6h-1.6ZM7.2 10.2h1.6v1.6h-1.6ZM10.2 10.2h1.6v1.6h-1.6Z',
}

export function Icon({ name, size = 16, stroke = 1.5, filled, className, style }: { name: IconName; size?: number; stroke?: number; filled?: boolean; className?: string; style?: CSSProperties }) {
  const solid = filled ? FILLED[name] : undefined
  const cls = `ss-icon${className ? ` ${className}` : ''}`
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} className={cls} style={style} aria-hidden>
      {solid ? (
        <path d={solid} fill="currentColor" fillRule="evenodd" />
      ) : (
        <path d={STROKE_PATHS[name]} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  )
}
