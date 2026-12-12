# Monopoly Bank & Deeds

**Luxury Boardroom & Fintech** real-time multi-device digital banking, Title Deed registry, Free Parking vault, and transaction infrastructure for playing the physical *Monopoly* board game with family and friends.

## Live App & Table QR Code (GitHub Pages PWA)
- **Live URL:** `https://profjoelnewman.github.io/monopoly-bank-deeds/`

![Scan to open Monopoly Bank & Deeds](./public/icons/monopoly-bank-deeds-qr.png)

### How to Start Family Game Night
1. **Banker:** Open `https://profjoelnewman.github.io/monopoly-bank-deeds/` and tap **Open New Bank Vault**.
2. **Invite Everyone:** Tap **QR & Join Link** in the Banker header so everyone can scan the QR code with their phone camera (or text them the 1-tap `/?room=XXXXX` join link, or tap **Seat QR** on any player's card for a direct personal wallet QR!).
3. **Kids Without Phones (Proxy Players):** Check **Proxy (No Phone)** when adding a player in the Banker Portal—or tap any player pill in the top **Device Switcher Bar** to manage their wallet directly.
4. **Solo Testing / Pass-and-Play:** Tap **Launch Interactive Demo** on the home screen to try an instant 4-player family table with a 1-tap simulated multi-player switcher bar.

## Complete Monopoly Feature Set
- **Host-Authoritative Real-Time Sync:** Dual-engine **PeerJS WebRTC P2P** + **Cloud WSS Retained-State Auto-Failover** + **`BroadcastChannel`** with `localStorage` persistence and automatic phone screen-wake reconnection.
- **All 28 Canonical US Monopoly Deeds + Get Out of Jail Free Cards:**
  - 22 Color Properties across all 8 groups, 4 Railroads (`$25 / $50 / $100 / $200` + `2×` Chance toggle), and 2 Utilities (`4× / 10×` dice roll + `10×` Chance toggle).
- **Every Monopoly Transaction Covered:**
  - **Bank → Player:** Pass GO (`+$200` or optional `$400` exact-landing rule), Chance & Community Chest payouts, Banker custom credits/adjustments, property purchases at list price, custom **Auction Bids**, and **Live Phone Auctions**.
  - **Player → Bank & Free Parking:** Income Tax (`$200` or automatic `10%` net-worth calculator), Luxury Tax (`$100` / classic `$75`), Jail Bail (`$50`), **Street Repairs Auto-Calculator** (`$25/$100` Chance & `$40/$115` Chest computed directly from live houses/hotels), **Chairman of the Board** / **Birthday** multi-player sweeps, and configurable **Free Parking Vault** routing & claims.
  - **Building & Mortgaging:** Full color-set & zero-mortgaged-sibling checks, **32 Houses / 12 Hotels** Bank inventory tracking (including Hotel housing-shortage liquidation), **Even-Building Rule** enforcement, 50% building sellbacks, and `50%` mortgage / `110%` unmortgage math.
  - **Player ↔ Player:** Smart auto-calculated **Pay Rent** & **Rent Bills**, direct cash transfers, and a **Multi-Asset Trade Builder** (Cash + Multiple Deeds + Get Out of Jail Free cards + 10% mortgaged deed transfer handling).
  - **Bankruptcy & Multi-Step Undo:** Official Bankruptcy to another Player (auto-liquidating buildings at 50% first) or to the Bank, automatic Victory detection, live filterable **Transaction Ledger**, and multi-step **Banker Undo**.

## Local Development

```bash
npm install
npm test         # Run Vitest unit, 350-step invariant stress, sync & UI integration tests
npm run dev      # Start Vite dev server
npm run build    # Type-check & build production bundle to dist/
```
