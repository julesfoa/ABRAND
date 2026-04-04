# ABRAND Design System

## Visual Direction

Dark/minimal. Deep navy background, USDC blue accent, Geist typeface, monospace numbers.
Institutional fintech energy. NOT a retail crypto app.

---

## Color Tokens

```css
--bg:        #0A0E1A   /* near-black page background */
--surface:   #141824   /* card / form surface */
--border:    #1E2535   /* subtle borders */
--text:      #F0F2F7   /* primary text */
--muted:     #6B7280   /* secondary / placeholder */
--accent:    #2775CA   /* USDC blue — CTAs, active states */
--success:   #22C55E   /* confirmed transactions */
--error:     #EF4444   /* errors */
```

Tailwind config extension:
```js
colors: {
  bg: '#0A0E1A',
  surface: '#141824',
  border: '#1E2535',
  text: '#F0F2F7',
  muted: '#6B7280',
  accent: '#2775CA',
  success: '#22C55E',
  error: '#EF4444',
}
```

---

## Typography

**Font:** Geist (`geist` npm package or `next/font/local`)

| Role | Size | Weight | Notes |
|---|---|---|---|
| Display | 48–64px | 700 | Product name, hero stat |
| Heading | 24–32px | 600 | Section titles |
| Body | 16px | 400 | 1.5 line-height |
| Small | 14px | 400 | Labels, captions |
| Mono | 14–16px | 400 | Addresses, amounts — `font-mono tabular-nums` |

No system font stacks. No Inter as fallback — use Geist consistently.

---

## Spacing Scale

Base unit: 4px.

Allowed values: `4 8 12 16 24 32 48 64px`. No arbitrary values.

---

## Border Radius

- Inputs, buttons: `4px`
- Cards, surfaces: `8px`
- No large/bubbly radius (no `rounded-xl`, `rounded-2xl`)

---

## Components

### Buttons
- Primary: `bg-accent text-white`, 44px min height, 4px radius, 16px horizontal padding
- Secondary: `border border-accent text-accent bg-transparent`
- Tertiary: text-only, `text-accent`
- Disabled: `opacity-50 cursor-not-allowed`
- Loading: spinner icon + disabled state, same size

### Inputs
- Border: `1px solid var(--border)`
- Radius: 4px
- Padding: 16px horizontal, 12px vertical
- Label: always above input, never floating
- Focus: `border-accent outline-none ring-2 ring-accent ring-offset-2`

### Navbar
- Height: 64px
- Background: `--surface`
- Layout: logo left | pool stat center | wallet button right
- Pool stat format: `$2.4M USDC` (abbreviated)

### Addresses
- Always truncated: `0x1234...5678`
- Font: monospace
- Clickable: copy to clipboard + link to Basescan

### Form Pages
- Max-width: 480px
- Centered on page
- Single-column

---

## Anti-Slop Rules

- No purple/violet/indigo
- No 3-column icon-card grid
- No icons in colored circles
- Form inputs left-aligned
- Hero: full-bleed dark background
- No generic DeFi copy
- Amounts/addresses always in monospace

---

## Accessibility Baseline

- Focus rings: `2px solid #2775CA, offset 2px` — never `outline: none`
- Touch targets: 44px minimum
- Color contrast: `--text` on `--bg` = 15.4:1 (WCAG AAA)
- `aria-busy="true"` on buttons during transactions
- `aria-live="polite"` on transaction status regions
- `inputMode="decimal"` on amount inputs
