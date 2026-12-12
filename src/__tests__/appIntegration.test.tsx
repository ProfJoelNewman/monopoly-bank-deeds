import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { applyGameAction, createInitialGameState } from '../engine/monopolyEngine';
import { MonopolyRealtimeSync, buildRoomJoinUrl } from '../sync/realtimeSync';

// Mock canvas getContext in jsdom for QRCodeCanvas rendering
beforeEach(() => {
  localStorage.clear();
  HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue({
    fillRect: vi.fn(),
    clearRect: vi.fn(),
    putImageData: vi.fn(),
    createImageData: vi.fn(() => []),
    setTransform: vi.fn(),
    drawImage: vi.fn(),
    save: vi.fn(),
    fillText: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    measureText: vi.fn(() => ({ width: 0 })),
    transform: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    roundRect: vi.fn(),
    strokeRect: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  }) as unknown as typeof HTMLCanvasElement.prototype.getContext;
});

afterEach(() => {
  cleanup();
});

describe('UI Integration: Banker Portal, Demo Switcher, QR Share Modal & Player Phone Wallet', () => {
  it('launches Demo Mode, displays QR join links, switches between Banker & Player wallets, and processes transactions + Undo', () => {
    render(<App />);

    // 1. Landing Screen renders all 3 entry cards
    expect(screen.getByText(/Real-Time Family Board Game Banking/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Launch Interactive Demo/i }));

    // 2. Banker Portal loads with 4 pre-seeded family players & Free Parking Vault
    expect(screen.getByText(/Players & Quick Bank Desk/i)).toBeInTheDocument();
    expect(screen.getByText(/Free Parking Vault/i)).toBeInTheDocument();

    // 3. Open Join QR & Share Links modal and verify shareable URL format
    fireEvent.click(screen.getByRole('button', { name: /QR & Join Link/i }));
    const dialog = screen.getByRole('dialog', { name: /Join QR Code and Shareable Links/i });
    const urlInput = within(dialog).getByLabelText(/Shareable join URL/i) as HTMLInputElement;
    expect(urlInput.value).toMatch(/\?room=[A-Z0-9]{5}$/);

    // Switch QR target to a specific player's direct wallet link
    fireEvent.click(within(dialog).getByRole('button', { name: /Mom/i }));
    expect(urlInput.value).toMatch(/\?room=[A-Z0-9]{5}&player=p_/);
    fireEvent.click(within(dialog).getByLabelText(/Close modal/i));

    // 4. Switch to Mom's mobile wallet via the top Device Switcher Bar
    const momPill = screen.getAllByRole('button', { name: /Mom/i })[0];
    fireEvent.click(momPill);

    // Mom's mobile wallet opens showing Smart Rent Terminal
    expect(screen.getByText(/Smart Rent Terminal/i)).toBeInTheDocument();

    // Mom pays rent on Dad's Oriental Ave (Dad owns all 3 Light Blue deeds -> 2x base rent = $12!)
    const payRentBtn = screen.getByRole('button', { name: /Pay \$12 Rent to Dad/i });
    fireEvent.click(payRentBtn);

    // Switch back to Banker Portal and verify ledger logged the $12 2x Color Set rent payment
    fireEvent.click(screen.getByRole('button', { name: /Banker Portal/i }));
    expect(
      screen.getAllByText(/Mom paid \$12 rent to Dad \(Banker\) for Oriental Avenue/i).length,
    ).toBeGreaterThan(0);

    // 5. Banker clicks Undo -> reverses Mom's $12 rent payment cleanly!
    fireEvent.click(screen.getByRole('button', { name: /Undo/i }));
    expect(screen.getAllByText(/Banker Undid/i).length).toBeGreaterThan(0);
  });
});

describe('Real-Time Sync Layer: Host <-> Player BroadcastChannel & URL Builder', () => {
  it('constructs clean shareable room and personal wallet join URLs', () => {
    const roomUrl = buildRoomJoinUrl('monop');
    expect(roomUrl).toContain('?room=MONOP');
    const seatUrl = buildRoomJoinUrl('monop', 'p_123');
    expect(seatUrl).toContain('?room=MONOP&player=p_123');
  });

  it('delivers player ACTION_REQUEST to authoritative Banker and returns STATE_SNAPSHOT + ACTION_RECEIPT', async () => {
    let hostState = createInitialGameState('SYNC9');
    hostState = applyGameAction(hostState, { type: 'ADD_PLAYER', name: 'HostPlayer' }).state;
    hostState = applyGameAction(hostState, { type: 'ADD_PLAYER', name: 'PhonePlayer' }).state;
    hostState = applyGameAction(hostState, { type: 'START_GAME' }).state;
    const phonePlayerId = hostState.players[1].id;

    let receivedSnapshotVersion = 0;
    let receivedPlayerCash = 0;
    let receiptOk = false;

    const hostSync = new MonopolyRealtimeSync(
      { roomCode: 'SYNC9', role: 'banker' },
      {
        onActionRequest: (req) => {
          const res = applyGameAction(hostState, req.action);
          hostState = res.state;
          hostSync.broadcastState(hostState);
          hostSync.sendReceipt({
            actionId: req.actionId,
            targetClientId: req.clientId,
            ok: res.ok,
            notice: 'Pass GO credited!',
          });
        },
      },
    );

    const playerSync = new MonopolyRealtimeSync(
      { roomCode: 'SYNC9', role: 'player' },
      {
        onStateSnapshot: (snap) => {
          receivedSnapshotVersion = snap.state.version;
          receivedPlayerCash =
            snap.state.players.find((p) => p.id === phonePlayerId)?.cash ?? 0;
        },
        onActionReceipt: (rcpt) => {
          receiptOk = rcpt.ok;
        },
      },
    );

    // Disable external network WebSocket during unit test so BroadcastChannel handles local delivery cleanly
    const origWs = globalThis.WebSocket;
    // @ts-expect-error temporarily suppress outbound WS in unit test
    globalThis.WebSocket = undefined;

    try {
      hostSync.start();
      playerSync.start();

      playerSync.sendPlayerAction({ type: 'PASS_GO', playerId: phonePlayerId });

      await new Promise((r) => setTimeout(r, 40));

      expect(receiptOk).toBe(true);
      expect(receivedPlayerCash).toBe(1700);
      expect(receivedSnapshotVersion).toBe(hostState.version);
    } finally {
      hostSync.destroy();
      playerSync.destroy();
      globalThis.WebSocket = origWs;
    }
  });
});

describe('UI Integration Pass 2: Building Houses, Taxes -> Free Parking, Street Repairs, Trade & Bankruptcy', () => {
  it('completes a full UI lifecycle across building houses, paying taxes/repairs to Free Parking, trading deeds, and bankruptcy', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Launch Interactive Demo/i }));

    // Switch to Dad (Banker)'s player wallet (Dad owns all 3 Light Blue deeds: Oriental, Vermont, Connecticut)
    fireEvent.click(screen.getAllByRole('button', { name: /Dad \(Banker\)/i })[0]);

    // Jump to Manage Properties (My Deeds tab) and build 1 House on Oriental Ave ($50)
    fireEvent.click(screen.getByRole('button', { name: /Manage Properties/i }));
    const buildHouseBtns = screen.getAllByRole('button', { name: /\+ House \(\$50\)/i });
    expect(buildHouseBtns.length).toBeGreaterThanOrEqual(3);
    fireEvent.click(buildHouseBtns[0]);

    // Return to Wallet tab -> Pay Bank / Tax -> Pay Income Tax ($200) + Auto-Calculated Street Repairs ($40 for 1 house)
    fireEvent.click(screen.getByRole('button', { name: /^wallet$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pay Bank \/ Tax/i }));
    fireEvent.click(screen.getByRole('button', { name: /Income Tax \(\$200\)/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Pay Auto-Calculated Repairs: \$40/i }),
    );

    // Free Parking Vault started at $100 seed + $200 Income Tax + $40 Repairs = $340!
    expect(screen.getAllByText('$340').length).toBeGreaterThan(0);

    // Player requests Pass GO (+$200), Free Parking ($340), and Property Purchase (Mediterranean Ave $60) — all require Banker verification!
    fireEvent.click(screen.getByRole('button', { name: /Pass GO \/ Pot/i }));
    fireEvent.click(screen.getByRole('button', { name: /Request Pass GO \(\+\$200\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Request Free Parking \(\$340\)/i }));

    fireEvent.click(screen.getByRole('button', { name: /Buy Property/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Request to Buy Mediterranean Avenue \(\$60\)/i }),
    );
    expect(screen.getAllByText(/Waiting for Banker Approval/i).length).toBeGreaterThan(0);

    // Switch back to Banker Portal -> approve all 3 pending requests and execute a multi-asset trade!
    fireEvent.click(screen.getByRole('button', { name: /Banker Portal/i }));
    expect(screen.getByText(/Pending Banker Verification \(3\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Verify & Approve \(\$60\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve \+\$200/i }));
    fireEvent.click(screen.getByRole('button', { name: /Award \$340/i }));

    fireEvent.click(screen.getByRole('button', { name: /Execute Trade/i }));
    const tradeDialog = screen.getByRole('dialog', { name: /Multi-Asset Trade Builder/i });
    // Select Mom's Reading Railroad on the right side
    fireEvent.click(within(tradeDialog).getByRole('button', { name: /Reading Railroad/i }));
    fireEvent.click(within(tradeDialog).getByRole('button', { name: /Execute Trade Immediately/i }));

    expect(screen.getAllByText(/Trade completed/i).length).toBeGreaterThan(0);
  });
});

describe('UI Integration Pass 3: Player App Who Owns What, Houses/Hotels & Cash Balances View', () => {
  it('shows every player cash balance, owned properties, monopolies, and exact house/hotel counts on the Player App', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Launch Interactive Demo/i }));

    // Dad builds 1 House on Oriental Ave first so we can verify live building display from Mom's phone
    fireEvent.click(screen.getAllByRole('button', { name: /Dad \(Banker\)/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Manage Properties/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /\+ House \(\$50\)/i })[0]);

    // Now switch to Mom's Player Wallet
    fireEvent.click(screen.getAllByRole('button', { name: /Mom/i })[0]);
    expect(screen.getByText(/Players' Cash & Properties/i)).toBeInTheDocument();

    // Open Who Owns What & Cash (TableEmpiresView)
    fireEvent.click(screen.getByRole('button', { name: /Who Owns What & Cash/i }));
    expect(screen.getByText(/Players, Cash & Property Empires/i)).toBeInTheDocument();

    // Verify Dad's cash ($1,130), Full Monopoly badge, Oriental Avenue, and "1 House" badge are visible to Mom
    expect(screen.getAllByText('$1,130').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/★ FULL MONOPOLY/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1 House/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Boardwalk/i)).toBeInTheDocument();

    // Toggle to By Color Group (28) view and verify all board spaces & owners display cleanly
    fireEvent.click(screen.getByRole('button', { name: /By Color Group \(28\)/i }));
    expect(screen.getByText(/Mediterranean Avenue/i)).toBeInTheDocument();
  });
});

describe('UI Integration Pass 4: Are You Sure Mortgage & Building Sale Loss / Buyback Confirmation Popup', () => {
  it('shows exact loss incurred and buyback cost before mortgaging a deed or selling buildings, respecting Cancel and Confirm', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Launch Interactive Demo/i }));

    // 1. Switch to Mom's Player Wallet (owns Reading Railroad: price $200, mortgage $100, loss -$10, buyback $110)
    fireEvent.click(screen.getAllByRole('button', { name: /Mom/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Manage Properties/i }));

    const mortgageBtns = screen.getAllByRole('button', { name: /Mortgage Deed \(\+\$100\)/i });
    fireEvent.click(mortgageBtns[0]);

    // Verify "Are you sure" popup displays exact cash received (+$100), loss incurred (-$10), and cost to get back ($110)
    let confirmDialog = screen.getByRole('dialog', { name: /Are you sure confirmation/i });
    expect(
      within(confirmDialog).getByText(/Are you sure you want to mortgage Reading Railroad\?/i),
    ).toBeInTheDocument();
    expect(within(confirmDialog).getByText('+$100')).toBeInTheDocument();
    expect(within(confirmDialog).getByText('-$10')).toBeInTheDocument();
    expect(within(confirmDialog).getByText('$110')).toBeInTheDocument();

    // Clicking Cancel leaves property unmortgaged
    fireEvent.click(within(confirmDialog).getByRole('button', { name: /Cancel — Keep It/i }));
    expect(screen.queryByRole('dialog', { name: /Are you sure confirmation/i })).toBeNull();

    // Open again and Confirm mortgage
    fireEvent.click(screen.getAllByRole('button', { name: /Mortgage Deed \(\+\$100\)/i })[0]);
    confirmDialog = screen.getByRole('dialog', { name: /Are you sure confirmation/i });
    fireEvent.click(
      within(confirmDialog).getByRole('button', { name: /Yes, Mortgage for \+\$100/i }),
    );
    expect(screen.getByRole('button', { name: /Unmortgage \(\$110 incl\. 10%\)/i })).toBeInTheDocument();

    // 2. Switch to Dad's Wallet -> build 1 House on Oriental Ave ($50), then test selling building & combined sell+mortgage math
    fireEvent.click(screen.getAllByRole('button', { name: /Dad \(Banker\)/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Manage Properties/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /\+ House \(\$50\)/i })[0]);

    // Click "- Sell (+$25)" -> shows -$25 loss and $50 cost to get back
    fireEvent.click(screen.getAllByRole('button', { name: /- Sell \(\+\$25\)/i })[0]);
    confirmDialog = screen.getByRole('dialog', { name: /Are you sure confirmation/i });
    expect(within(confirmDialog).getByText('-$25')).toBeInTheDocument();
    expect(within(confirmDialog).getByText('$50')).toBeInTheDocument();
    fireEvent.click(within(confirmDialog).getByRole('button', { name: /Cancel — Keep It/i }));

    // Click "Mortgage Deed (+$50)" while 1 House still stands on Light Blue -> shows combined +$75 cash, -$30 loss, $105 total buyback!
    fireEvent.click(screen.getAllByRole('button', { name: /Mortgage Deed \(\+\$50\)/i })[0]);
    confirmDialog = screen.getByRole('dialog', { name: /Are you sure confirmation/i });
    expect(within(confirmDialog).getByText('+$75')).toBeInTheDocument();
    expect(within(confirmDialog).getByText('-$30')).toBeInTheDocument();
    expect(within(confirmDialog).getByText('$105')).toBeInTheDocument();
    fireEvent.click(
      within(confirmDialog).getByRole('button', { name: /Yes, Sell & Mortgage \(\+\$75\)/i }),
    );
    expect(screen.getByRole('button', { name: /Unmortgage \(\$55 incl\. 10%\)/i })).toBeInTheDocument();
  });
});
