# Design (Penpot)

The UI was designed first in Penpot and then implemented in Vue. The Penpot project is
named **`soundloc`**, page **`Main`**.

## Design system

Library colours (`soundloc/*`):

| Token | Hex | Use |
| --- | --- | --- |
| `bg` | `#0B1220` | app background |
| `surface` | `#141D2E` | cards, header |
| `surface-alt` | `#1E293B` | pills, tracks, lands |
| `border` | `#2A3A52` | hairlines |
| `primary` | `#22D3EE` | accents, CTA |
| `primary-deep` | `#0891B2` | waveform secondary |
| `accent` | `#F59E0B` | timer, your pin |
| `success` | `#34D399` | actual pin, scores |
| `text` / `text-muted` / `text-faint` | `#E6EDF7` / `#94A3B8` / `#64748B` | type ramp |

Typography: **Inter** for body/UI, **Space Grotesk** for display headings.
These map to the CSS variables in `frontend/src/style.css`.

## Screens (boards)

| Board | Vue view(s) |
| --- | --- |
| `01 · Landing` | `LandingView.vue` |
| `02 · Game` | `GameView.vue` (and `MultiplayerView.vue` reuses the pattern) |
| `03 · Round Result` | `ResultView.vue` (reveal card + map with two pins) |
| `04 · Final Score` | `FinalView.vue` |
| `05 · Leaderboard (Phase 2)` | `LeaderboardView.vue` (now live, with Daily / All time tabs) |

Newer views without Penpot mock-ups: `LoginView`, `ProfileView`, `ShareView`,
`MultiplayerView` (reuses the Game/Result visual language).

## Penpot API notes (for future edits)

- Shapes are created with `penpot.createBoard/Rectangle/Text/Ellipse/Path`.
- **Coordinates are page-absolute.** For nested boards, position children with
  `penpotUtils.setParentXY(shape, x, y)` — setting `shape.x/y` places them on the page,
  not inside the parent. (A helper library is stored in the MCP `storage.mk` during the
  design session, but is not persisted.)
- Free-flight fonts (Inter, Space Grotesk) sometimes fail to render on the *first* PNG
  export; re-export once.
- There is no reusable component library yet — boards are plain shapes.

The design is reference material; the implementation lives in `frontend/src`.
