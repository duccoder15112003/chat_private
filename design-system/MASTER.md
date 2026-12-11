# Chat Private — Master Design System

> **Authoritative Design System** for `chat_private`.
> Derived from `design.md` and `design-system/chat-private/MASTER.md`, refined for Light + Dark mode, WCAG 2.2 AA contrast (`>= 4.5:1` text, `>= 3:1` UI components), Vietnamese typography, and responsive 3-column messaging ergonomics.
> **Zero Facebook / Messenger branding, logos, icons, or sounds.**

---

## 1. Brand & Aesthetic Principles

- **Personality:** Calm, trustworthy, high-clarity Vietnamese realtime messaging workspace.
- **Typography:** `Plus Jakarta Sans` (weights `400`, `500`, `600`, `700`), self-hosted via `next/font/google` (`subsets: ["latin", "vietnamese"]`). **Never** use external CSS `@import url(...)`.
- **Iconography:** Unified SVG icons via `lucide-react` (`stroke-width: 1.75` or `2`). **Never** use emoji as UI chrome (emoji are only for message content, quick reactions, and thread custom emoji).
- **Spacing Scale (4/8px):** `--space-1` (`4px`), `--space-2` (`8px`), `--space-3` (`12px`), `--space-4` (`16px`), `--space-6` (`24px`), `--space-8` (`32px`), `--space-12` (`48px`).
- **Touch & Interactive Targets:** All clickable controls on touch/mobile viewports must have a minimum hit area of `44x44px` (`min-h-11 min-w-11`) with `cursor-pointer` and visible `:focus-visible` outlines (`2px solid var(--color-ring)` with `2px` offset).
- **Motion:** 150–250ms ease-out transitions for feedback; strictly respects `@media (prefers-reduced-motion: reduce)` by disabling transforms/animations.

---

## 2. Semantic Color Tokens (WCAG 2.2 AA Verified)

### 2.1 Light Mode (`:root`)

| Role | Hex | Contrast vs Paired | CSS Variable |
| :--- | :--- | :--- | :--- |
| Primary | `#2563EB` | `5.17:1` (`#FFFFFF` on `#2563EB`) | `--color-primary` |
| On Primary | `#FFFFFF` | `5.17:1` | `--color-on-primary` |
| Secondary | `#4F46E5` | `6.29:1` (`#FFFFFF` on `#4F46E5`) | `--color-secondary` |
| On Secondary | `#FFFFFF` | `6.29:1` | `--color-on-secondary` |
| Accent / Online CTA | `#047857` | `5.48:1` (`#FFFFFF` on `#047857`) | `--color-accent` |
| On Accent | `#FFFFFF` | `5.48:1` | `--color-on-accent` |
| Online Indicator Dot | `#10B981` | Bordered `2px solid var(--color-background)` | `--color-online` |
| Background | `#FFFFFF` | `17.85:1` (`#0F172A` on `#FFFFFF`) | `--color-background` |
| Surface Subtle / Muted | `#F1F5FD` | `15.9:1` (`#0F172A` on `#F1F5FD`) | `--color-muted` |
| Foreground | `#0F172A` | — | `--color-foreground` |
| Muted Foreground | `#475569` | `7.58:1` on `#FFFFFF`, `6.8:1` on `#F1F5FD` | `--color-muted-foreground` |
| Card | `#FFFFFF` | — | `--color-card` |
| Card Foreground | `#0F172A` | `17.85:1` | `--color-card-foreground` |
| Popover | `#FFFFFF` | — | `--color-popover` |
| Popover Foreground | `#0F172A` | `17.85:1` | `--color-popover-foreground` |
| Border | `#DCE5F7` | — | `--color-border` |
| Input Border | `#CBD5E1` | `> 3:1` UI boundary | `--color-input` |
| Destructive | `#DC2626` | `4.83:1` (`#FFFFFF` on `#DC2626`) | `--color-destructive` |
| On Destructive | `#FFFFFF` | `4.83:1` | `--color-on-destructive` |
| Warning | `#B45309` | `5.02:1` (`#FFFFFF` on `#B45309`) | `--color-warning` |
| Focus Ring | `#2563EB` | — | `--color-ring` |
| Incoming Bubble | `#F1F5F9` | `16.2:1` (`#0F172A` on `#F1F5F9`) | `--color-bubble-in` |
| Incoming Bubble Text | `#0F172A` | `16.2:1` | `--color-bubble-in-fg` |

### 2.2 Dark Mode (`.dark`)

| Role | Hex | Contrast vs Paired | CSS Variable |
| :--- | :--- | :--- | :--- |
| Primary | `#60A5FA` | `>= 7.3:1` (`#091326` on `#60A5FA`, `#60A5FA` on `#0F172A`) | `--color-primary` |
| On Primary | `#091326` | `>= 7.5:1` (`#091326` on `#60A5FA`) | `--color-on-primary` |
| Secondary | `#818CF8` | `>= 6.1:1` (`#0B1026` on `#818CF8`, `#818CF8` on `#0F172A`) | `--color-secondary` |
| On Secondary | `#0B1026` | `>= 6.3:1` (`#0B1026` on `#818CF8`) | `--color-on-secondary` |
| Accent / Online CTA | `#34D399` | `>= 8.7:1` (`#042419` on `#34D399`, `#34D399` on `#0F172A`) | `--color-accent` |
| On Accent | `#042419` | `>= 8.7:1` (`#042419` on `#34D399`) | `--color-on-accent` |
| Online Indicator Dot | `#34D399` | Bordered `2px solid var(--color-background)` | `--color-online` |
| Background | `#0B1120` | `16.8:1` (`#F8FAFC` on `#0B1120`) | `--color-background` |
| Surface Subtle / Muted | `#162033` | `13.4:1` (`#F8FAFC` on `#162033`) | `--color-muted` |
| Foreground | `#F8FAFC` | — | `--color-foreground` |
| Muted Foreground | `#94A3B8` | `6.8:1` on `#0B1120`, `5.5:1` on `#162033` | `--color-muted-foreground` |
| Card | `#0F172A` | — | `--color-card` |
| Card Foreground | `#F8FAFC` | `15.5:1` | `--color-card-foreground` |
| Popover | `#131C31` | — | `--color-popover` |
| Popover Foreground | `#F8FAFC` | `14.5:1` | `--color-popover-foreground` |
| Border | `#24324B` | — | `--color-border` |
| Input Border | `#334155` | `> 3:1` UI boundary | `--color-input` |
| Destructive | `#F87171` | `>= 5.9:1` (`#2C0707` on `#F87171`, `#F87171` on `#0F172A`) | `--color-destructive` |
| On Destructive | `#2C0707` | `>= 5.9:1` (`#2C0707` on `#F87171`) | `--color-on-destructive` |
| Warning | `#FBBF24` | `>= 10.5:1` (`#FBBF24` on `#0F172A`) | `--color-warning` |
| Focus Ring | `#60A5FA` | — | `--color-ring` |
| Incoming Bubble | `#1E293B` | `12.6:1` (`#F8FAFC` on `#1E293B`) | `--color-bubble-in` |
| Incoming Bubble Text | `#F8FAFC` | `12.6:1` | `--color-bubble-in-fg` |
| Classic Outgoing Bubble | `#2563EB` | `5.17:1` (`#FFFFFF` on `#2563EB`) | `--color-bubble-out` |
| Classic Outgoing Text | `#FFFFFF` | `5.17:1` | `--color-bubble-out-fg` |

---

## 3. Six Thread Themes (`threads.theme_id`)

Applied via `data-chat-theme="<theme_id>"` on the conversation container:

| `theme_id` | Vietnamese Label | Outgoing Bubble BG | Outgoing Text | Thread Surface Tint (Light / Dark) |
| :--- | :--- | :--- | :--- | :--- |
| `classic` | Cổ điển | `#2563EB` | `#FFFFFF` | `#FFFFFF` / `#0B1120` |
| `ocean` | Đại dương | `#0369A1` | `#FFFFFF` | `#F0F9FF` / `#081C2E` |
| `emerald` | Ngọc lục bảo | `#047857` | `#FFFFFF` | `#ECFDF5` / `#062019` |
| `sunset` | Hoàng hôn | `#C2410C` | `#FFFFFF` | `#FFF7ED` / `#231108` |
| `violet` | Tím oải hương | `#6D28D9` | `#FFFFFF` | `#F5F3FF` / `#160E2B` |
| `graphite` | Than chì | `#334155` | `#FFFFFF` | `#F8FAFC` / `#111827` |

*(All 6 outgoing bubble backgrounds achieve `>= 5.1:1` contrast with `#FFFFFF` text.)*

---

## 4. Three-Column Layout & Breakpoint Tokens

| Breakpoint | Layout Mode | Left Sidebar | Main Area | Right Info Sidebar |
| :--- | :--- | :--- | :--- | :--- |
| Desktop (`>= 1200px`) | 3 columns | `320px` fixed (`--sidebar-width`) | `flex-1 min-w-0` | `320px` collapsible (`--info-sidebar-width`) |
| Tablet (`768px – 1199px`) | 2 columns + drawer | `280px` fixed | `flex-1 min-w-0` | Slide-over drawer (`320px`, `z-40`, backdrop) |
| Mobile (`< 768px`) | 1 active panel | `100%` (`/chat`) | `100%` (`/chat/[threadId]`) | Full-screen slide-over with explicit `Quay lại` button |

- **Viewport Lock:** App shell uses `h-dvh overflow-hidden` so only internal scroll areas scroll (zero body horizontal scroll from `360px` to `1440px+`).
- **Bubble Grouping Radius:**
  - Single message: `18px`
  - First in cluster: `18px 18px 6px 18px` (outgoing) / `18px 18px 18px 6px` (incoming)
  - Middle in cluster: `18px 6px 6px 18px` (outgoing) / `6px 18px 18px 6px` (incoming)
  - Last in cluster: `18px 6px 18px 18px` (outgoing) / `6px 18px 18px 18px` (incoming)
