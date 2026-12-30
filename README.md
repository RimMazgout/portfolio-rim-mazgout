# Rim Mazgout · Portfolio

A static site with no build step. Three.js and its add-ons (bloom, environment lighting, geometry merging) are bundled locally in `assets/vendor/`.

## Run locally

ES modules need an HTTP server (opening `index.html` directly from disk will not work):

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Edit content

- **All text** (profile, education, experience, projects, skills, contact): `js/content.js`
- **LinkedIn / portfolio URL**: set `profile.linkedin.url` and `profile.portfolioUrl` in `js/content.js`. They stay plain text while empty. GitHub is set in `profile.github` (https://github.com/RimMazgout).
- **Project links**: set `url` on a project. Leave it empty and no link is shown.
- **CV**: the Download CV buttons use `resume-RimMazgout-.pdf` as it is.
- **Character**: `assets/img/rim-character.webp` (front) and `rim-character-back.webp` (back view for the 3D scene), cut from `Capture d'écran 2026-12-29 134053.png`.
- **About photo**: `assets/img/rim-about-photo.png`, copied from `Capture d'écran 2026-12-14 013759.png` and displayed as a square portrait in the About panel.
- **Loading screen**: uses `WhatsApp Image 2026-12-28 at 21.50.43.jpeg` as a full-screen background image.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Loader, intro and character reveal, 3D shell, accessible content, dialogs |
| `css/style.css` | All styles, including the 2D mode and responsive rules |
| `js/main.js` | Stages, navigation, panels, dialogs, keyboard/touch input, map |
| `js/world.js` | The procedural 3D world: island village, clock tower, museum, rider, day/night |
| `js/textures.js` | Procedural textures (stucco, roof tiles, paving, travertine, wood slats, flower cards) |
| `js/art.js` | Procedural artwork for each project |
| `js/sound.js` | Optional generated soundscape (muted by default) |

## Controls

WASD / arrows to move, Shift to boost, Space to jump, E to interact, M for the map, R to reset, Esc to pause, drag to orbit, wheel to zoom. Touch devices get an on-screen joystick. The **2D view** button (top right) shows all content as a regular page. It is also used automatically when WebGL is unavailable.

On slow devices the scene lowers its resolution, then turns off bloom and shadows, to keep the frame rate usable.

## Test shortcuts

`?stage=reveal`, `?stage=world`, `?stage=explore&at=projects` (or `about`, `contact`, `start`, a project id), `?time=night`, `?mode=2d`, `?open=about`, `?project=cloud`, `?quality=high` (disables adaptive quality). Without parameters, every visit starts with the introduction.
