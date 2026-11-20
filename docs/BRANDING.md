# Branding — official logo

The official identity of the application is the supplied image:

> **श्री स्वामी समर्थ** — golden Devanagari lettering on a dark ground,
> source 236 × 419 px JPEG.

The original file is stored unchanged as
`swami-samarth-official-logo.jpg` in each branding folder. It is **never
redrawn, recoloured, cropped, stretched or replaced by generated artwork**.

## Asset inventory

### Web — `apps/web/public/assets/branding/`

| File | Use |
| --- | --- |
| `swami-samarth-official-logo.jpg` | original master copy |
| `swami-samarth-logo.webp` | lossless optimized copy used on the site |
| `favicon-64.png`, `icon-192.png`, `icon-512.png` | favicons / install icons |
| `apple-touch-icon.png` | iOS home-screen icon |

### Mobile — `apps/mobile/assets/branding/`

| File | Use |
| --- | --- |
| `swami-samarth-official-logo.jpg` | original master copy |
| `swami-samarth-logo.webp` | in-app headers and app loading screen |
| `swami-samarth-app-icon.png` | 1024×1024 Android app icon |
| `swami-samarth-adaptive-icon.png` | 1024×1024 adaptive foreground (transparent, safe zone) |
| `swami-samarth-splash.png` | 1284×1284 splash on ivory with a gold frame |

### Backend — `backend/app/assets/branding/`

`swami-samarth-official-logo.jpg` is embedded (proportionally, 26 × 46 pt) in
every PDF report header, together with the embedded Devanagari font.

## How the logo is displayed

- Always **contained**, never stretched: CSS/RN use `object-fit: contain` (or
  `resizeMode="contain"`) and the natural aspect ratio (0.563) is preserved.
- Presented on a **dark plaque** that matches the logo's own ground colour, with
  a thin gold frame on ivory pages, so the image sits naturally without
  recolouring or knocking out its background.
- Breathing space: minimum 8 px inside the plaque, and at least 24 px to
  surrounding text on hero placements.
- No decorative religious imagery is generated or overlaid; the palette
  (ivory, cream, saffron, muted maroon, gold) supports it.
- Where the logo is used: web header, home hero, management sidebar, management
  login, loading states, registration confirmations, PDF reports, mobile home
  header, mobile splash/launch, Android icon and adaptive icon, favicon and
  metadata icons.

## Regenerating derived assets

Derived files are produced from the master JPEG with Pillow, keeping the whole
image and its proportions. The helper script used:

```python
from PIL import Image, ImageDraw
src = Image.open("swami-samarth-official-logo.jpg").convert("RGB")
ground = src.getpixel((2, 2))          # the logo's own background colour
# scale by height, centre on the ground colour, optional thin gold frame
```

If the official image ever changes, replace only the master file and regenerate
the derived sizes — never edit the logo itself.
