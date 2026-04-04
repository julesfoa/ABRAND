# ABRAND Frontend Plan

## Overview

ABRAND is an onchain liquidity protocol connecting retail investors with institutional hedge fund capital. Users deposit USDC into a shared pool and receive abUSDC 1:1. Whitelisted hedge funds redeem abUSDC for USDC, then off-ramp to USD via Bridge.xyz.

**Target chain:** Base Sepolia (testnet) → Base (mainnet)
**Stack:** Next.js App Router + Tailwind + wagmi + viem + RainbowKit

---

## App Structure

```
/app
  /                    → Landing / connect wallet
  /deposit             → Depositor flow (anyone)
  /redeem              → Hedge fund flow (whitelisted only)
  /admin               → Admin panel (whitelist management)
  /convert             → Bridge.xyz off-ramp (post-redeem)
  /api/bridge          → Server-side Bridge.xyz proxy
```

---

## Pages & Components

### Landing (`/`)
**Hierarchy:** Protocol name + value prop → Pool stat (trust signal) → Connect Wallet CTA → How it works (3 steps)

- Navbar: Logo | `totalLiquidity()` display | Connect Wallet (RainbowKit)
- Hero: "ABRAND" + tagline ("Institutional liquidity, onchain") + Connect Wallet CTA
- Single unified audience message — role separation (depositor vs hedge fund vs admin) happens after wallet connect [DECIDED]
- Pool stat: Total USDC in pool — displayed prominently as social proof, formatted as "$2.4M USDC" (abbreviated, institutional) [DECIDED]
- "How it works" section: 3 steps (Deposit USDC → Receive abUSDC → Hedge funds redeem), text-only, no card grid
- Role-based navigation after connect: Depositor → /deposit, Hedge Fund → /redeem, Admin → /admin

### Deposit (`/deposit`)
**Hierarchy:** Amount input + live preview → Step indicator → Confirm button

- USDC balance display (your max)
- Amount input with "MAX" shortcut
- Live preview: "You'll receive X abUSDC" (always 1:1)
- Trust copy near input: "abUSDC represent your pool position. Freely transferable, redeemable by approved hedge funds."
- Step indicator: Step 1: Approve USDC → Step 2: Deposit
- Step indicator sub-label: "Two steps required — standard for ERC-20 tokens."
- Deposit button (disabled until amount > 0)
- abUSDC balance display (post-deposit confirmation)
- Transaction status (pending / confirmed / failed)
- Success moment: on confirmed deposit, briefly highlight the abUSDC balance with a subtle green pulse animation (1 CSS transition, not a celebration screen). Text: "Deposit confirmed. You now hold X abUSDC."

### Redeem (`/redeem`)
**Hierarchy:** abUSDC balance + amount input → live preview → Redeem → Convert to USD

- Gated: non-whitelisted addresses see "Your wallet is not approved for redemption. Contact ABRAND admin." — not a blank page
- abUSDC balance display (your available shares)
- Zero abUSDC state: "You have 0 abUSDC. To acquire shares, contact the ABRAND team." with a contact link (mailto or Telegram) [DECIDED]
- Amount input with "MAX" shortcut
- Live preview: "You'll receive X USDC" (always 1:1)
- Redeem button
- Post-redeem: "Convert to USD" button (visible but disabled until after successful redeem)
- → /convert

### Convert (`/convert`)
**Hierarchy:** Amount confirmation → Beneficiary details → Bank details → Submit

**Step 1: Confirm amount**
- "Converting X USDC to USD" (pre-filled from redeem, not editable here)
- Estimated arrival: "1-3 business days" (static copy)

**Step 2: Beneficiary details**
- Full legal name (text input, required)
- Bank country (select, default: United States)

**Step 3: Bank details (US)**
- Bank name (text input)
- Account number (text input, masked)
- Routing number (text input, 9 digits, validated)

**Step 4: Submit**
- "Initiate Wire Transfer" button
- Calls `POST /api/bridge` with `{ amount, beneficiary: { name }, bank: { name, account, routing, country } }`

**Success state:** "Wire initiated. Reference: [ref number]. Funds arrive in 1-3 business days."

**Post-wire state (user returns to app before funds arrive):** The /convert page or /redeem page has no persistent state tracking. Do not attempt to show wire status — Bridge.xyz status polling is out of scope. Instead: on the success screen, add copy: "You'll receive a confirmation email from Bridge.xyz. No further action needed in this app." This sets expectations and closes the emotional loop.

**Notes:**
- Form is single-column, max 480px
- Validation: routing number 9 digits, account non-empty
- "Back to Redeem" link if user wants to cancel
- Calls `/api/bridge` (server-side proxy — BRIDGE_API_KEY never exposed to client)

### Admin (`/admin`)
**Hierarchy:** Add hedge fund form (primary action) → current whitelist table

- Gated: non-admin addresses redirected to landing
- "Add hedge fund" input: ETH address field + Add button
- Whitelist table: Address | Added | Remove action
  - Address display: truncated (0x1234...5678), monospace, links to basescan.org/address/... [DECIDED]
- Empty state: "No hedge funds whitelisted yet. Add the first one above."
- Remove confirmation: inline "Are you sure?" — not a modal

---

## Navigation Flow

```
/ (landing, not connected)
  → connect wallet
    → isHedgeFund? → /redeem
    → isAdmin?     → /admin
    → else         → /deposit

/deposit
  → after successful deposit: stay on /deposit, show updated balance
  → navbar: all tabs visible (Deposit active)

/redeem
  → after successful redeem: show "Convert to USD" button
  → click "Convert to USD" → /convert

/convert
  → after wire initiated: show success state, "Back to home" link → /
  → "Back to Redeem" → /redeem

/admin
  → no outbound navigation — stays on /admin
```

**Tab visibility rules (navbar):**
- All users: Deposit tab always visible
- Hedge fund (isHedgeFund): + Redeem tab
- Admin (address === NEXT_PUBLIC_ADMIN): + Admin tab
- Not connected: Connect Wallet CTA only

---

## Role Detection

**Batch all on-chain reads into one multicall with `useReadContracts`:**

```ts
const { data } = useReadContracts({
  contracts: [
    { address: POOL, abi: poolAbi,    functionName: 'totalLiquidity' },
    { address: POOL, abi: poolAbi,    functionName: 'isHedgeFund',   args: [address] },
    { address: USDC, abi: erc20Abi,   functionName: 'balanceOf',     args: [address] },
    { address: ABUSDC, abi: erc20Abi, functionName: 'balanceOf',     args: [address] },
  ],
  query: { enabled: !!address, refetchInterval: 15_000 }  // poll every 15s [DECIDED]
})
// data[0] = totalLiquidity, data[1] = isHedgeFund, data[2] = usdcBalance, data[3] = abusdcBalance
```

- One RPC call (multicall) instead of 4 [DECIDED]
- All 4 values load or fail together — consistent loading state
- compare address to NEXT_PUBLIC_ADMIN → show/hide Admin tab (no on-chain call needed)

---

## Transaction Flows

### Deposit (2-step)

**Hook sequence (critical — do not skip receipt-wait):**

```
Step 1: Approve
  const { writeContract: approve, data: approveTxHash } = useWriteContract()
  const { isSuccess: approveConfirmed } = useWaitForTransactionReceipt({ hash: approveTxHash })

Step 2: Deposit (gated on approveConfirmed)
  const { writeContract: deposit } = useWriteContract()
  useEffect(() => {
    if (approveConfirmed) deposit({ ... })
  }, [approveConfirmed])
```

**State machine:**
```
IDLE → APPROVING (TX submitted) → APPROVE_CONFIRMED → DEPOSITING → DONE
                  ↓ error              ↓ error            ↓ error
               APPROVE_FAILED      (unreachable)      DEPOSIT_FAILED
```

- Button shows current state label: "Approve USDC" → "Approving..." → "Deposit" → "Depositing..." → "Done"
- Step indicator updates on each state transition

### Redeem
1. Check `isHedgeFund(address)` → gate render
2. `useWriteContract` → `ABRANDPool.redeem(amount)`
3. Wait for receipt → unlock "Convert to USD"

### Bridge.xyz Off-Ramp
1. `POST /api/bridge` with `{ amount, bankDetails }`
2. Show wire confirmation

---

## Environment Variables

```
NEXT_PUBLIC_ABRAND_POOL_ADDRESS=
NEXT_PUBLIC_ACCESS_REGISTRY_ADDRESS=
NEXT_PUBLIC_ABUSDC_ADDRESS=          # abUSDC ERC-20 token deployed by ABRANDPool [ADDED]
NEXT_PUBLIC_USDC_ADDRESS=0x036CbD53842c5426634e7929541eC2318f3dCF7e
NEXT_PUBLIC_ADMIN_ADDRESS=
NEXT_PUBLIC_CHAIN_ID=84532
BRIDGE_API_KEY=
```

---

## Design Direction

**Classifier:** HYBRID — marketing landing + app UI forms.

**Visual direction:** Dark/minimal. Deep navy (#0A0E1A) or near-black background. USDC blue (#2775CA) as single accent. Monospace or tight sans-serif for numbers (tabular figures). Body: **Geist** (via `next/font/local` or `geist` npm package). [DECIDED]

**Typography hierarchy:**
- Display: 48–64px, tight tracking, white — product name and hero stat
- Heading: 24–32px, medium weight — section titles
- Body: 16px, 1.5 line-height — descriptions and trust copy
- Monospace: numbers, addresses, amounts — always tabular-nums

**Color system (CSS variables):**
```
--bg:        #0A0E1A   (near-black)
--surface:   #141824   (card/form background)
--border:    #1E2535   (subtle borders)
--text:      #F0F2F7   (primary text)
--muted:     #6B7280   (secondary/placeholder text)
--accent:    #2775CA   (USDC blue — CTAs, active states)
--success:   #22C55E   (confirmed TXs)
--error:     #EF4444   (errors)
```

**Spacing scale:** 4px base unit. Use 8, 12, 16, 24, 32, 48, 64px. No arbitrary values.

**Border radius:** 4px (inputs, buttons) / 8px (cards/surfaces). No bubbly large radius.

**Component patterns:**
- Buttons: filled (#2775CA) for primary, outlined for secondary, text-only for tertiary. 44px min height (touch target). No border-radius > 8px.
- Inputs: 1px border (#1E2535), 4px radius, 16px padding. Left-aligned label above. No floating labels.
- Form pages: max-width 480px, centered on page with generous vertical padding. Single-column.
- Navbar: full-width, `--surface` bg, 64px height, logo left / pool stat center / wallet right.
- Addresses: always truncated (0x1234...5678), monospace font, clickable to copy.

**Anti-slop rules (enforced in implementation):**
- No purple/violet/indigo
- No 3-column icon-card grid in "how it works" — use a horizontal 3-step numbered flow
- No icons in colored circles
- Form inputs: left-aligned, NOT centered
- Hero: full-bleed dark background, NOT inset/rounded/tiled
- No generic DeFi copy ("unlock", "gateway", "revolutionize")
- Amounts/addresses in monospace font always

---

## Key Technical Decisions

| Decision | Choice | Reason |
|---|---|---|
| Wallet | RainbowKit + wagmi | Best DX, supports Base + Coinbase Wallet |
| Chain reads | viem public client | Lightweight |
| Contract calls | wagmi `useWriteContract` | Built-in tx state management |
| Styling | Tailwind | In stack, fast |
| Routing | Next.js App Router | No extra setup |
| Bridge.xyz proxy | Next.js API route | Keeps API key server-side |
| Wrong network | wagmi configured with Base Sepolia only; RainbowKit auto-shows Switch Network modal [DECIDED] | Prevents silent contract call failures |
| Contract ABIs | Copy from `forge build` output → `/src/abi/ABRANDPool.json` and `/src/abi/AccessRegistry.json` [DECIDED] | Simple, explicit, no symlink fragility |
| /api/bridge auth | Wallet signature verification: client signs a message, server verifies with viem `verifyMessage()` [DECIDED] | Ensures only wallet holder submits wire requests |

## wagmi Config (src/lib/wagmi.ts)

```ts
import { createConfig, http } from 'wagmi'
import { baseSepolia } from 'wagmi/chains'
import { getDefaultConfig } from '@rainbow-me/rainbowkit'

export const config = getDefaultConfig({
  appName: 'ABRAND',
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID!,
  chains: [baseSepolia],          // Base Sepolia ONLY — enforces network
  transports: {
    [baseSepolia.id]: http(process.env.NEXT_PUBLIC_RPC_URL),
  },
})
```

Add `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` and `NEXT_PUBLIC_RPC_URL` to env vars.

## /api/bridge Auth Flow

```
1. Client: generate message = `ABRAND wire transfer ${amount} ${timestamp}`
2. Client: sign with wallet → signature
3. Client: POST /api/bridge { amount, bankDetails, address, signature, message }
4. Server: viem verifyMessage({ address, message, signature })
5. Server: check isHedgeFund(address) via RPC (or trust the signature is enough for hackathon)
6. Server: call Bridge.xyz API
```

---

## Responsive Layout

| Breakpoint | Behavior |
|---|---|
| Desktop ≥1024px | Full layout. Navbar: logo + pool stat (center) + wallet button. Forms: 480px max-width centered. |
| Tablet 768–1023px | Same as desktop. |
| Mobile <768px | Navbar: logo + wallet button only. Pool stat moves below hero. Forms: full-width with 16px horizontal padding. All touch targets ≥44px. |

**Primary use case is desktop** (MetaMask users). Mobile must not break but is not the primary target for the hackathon.

**Wallet support:** RainbowKit with WalletConnect enabled. Supports MetaMask, Coinbase Wallet, Rainbow, and any WalletConnect-compatible wallet. [DECIDED]

---

## Accessibility Baseline

- All interactive elements keyboard-navigable via Tab
- Focus rings: 2px solid #2775CA, 2px offset — NOT `outline: none`
- `aria-busy="true"` on buttons during TX
- `aria-live="polite"` on transaction status region
- `role="status"` on confirmation messages
- Color contrast: #F0F2F7 on #0A0E1A = 15.4:1 (WCAG AAA). ✓
- Form labels always visible above inputs (no placeholder-as-label pattern)
- Amount inputs: `inputMode="decimal"` for mobile numeric keyboard
- Addresses: `aria-label="Wallet address"` on truncated displays

**ARIA landmark structure (per page):**
```html
<header role="banner">        <!-- Navbar -->
<main role="main">            <!-- Page content -->
  <section aria-label="...">  <!-- e.g. "Deposit USDC", "Redeem abUSDC" -->
    <form aria-label="...">   <!-- e.g. "Deposit form" -->
      <output aria-live="polite"> <!-- TX status -->
<footer role="contentinfo">   <!-- optional, skip if no footer -->
```

**Tab order (deposit page):** Amount input → MAX button → Deposit button → TX status (not focusable, aria-live)

**Tab order (redeem page):** Amount input → MAX button → Redeem button → Convert to USD button (disabled until redeem succeeds)

---

## Interaction State Coverage

| Feature | Loading | Empty | Error | Success | Partial |
|---|---|---|---|---|---|
| Landing — pool stat | "Loading..." skeleton | "$0 USDC" with explanation | "Stats unavailable" | Live $ number | — |
| Wallet connect | RainbowKit spinner | — | "Connection failed, try again" | Address shown in navbar | — |
| Deposit — USDC balance | Skeleton number | "0 USDC — get USDC on Base" with faucet link | "Balance unavailable" | Live balance | — |
| Deposit — approve tx | "Approving..." spinner, button disabled | — | "Approval failed: [reason]" | Step 1 ✓, proceed to Step 2 | — |
| Deposit — deposit tx | "Depositing..." spinner, button disabled | — | "Deposit failed: [reason]" | "X abUSDC received" confirmation | — |
| Redeem — whitelist check | Skeleton / gated state loading | — | "Whitelist check failed" | Redeem form shown | — |
| Redeem — abUSDC balance | Skeleton number | "0 abUSDC — acquire shares first" | "Balance unavailable" | Live balance | — |
| Redeem — redeem tx | "Redeeming..." spinner, button disabled | — | "Redemption failed: [reason]" | "X USDC received — Convert to USD unlocked" | — |
| Convert — bank form | — | Form empty state: placeholder hints | "Transfer failed: [reason from Bridge.xyz]" | "Wire initiated — ref # shown" | Partial: API call sent but pending |
| Admin — whitelist table | Skeleton rows | "No hedge funds whitelisted yet. Add one above." | "Failed to load whitelist" | Table with rows | — |
| Admin — add hedge fund | "Adding..." spinner | — | "Invalid address" / "Already whitelisted" / "TX failed" | Row added to table | — |
| Admin — remove hedge fund | "Removing..." inline spinner | — | "Remove failed: [reason]" | Row removed from table | — |

**Error display pattern:** Errors appear inline below the relevant form field or button. No toast popups. No modals. One sentence, actionable. [DECIDED]

**Loading pattern:** Skeleton for balances/stats. Spinner + disabled state on buttons during TX.

---

## Test Plan

**Framework:** Vitest (native to Vite/Next.js ecosystem, no config overhead)

**Minimum viable test suite (2 files):**

### `src/app/api/bridge/__tests__/route.test.ts`
```
✓ valid signature + valid fields → calls Bridge.xyz, returns 200
✓ invalid signature → returns 401
✓ missing routing number → returns 400
✓ routing number not 9 digits → returns 400
✓ Bridge.xyz API error → returns 502
✓ missing bank name → returns 400
```
Mock Bridge.xyz with `vi.mock()`. Use viem `verifyMessage()` in a testable way (extract to a pure function).

### `src/hooks/__tests__/useDepositFlow.test.ts`
```
✓ IDLE: deposit button renders as "Approve USDC"
✓ APPROVING: button shows "Approving...", is disabled
✓ APPROVE_CONFIRMED: automatically triggers deposit call
✓ DEPOSITING: button shows "Depositing...", is disabled
✓ DONE: shows "Deposit confirmed. You now hold X abUSDC."
✓ APPROVE_FAILED: shows inline error, allows retry
✓ DEPOSIT_FAILED: shows inline error, allows retry
✓ amount > balance: button stays disabled
```
Test the state machine logic only (no wagmi mocking needed if extracted to a pure reducer).

**Not tested (manual QA):** E2E wallet flows, wrong network prompt, admin panel, responsive layout.

---

## Not in Scope (Design Review Deferred)

- Full DESIGN.md / design system — recommend `/design-consultation` post-hackathon
- Screen reader test plan — a11y baseline specified, full audit deferred
- Animation / motion spec — no motion defined, acceptable for hackathon
- abUSDC secondary market UI — explicitly out of scope
- Multi-vault UI — single vault for hackathon demo

---

## What Already Exists

- Nothing (greenfield). Design starts from scratch.
- RainbowKit ships its own wallet connect modal — reuse as-is, do not restyle.
- wagmi/viem provide transaction state — map directly to loading/error/success states.

---

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 0 | — | — |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | — | — |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | CLEAN (PLAN) | 7 issues, 0 critical gaps |
| Design Review | `/plan-design-review` | UI/UX gaps | 2 | CLEAN (FULL) | score: 2/10 → 9/10, 14 decisions |

**VERDICT:** ENG + DESIGN CLEARED — ready to implement.
