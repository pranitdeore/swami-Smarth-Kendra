# Design system

Source of truth: `packages/design-system/src/tokens.css` (web) and
`apps/mobile/src/theme.ts` (mobile). All screens use these tokens; no page
invents its own colours.

## Colour tokens

| Token | Value | Use |
| --- | --- | --- |
| `--ivory` | `#fdf8ef` | page background |
| `--cream` | `#f7efe1` | soft panels, table headers, footer |
| `--white` | `#ffffff` | cards, inputs |
| `--saffron` / `--saffron-deep` | `#d97a1f` / `#b96212` | primary actions, accents |
| `--saffron-soft` | `#f9e5cd` | selected states, info badges |
| `--maroon` | `#7a2e2e` | links, secondary emphasis |
| `--brown` / `--brown-soft` | `#4a2c12` / `#6b5540` | headings, labels |
| `--gold` / `--gold-soft` | `#c9a24a` / `#f2e4c4` | fine borders, logo frame |
| `--ink` / `--ink-muted` | `#2c2118` / `#6f5f4d` | body text, hints |
| `--border` / `--border-strong` | `#e6d5b9` / `#d5bf9d` | separators, field borders |
| success / warning / danger | `#256b4d` / `#9a6716` / `#a52a21` | statuses |

Contrast: body text on ivory is 12:1+, hints on ivory 5.2:1, white on saffron
4.8:1; never colour alone — status badges always carry a label.

## Typography

- Headings: **Noto Serif Devanagari** (devotional, high legibility for Marathi).
- Body: **Mukta** with **Noto Sans Devanagari** and `Nirmala UI` fallbacks.
- Base 16px; scale `0.78 / 0.9 / 1 / 1.12 / 1.35 / 1.7 / 2.15rem`.
- Numerals are displayed in Devanagari for Marathi UI (display only); database
  and API values stay Latin.

## Spacing, radius, elevation

Spacing scale 4/8/12/16/24/32/48/64. Radius 8/12/18/26/pill. Shadows are subtle
(`0 6px 20px rgba(74,44,18,.08)`) — no heavy drop shadows.

## Components

- **Buttons**: pill, 46–48px minimum height, `primary` (saffron gradient),
  `secondary` (white + border), `ghost`, `danger`. Disabled at 55% opacity.
- **Fields**: 48px height, 16px text, explicit `color` and
  `-webkit-text-fill-color` (typed text is always visible), 3px saffron focus
  ring, inline Marathi validation beneath the field.
- **Cards**: white, 1px border, 18px radius, generous padding; `card--cream`
  for review panels.
- **Status badges**: registered/active/present = success, pending/few = warning,
  cancelled/absent/full = danger, draft = neutral.
- **Stepper**: numbered pills (`person → date → time → review → confirm`).
- **Slots**: 150px minimum grid tiles showing time and availability; full slots
  disabled with a "पूर्ण भरले" badge; selected slot outlined in saffron.
- **Modal**: centred dialog, 88vh max height, Escape/backdrop closes.
- **States**: spinner + logo for loading, dashed empty state with guidance,
  bilingual inline errors with retry, success confirmations with reference box.
- **Navigation**: sticky cream header with logo; management uses a persistent
  sidebar on desktop and a wrapped row on tablets/mobile.
- **Print**: header/sidebar/buttons hidden; tables keep borders; reports print
  from the generated PDF for the best Marathi typography.

## Responsive rules

- ≥1100px: two-column management layouts, 4-up cards.
- 760–980px: management sidebar becomes a horizontal bar; cards 2-up.
- ≤760px: single column, larger touch targets (48px), stacked form fields,
  2-up slot grid; desktop-only dense tables scroll horizontally.
- Public pages are mobile-first; the management dashboard is desktop/tablet
  first but fully usable on a phone.
