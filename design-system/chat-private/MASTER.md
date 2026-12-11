# Design System Master File — Chat Private

> **Authoritative Master Reference** (aligned with `design-system/MASTER.md`).
> When building a specific page, check `design-system/pages/[page-name].md` first; otherwise follow this Master specification.

---

**Project:** Chat Private  
**Category:** Realtime Chat & Messaging App  
**Token files:** `tokens.json` (W3C Design Tokens Community Group JSON)  
**CSS variables:** `tokens.css` (`:root` and `.dark` custom properties)

---

## Global Rules

### Color Palette (Light Mode — WCAG AA >= 4.5:1)

| Role | Hex | CSS Variable |
| :--- | :--- | :--- |
| Primary | `#2563EB` | `--color-primary` |
| On Primary | `#FFFFFF` | `--color-on-primary` |
| Secondary | `#4F46E5` | `--color-secondary` |
| On Secondary | `#FFFFFF` | `--color-on-secondary` |
| Accent / Online CTA | `#047857` | `--color-accent` |
| On Accent | `#FFFFFF` | `--color-on-accent` |
| Online Dot | `#10B981` | `--color-online` |
| Background | `#FFFFFF` | `--color-background` |
| Foreground | `#0F172A` | `--color-foreground` |
| Card | `#FFFFFF` | `--color-card` |
| Card Foreground | `#0F172A` | `--color-card-foreground` |
| Muted | `#F1F5FD` | `--color-muted` |
| Muted Foreground | `#475569` | `--color-muted-foreground` |
| Border | `#DCE5F7` | `--color-border` |
| Destructive | `#DC2626` | `--color-destructive` |
| On Destructive | `#FFFFFF` | `--color-on-destructive` |
| Ring | `#2563EB` | `--color-ring` |

### Color Palette (Dark Mode `.dark` — WCAG AA >= 4.5:1)

| Role | Hex | CSS Variable |
| :--- | :--- | :--- |
| Primary | `#2563EB` | `--color-primary` |
| On Primary | `#FFFFFF` | `--color-on-primary` |
| Secondary | `#4F46E5` | `--color-secondary` |
| On Secondary | `#FFFFFF` | `--color-on-secondary` |
| Accent | `#047857` | `--color-accent` |
| On Accent | `#FFFFFF` | `--color-on-accent` |
| Online Dot | `#34D399` | `--color-online` |
| Background | `#0B1120` | `--color-background` |
| Foreground | `#F8FAFC` | `--color-foreground` |
| Card | `#0F172A` | `--color-card` |
| Card Foreground | `#F8FAFC` | `--color-card-foreground` |
| Muted | `#162033` | `--color-muted` |
| Muted Foreground | `#94A3B8` | `--color-muted-foreground` |
| Border | `#24324B` | `--color-border` |
| Destructive | `#DC2626` | `--color-destructive` |
| On Destructive | `#FFFFFF` | `--color-on-destructive` |
| Ring | `#60A5FA` | `--color-ring` |

### Typography

- **Heading & Body Font:** `Plus Jakarta Sans` (self-hosted via `next/font/google` in `src/app/layout.tsx`, `subsets: ["latin", "vietnamese"]`).
- **Rule:** Zero external `@import url(...)` CSS font imports (enforced by strict CSP `font-src 'self'`).

### Spacing Variables (4/8px Scale)

| Token | Value | Usage |
| :--- | :--- | :--- |
| `--space-xs` | `4px` / `0.25rem` | Tight gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |
| `--space-md` | `16px` / `1rem` | Standard padding |
| `--space-lg` | `24px` / `1.5rem` | Section padding |
| `--space-xl` | `32px` / `2rem` | Large gaps |

### Layout & Responsive Rules

- **Desktop (`>= 1200px`):** 3 columns (`320px` Left Sidebar + `flex-1` Main Conversation + `320px` toggleable Right Info Sidebar).
- **Tablet (`768px–1199px`):** 2 columns (`280px` Left Sidebar + `flex-1` Main Conversation) + slide-over Right Info Drawer.
- **Mobile (`< 768px`):** 1 active panel (`Danh sách` -> `Hội thoại` -> `Thông tin`) with explicit `Quay lại` navigation and `>= 44x44px` touch targets.

### Pre-Delivery Checklist

- [x] Zero Facebook/Messenger logos, names, icons, or trademarked sounds
- [x] SVG icons only (`lucide-react`), no emoji as UI chrome
- [x] Light & Dark mode contrast `>= 4.5:1` for text, `>= 3:1` for UI borders
- [x] Visible `:focus-visible` ring for keyboard navigation
- [x] `prefers-reduced-motion` disables non-essential motion
- [x] Touch targets `>= 44x44px` on mobile/touch viewports
- [x] Zero horizontal overflow (`360px` to `1440px+`)
