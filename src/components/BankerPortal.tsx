import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BellRing,
  Building2,
  CarFront,
  Check,
  Crown,
  Gavel,
  Home,
  Landmark,
  LogOut,
  Plus,
  QrCode,
  Settings,
  Sliders,
  Sparkles,
  Undo2,
  UserPlus,
  Wifi,
  X,
} from 'lucide-react';
import {
  BANK_PAYOUT_PRESETS,
  GROUP_META,
  GROUP_ORDER,
  MONOPOLY_PROPERTIES,
  PLAYER_TOKENS,
  PROPERTY_BY_ID,
} from '../data/properties';
import {
  MAX_BANK_HOTELS,
  MAX_BANK_HOUSES,
  calculatePlayerNetWorth,
  formatCurrency,
  getPlayerBuildingCounts,
  getPlayerProperties,
} from '../engine/monopolyEngine';
import type { TransportStatus } from '../sync/realtimeSync';
import type {
  GameAction,
  GameState,
  PlayerTokenId,
  PropertyGroup,
} from '../types/monopoly';
import { DeedCard } from './DeedCard';
import { LedgerFeed } from './LedgerFeed';
import { PlayerPhoneView } from './PlayerPhoneView';
import { QrShareModal } from './QrShareModal';
import { TradeBuilderModal } from './TradeBuilderModal';

interface BankerPortalProps {
  gameState: GameState;
  isDemoMode: boolean;
  bankerViewSeatId: string | null;
  onSelectViewSeat: (playerId: string | null) => void;
  transportStatus: TransportStatus;
  lastShortfall: number | null;
  onClearShortfall: () => void;
  onDispatch: (action: GameAction) => { ok: boolean; error?: string };
  onStartFreshGame: () => void;
  onExit: () => void;
}

export const BankerPortal: React.FC<BankerPortalProps> = ({
  gameState,
  isDemoMode,
  bankerViewSeatId,
  onSelectViewSeat,
  transportStatus,
  lastShortfall,
  onClearShortfall,
  onDispatch,
  onStartFreshGame,
  onExit,
}) => {
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrTargetPlayerId, setQrTargetPlayerId] = useState<string | null>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showTradeModal, setShowTradeModal] = useState(false);

  // Add player form
  const [playerName, setPlayerName] = useState('');
  const [playerToken, setPlayerToken] = useState<PlayerTokenId>('top_hat');
  const [isProxyPlayer, setIsProxyPlayer] = useState(false);

  // Banker Cash Credit / Adjustment modal target
  const [cashModalPlayerId, setCashModalPlayerId] = useState<string | null>(null);
  const [customAdjustAmt, setCustomAdjustAmt] = useState('');
  const [customAdjustReason, setCustomAdjustReason] = useState('');

  // Free Parking award target
  const [fpWinnerId, setFpWinnerId] = useState<string>('');

  // Property Issuance & Auction state
  const [selectedIssuePropId, setSelectedIssuePropId] = useState<string>('');
  const [selectedIssuePlayerId, setSelectedIssuePlayerId] = useState<string>('');
  const [auctionBidPrice, setAuctionBidPrice] = useState<string>('');
  const [deedFilter, setDeedFilter] = useState<
    'unowned' | 'all' | 'owned' | 'mortgaged' | PropertyGroup
  >('unowned');

  const activePlayers = useMemo(
    () => gameState.players.filter((p) => !p.isBankrupt),
    [gameState.players],
  );

  const unownedDeeds = useMemo(
    () => MONOPOLY_PROPERTIES.filter((d) => gameState.properties[d.id]?.ownerId === null),
    [gameState.properties],
  );

  const effectiveIssuePropId =
    unownedDeeds.some((d) => d.id === selectedIssuePropId)
      ? selectedIssuePropId
      : (unownedDeeds[0]?.id ?? '');
  const effectiveIssuePlayerId =
    activePlayers.some((p) => p.id === selectedIssuePlayerId)
      ? selectedIssuePlayerId
      : (activePlayers[0]?.id ?? '');
  const effectiveFpWinnerId =
    activePlayers.some((p) => p.id === fpWinnerId) ? fpWinnerId : (activePlayers[0]?.id ?? '');

  const filteredDeeds = useMemo(() => {
    return MONOPOLY_PROPERTIES.filter((d) => {
      const ps = gameState.properties[d.id];
      if (!ps) return false;
      if (deedFilter === 'unowned') return ps.ownerId === null;
      if (deedFilter === 'owned') return ps.ownerId !== null;
      if (deedFilter === 'mortgaged') return ps.mortgaged;
      if (deedFilter === 'all') return true;
      return d.group === deedFilter;
    });
  }, [gameState.properties, deedFilter]);

  const handleAddPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim()) return;
    const res = onDispatch({
      type: 'ADD_PLAYER',
      name: playerName.trim(),
      token: playerToken,
      isProxy: isProxyPlayer,
    });
    if (res.ok) {
      setPlayerName('');
      const usedAfter = new Set([...gameState.players.map((p) => p.token), playerToken]);
      const nextAvailable = PLAYER_TOKENS.find((t) => !usedAfter.has(t.id))?.id ?? 'top_hat';
      setPlayerToken(nextAvailable);
    }
  };

  const winner = gameState.winnerId
    ? gameState.players.find((p) => p.id === gameState.winnerId)
    : null;

  const cashModalPlayer = cashModalPlayerId
    ? gameState.players.find((p) => p.id === cashModalPlayerId)
    : null;

  const pendingPurchases = gameState.propertyPurchaseRequests ?? [];
  const pendingPayouts = gameState.payoutRequests ?? [];
  const pendingFp = gameState.freeParkingRequests ?? [];
  const totalPendingApprovals =
    pendingPurchases.length + pendingPayouts.length + pendingFp.length;

  return (
    <div className="min-h-screen text-white pb-14">
      {/* High-Visibility Sticky Device / Proxy / Demo Switcher Header */}
      <div className="sticky top-0 z-30 bg-[#0B1712]/95 backdrop-blur-md border-b-2 border-[#FFD15C]/40 shadow-xl">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 max-w-full">
            <button
              type="button"
              onClick={() => onSelectViewSeat(null)}
              className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-extrabold border-2 transition ${
                bankerViewSeatId === null
                  ? 'bg-[#FFD15C] text-[#0B1712] border-[#FFD15C] shadow-md shadow-[#FFD15C]/25'
                  : 'bg-[#172E25] text-white border-white/20 hover:border-[#FFD15C]'
              }`}
            >
              <Landmark className="w-4 h-4" />
              <span>Banker Portal</span>
              {totalPendingApprovals > 0 && (
                <span className="ml-0.5 px-2 py-0.5 rounded-full bg-rose-600 text-white text-xs font-extrabold animate-pulse">
                  {totalPendingApprovals}
                </span>
              )}
            </button>

            {gameState.players.map((p) => {
              const tok = PLAYER_TOKENS.find((t) => t.id === p.token);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectViewSeat(p.id)}
                  className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-bold border-2 transition ${
                    bankerViewSeatId === p.id
                      ? 'bg-emerald-400 text-[#0B1712] border-emerald-300 font-extrabold shadow-md shadow-emerald-400/25'
                      : 'bg-[#172E25] text-white border-white/20 hover:border-emerald-400'
                  }`}
                >
                  <span className="text-base">{tok?.emoji}</span>
                  <span>{p.name}</span>
                  <span
                    className={`font-currency font-extrabold ${
                      bankerViewSeatId === p.id ? 'text-[#0B1712]' : 'text-[#4ADE80]'
                    }`}
                  >
                    {formatCurrency(p.cash)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {isDemoMode && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-400/20 border-2 border-sky-400/60 text-sky-200 text-xs font-extrabold">
                <Sparkles className="w-3.5 h-3.5" /> Demo Switcher Active
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setQrTargetPlayerId(null);
                setShowQrModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-sm hover:bg-[#FFE08A] shadow-md transition"
            >
              <QrCode className="w-4 h-4" />
              <span>QR &amp; Join Link ({gameState.roomCode})</span>
            </button>
            <button
              type="button"
              disabled={gameState.undoStack.length === 0}
              onClick={() => onDispatch({ type: 'UNDO_LAST' })}
              title={
                gameState.undoStack[0]
                  ? `Undo: ${gameState.undoStack[0].label}`
                  : 'No transactions to undo'
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1A342A] border-2 border-[#FFD15C]/50 text-sm font-extrabold text-[#FFE08A] hover:bg-[#234538] disabled:opacity-35 transition"
            >
              <Undo2 className="w-4 h-4" />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              onClick={() => setShowRulesModal(true)}
              className="p-2.5 rounded-xl bg-[#1A342A] border-2 border-white/20 text-white hover:border-[#FFD15C]"
              title="House Rules & Settings"
              aria-label="House Rules and Settings"
            >
              <Settings className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onExit}
              className="p-2.5 rounded-xl bg-[#1A342A] border-2 border-white/20 text-[#D7EBE2] hover:text-rose-300 hover:border-rose-400"
              title="Exit to Home"
              aria-label="Exit to Home"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* If Banker switched to a Simulated / Proxy Player Seat View, render their Mobile Wallet */}
      {bankerViewSeatId !== null ? (
        <div className="pt-3">
          <div className="max-w-xl mx-auto px-3.5 mb-2">
            <div className="rounded-2xl bg-emerald-500/20 border-2 border-emerald-400/60 px-4 py-2.5 flex items-center justify-between text-sm text-emerald-200 font-semibold">
              <span>
                Viewing Player Wallet on Banker Device — tap <strong>Banker Portal</strong> above to
                return
              </span>
              <button
                type="button"
                onClick={() => onSelectViewSeat(null)}
                className="font-extrabold text-white underline ml-2 shrink-0"
              >
                Back to Bank
              </button>
            </div>
          </div>
          <PlayerPhoneView
            key={bankerViewSeatId}
            roomCode={gameState.roomCode}
            gameState={gameState}
            activePlayerId={bankerViewSeatId}
            transportStatus={transportStatus}
            embeddedInBanker
            lastShortfall={lastShortfall}
            onClearShortfall={onClearShortfall}
            onDispatch={onDispatch}
            onExit={() => onSelectViewSeat(null)}
          />
        </div>
      ) : (
        /* ===================================================================== */
        /* MAIN BANKER COMMAND CENTER                                            */
        /* ===================================================================== */
        <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-6 space-y-6">
          {/* Pending Player Verification & Approval Inbox (Property Purchases, Pass GO, Free Parking) */}
          {totalPendingApprovals > 0 && (
            <section className="rounded-3xl bg-gradient-to-r from-[#2A220E] via-[#1E3328] to-[#192F26] border-2 border-[#FFD15C] p-5 space-y-3.5 shadow-2xl">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2.5 text-[#FFD15C] font-display text-lg font-extrabold">
                  <BellRing className="w-6 h-6 animate-bounce" />
                  <span>Pending Banker Verification ({totalPendingApprovals})</span>
                </div>
                <span className="text-xs sm:text-sm text-[#D7EBE2] font-medium">
                  Verify player&apos;s board position before approving
                </span>
              </div>

              <div className="space-y-2.5">
                {/* 1. Property Purchase Verification Requests */}
                {pendingPurchases.map((req) => {
                  const p = gameState.players.find((x) => x.id === req.playerId);
                  const tok = PLAYER_TOKENS.find((t) => t.id === p?.token);
                  const def = PROPERTY_BY_ID[req.propertyId];
                  if (!p || !def) return null;
                  return (
                    <div
                      key={req.id}
                      className="rounded-2xl bg-[#0B1712] border-2 border-emerald-400/60 p-4 flex items-center justify-between flex-wrap gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{tok?.emoji}</span>
                        <div>
                          <div className="text-base font-extrabold text-white flex items-center gap-2 flex-wrap">
                            <span>{p.name} requests to PURCHASE</span>
                            <span
                              style={{ backgroundColor: def.colorHex }}
                              className={`px-2.5 py-0.5 rounded-md text-sm font-extrabold ${
                                def.textOnColor === '#0D1311' ? 'text-[#0B1712]' : 'text-white'
                              }`}
                            >
                              {def.name}
                            </span>
                            <span className="font-currency text-[#FFD15C]">
                              ({formatCurrency(req.price)})
                            </span>
                          </div>
                          <div className="text-xs sm:text-sm text-[#D7EBE2] font-medium mt-0.5">
                            Verify landed on <strong>Board Space #{def.boardPosition}</strong> •{' '}
                            {p.name}&apos;s Cash:{' '}
                            <strong className="font-currency text-[#4ADE80]">
                              {formatCurrency(p.cash)}
                            </strong>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() =>
                            onDispatch({
                              type: 'APPROVE_PROPERTY_PURCHASE',
                              requestId: req.id,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-400 text-[#0B1712] font-extrabold text-sm hover:bg-emerald-300 shadow"
                        >
                          <Check className="w-4 h-4" />
                          Verify &amp; Approve ({formatCurrency(req.price)})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDispatch({
                              type: 'DISMISS_PROPERTY_PURCHASE',
                              requestId: req.id,
                            });
                            onDispatch({
                              type: 'START_AUCTION',
                              propertyId: def.id,
                              startingBid: 10,
                            });
                          }}
                          className="px-3 py-2.5 rounded-xl bg-purple-500/25 border-2 border-purple-400/60 text-purple-100 font-extrabold text-xs sm:text-sm hover:bg-purple-500/35"
                        >
                          🔨 Auction Instead
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onDispatch({
                              type: 'DISMISS_PROPERTY_PURCHASE',
                              requestId: req.id,
                            })
                          }
                          className="px-3 py-2.5 rounded-xl bg-rose-500/20 border-2 border-rose-400/60 text-rose-200 font-extrabold text-sm hover:bg-rose-500/35"
                        >
                          Deny
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* 2. Pass GO & Bank Card Payout Requests */}
                {pendingPayouts.map((req) => {
                  const p = gameState.players.find((x) => x.id === req.playerId);
                  const tok = PLAYER_TOKENS.find((t) => t.id === p?.token);
                  if (!p) return null;
                  return (
                    <div
                      key={req.id}
                      className="rounded-2xl bg-[#0B1712] border-2 border-[#FFD15C]/65 p-4 flex items-center justify-between flex-wrap gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{tok?.emoji}</span>
                        <div>
                          <div className="text-base font-extrabold text-white">
                            {p.name} requests{' '}
                            <span className="font-currency text-[#4ADE80]">
                              +{formatCurrency(req.amount)}
                            </span>{' '}
                            from Bank
                          </div>
                          <div className="text-xs sm:text-sm text-[#FFE08A] font-semibold">
                            Reason: {req.reason}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() =>
                            onDispatch({ type: 'APPROVE_BANK_PAYOUT', requestId: req.id })
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-400 text-[#0B1712] font-extrabold text-sm hover:bg-emerald-300 shadow"
                        >
                          <Check className="w-4 h-4" />
                          Approve +{formatCurrency(req.amount)}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onDispatch({ type: 'DISMISS_BANK_PAYOUT', requestId: req.id })
                          }
                          className="px-3.5 py-2.5 rounded-xl bg-rose-500/20 border-2 border-rose-400/60 text-rose-200 font-extrabold text-sm hover:bg-rose-500/35"
                        >
                          Deny
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* 3. Free Parking Claim Requests */}
                {pendingFp.map((req) => {
                  const p = gameState.players.find((x) => x.id === req.playerId);
                  const tok = PLAYER_TOKENS.find((t) => t.id === p?.token);
                  if (!p) return null;
                  return (
                    <div
                      key={req.id}
                      className="rounded-2xl bg-[#0B1712] border-2 border-amber-400/75 p-4 flex items-center justify-between flex-wrap gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{tok?.emoji}</span>
                        <div>
                          <div className="text-base font-extrabold text-white">
                            {p.name} landed on Free Parking!
                          </div>
                          <div className="text-xs sm:text-sm text-amber-300 font-bold">
                            Requests Free Parking Vault:{' '}
                            <span className="font-currency">
                              {formatCurrency(gameState.freeParkingPot)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() =>
                            onDispatch({
                              type: 'CLAIM_FREE_PARKING',
                              playerId: p.id,
                              approvedByBanker: true,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 text-[#0B1712] font-extrabold text-sm hover:bg-amber-300 shadow"
                        >
                          <Check className="w-4 h-4" />
                          Award {formatCurrency(gameState.freeParkingPot)}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onDispatch({
                              type: 'DISMISS_FREE_PARKING_REQUEST',
                              requestId: req.id,
                            })
                          }
                          className="px-3.5 py-2.5 rounded-xl bg-rose-500/20 border-2 border-rose-400/60 text-rose-200 font-extrabold text-sm hover:bg-rose-500/35"
                        >
                          Deny
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Winner Banner */}
          {winner && (
            <div className="rounded-3xl bg-gradient-to-r from-amber-500/30 via-[#FFD15C]/30 to-emerald-500/30 border-2 border-[#FFD15C] p-6 flex items-center justify-between flex-wrap gap-4 shadow-2xl">
              <div className="flex items-center gap-4">
                <Crown className="w-11 h-11 text-[#FFD15C]" />
                <div>
                  <div className="text-xs sm:text-sm uppercase tracking-widest text-[#FFE08A] font-extrabold">
                    Monopoly Champion
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                    {winner.name} Wins the Game! (Net Worth:{' '}
                    {formatCurrency(calculatePlayerNetWorth(gameState, winner.id))})
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDispatch({ type: 'UNDO_LAST' })}
                className="px-4 py-2.5 rounded-xl bg-[#0B1712] border-2 border-[#FFD15C] text-sm font-extrabold text-[#FFE08A]"
              >
                Undo Final Elimination
              </button>
            </div>
          )}

          {/* Executive Status Strip: Room Sync, Free Parking Vault, Building Inventory */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Card 1: Room & Sync Telemetry */}
            <div className="vault-card-gold rounded-3xl p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs uppercase tracking-widest font-extrabold text-[#D7EBE2] block">
                    Authoritative Bank Room
                  </span>
                  <span className="font-currency text-3xl sm:text-4xl font-extrabold tracking-[0.2em] text-[#FFD15C] drop-shadow">
                    {gameState.roomCode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQrTargetPlayerId(null);
                    setShowQrModal(true);
                  }}
                  className="p-3 rounded-2xl bg-[#FFD15C] text-[#0B1712] hover:bg-[#FFE08A] shadow-lg transition"
                  title="Open Join QR Code"
                >
                  <QrCode className="w-7 h-7" />
                </button>
              </div>

              <div className="text-sm space-y-1.5 text-[#E2F2EB] font-medium">
                <div className="flex items-center gap-2">
                  <Wifi
                    className={`w-4 h-4 shrink-0 ${
                      transportStatus.peerConnected || transportStatus.wssConnected
                        ? 'text-emerald-400'
                        : 'text-amber-300'
                    }`}
                  />
                  <span>
                    P2P: <strong>{transportStatus.peerConnected ? 'Online' : 'Standby'}</strong> (
                    {transportStatus.peerCount}) • Relay:{' '}
                    <strong>{transportStatus.wssBrokerName}</strong>
                  </span>
                </div>
                <div>
                  Pass GO:{' '}
                  <strong className="font-currency text-[#4ADE80]">
                    {formatCurrency(gameState.rules.passGoAmount)}
                  </strong>{' '}
                  • Even Build:{' '}
                  <strong className="text-white">
                    {gameState.rules.evenBuilding ? 'ON' : 'OFF'}
                  </strong>
                </div>
              </div>
            </div>

            {/* Card 2: Free Parking Vault (Warm Amber Highlight) */}
            <div className="rounded-3xl bg-gradient-to-b from-amber-500/25 to-[#152921] border-2 border-amber-400/80 p-5 flex flex-col justify-between space-y-4 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-xs sm:text-sm uppercase tracking-wider text-amber-200 font-extrabold">
                    <CarFront className="w-4 h-4 text-amber-300" />
                    <span>
                      Free Parking Vault (
                      {gameState.rules.freeParkingMode === 'jackpot' ? 'Jackpot ON' : 'Classic $0'})
                    </span>
                  </div>
                  <div className="font-currency text-3xl sm:text-4xl font-extrabold text-amber-300 mt-1 drop-shadow">
                    {formatCurrency(gameState.freeParkingPot)}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onDispatch({ type: 'BANK_SEED_FREE_PARKING', amount: 100, mode: 'add' })
                    }
                    className="px-3 py-1.5 rounded-xl bg-amber-400/25 border-2 border-amber-300/60 text-amber-100 font-currency text-xs sm:text-sm font-extrabold hover:bg-amber-400/35"
                  >
                    +Seed $100
                  </button>
                  {gameState.freeParkingPot > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onDispatch({ type: 'BANK_SEED_FREE_PARKING', amount: 0, mode: 'set' })
                      }
                      className="px-3 py-1 rounded-xl bg-black/30 text-[#D7EBE2] text-xs font-bold hover:text-white"
                    >
                      Reset $0
                    </button>
                  )}
                </div>
              </div>

              {gameState.freeParkingRequests.length > 0 && (
                <div className="rounded-2xl bg-amber-400/20 border-2 border-amber-300 px-3.5 py-2.5 flex items-center justify-between text-sm">
                  <span className="text-white font-extrabold">
                    {
                      gameState.players.find(
                        (p) => p.id === gameState.freeParkingRequests[0].playerId,
                      )?.name
                    }{' '}
                    claimed pot!
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onDispatch({
                          type: 'CLAIM_FREE_PARKING',
                          playerId: gameState.freeParkingRequests[0].playerId,
                          approvedByBanker: true,
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-amber-400 text-[#0B1712] font-extrabold"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onDispatch({
                          type: 'DISMISS_FREE_PARKING_REQUEST',
                          requestId: gameState.freeParkingRequests[0].id,
                        })
                      }
                      className="px-2.5 py-1.5 rounded-xl bg-black/50 text-white font-bold"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              )}

              {activePlayers.length > 0 && (
                <div className="flex gap-2">
                  <select
                    value={effectiveFpWinnerId}
                    onChange={(e) => setFpWinnerId(e.target.value)}
                    aria-label="Free Parking recipient"
                    className="flex-1 rounded-xl bg-[#0B1712] border-2 border-amber-400/50 px-3 py-2 text-sm font-bold text-white"
                  >
                    {activePlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={gameState.freeParkingPot <= 0}
                    onClick={() =>
                      onDispatch({
                        type: 'CLAIM_FREE_PARKING',
                        playerId: effectiveFpWinnerId,
                        approvedByBanker: true,
                      })
                    }
                    className="px-4 py-2 rounded-xl bg-amber-400 text-[#0B1712] font-extrabold text-sm hover:bg-amber-300 disabled:opacity-35 shadow"
                  >
                    Award Pot
                  </button>
                </div>
              )}
            </div>

            {/* Card 3: Bank House & Hotel Reserve (32 Houses / 12 Hotels) */}
            <div className="vault-card rounded-3xl p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm uppercase tracking-wider text-[#D7EBE2] font-extrabold">
                  Bank Building Reserve
                </span>
                <button
                  type="button"
                  disabled={activePlayers.length < 2}
                  onClick={() => setShowTradeModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-500/25 border-2 border-indigo-400/70 text-indigo-100 text-xs sm:text-sm font-extrabold hover:bg-indigo-500/35 disabled:opacity-35"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  Execute Trade
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[#0B1712] border-2 border-emerald-400/40 p-3.5">
                  <div className="flex items-center justify-between text-sm text-emerald-300 font-extrabold">
                    <span className="flex items-center gap-1.5">
                      <Home className="w-4 h-4" /> Houses
                    </span>
                    <span className="font-currency text-base">
                      {gameState.bankHouses}/{MAX_BANK_HOUSES}
                    </span>
                  </div>
                  <div className="mt-2.5 h-2.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${(gameState.bankHouses / MAX_BANK_HOUSES) * 100}%` }}
                    />
                  </div>
                </div>

                <div className="rounded-2xl bg-[#0B1712] border-2 border-[#FFD15C]/45 p-3.5">
                  <div className="flex items-center justify-between text-sm text-[#FFD15C] font-extrabold">
                    <span className="flex items-center gap-1.5">
                      <Building2 className="w-4 h-4" /> Hotels
                    </span>
                    <span className="font-currency text-base">
                      {gameState.bankHotels}/{MAX_BANK_HOTELS}
                    </span>
                  </div>
                  <div className="mt-2.5 h-2.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#FFD15C]"
                      style={{ width: `${(gameState.bankHotels / MAX_BANK_HOTELS) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Active Live Phone Auction Control Banner */}
          {gameState.activeAuction && (
            <div className="rounded-3xl bg-purple-950/85 border-2 border-purple-400 p-5 flex items-center justify-between flex-wrap gap-4 shadow-2xl">
              <div className="space-y-1">
                <div className="text-sm font-extrabold uppercase tracking-wider text-purple-200 flex items-center gap-2">
                  <Gavel className="w-5 h-5 text-[#FFD15C]" />
                  <span>
                    Live Phone Auction Open:{' '}
                    {PROPERTY_BY_ID[gameState.activeAuction.propertyId]?.name}
                  </span>
                </div>
                <div className="text-base font-currency">
                  Current High Bid:{' '}
                  <strong className="text-[#FFD15C] text-2xl font-extrabold">
                    {formatCurrency(gameState.activeAuction.highBid)}
                  </strong>{' '}
                  {gameState.activeAuction.highBidderId
                    ? `by ${gameState.players.find((p) => p.id === gameState.activeAuction?.highBidderId)?.name}`
                    : '(Waiting for bids on phones…)'}
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={!gameState.activeAuction.highBidderId}
                  onClick={() => onDispatch({ type: 'COMPLETE_AUCTION' })}
                  className="px-5 py-3 rounded-2xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-sm hover:bg-[#FFE08A] disabled:opacity-40"
                >
                  🔨 Sold! Award Deed
                </button>
                <button
                  type="button"
                  onClick={() => onDispatch({ type: 'CANCEL_AUCTION' })}
                  className="px-4 py-3 rounded-2xl bg-white/15 text-sm font-extrabold"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Main 12-Column Banker Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT 8 COLS: Players Roster + Property Issuance & All 28 Deeds */}
            <div className="lg:col-span-8 space-y-6">
              {/* SECTION 1: PLAYERS ROSTER & ADD PLAYER / PROXY */}
              <section className="vault-card rounded-3xl p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                      Players &amp; Quick Bank Desk ({gameState.players.length}/8)
                    </h2>
                    <p className="text-sm text-[#D7EBE2] mt-0.5">
                      Players can scan the QR code on their phones, or add Proxy seats here for kids
                      without phones.
                    </p>
                  </div>

                  {gameState.status === 'lobby' && gameState.players.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => onDispatch({ type: 'START_GAME' })}
                      className="px-5 py-2.5 rounded-2xl bg-emerald-400 text-[#0B1712] font-extrabold text-sm hover:bg-emerald-300 shadow-lg"
                    >
                      Start Official Game
                    </button>
                  )}
                </div>

                {/* Add Player Inline Bar */}
                {gameState.players.length < 8 && (
                  <form
                    onSubmit={handleAddPlayer}
                    className="rounded-2xl bg-[#0B1712] border-2 border-white/15 p-3.5 flex flex-wrap items-center gap-3"
                  >
                    <UserPlus className="w-5 h-5 text-[#FFD15C] shrink-0 hidden sm:block" />
                    <input
                      type="text"
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      placeholder="Add player name…"
                      className="flex-1 min-w-[150px] rounded-xl bg-[#172E25] border-2 border-white/20 px-3.5 py-2.5 text-sm font-semibold text-white placeholder-[#B8D4C8]"
                    />
                    <select
                      value={playerToken}
                      onChange={(e) => setPlayerToken(e.target.value as PlayerTokenId)}
                      aria-label="Player Token"
                      className="rounded-xl bg-[#172E25] border-2 border-white/20 px-3 py-2.5 text-sm font-bold text-white"
                    >
                      {PLAYER_TOKENS.map((t) => (
                        <option
                          key={t.id}
                          value={t.id}
                          disabled={gameState.players.some((p) => p.token === t.id)}
                        >
                          {t.emoji} {t.label}
                        </option>
                      ))}
                    </select>
                    <label className="flex items-center gap-2 text-sm font-semibold text-[#E2F2EB] cursor-pointer px-1">
                      <input
                        type="checkbox"
                        checked={isProxyPlayer}
                        onChange={(e) => setIsProxyPlayer(e.target.checked)}
                        className="w-4 h-4 accent-[#FFD15C]"
                      />
                      <span>Proxy (No Phone)</span>
                    </label>
                    <button
                      type="submit"
                      disabled={!playerName.trim()}
                      className="px-4 py-2.5 rounded-xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-sm hover:bg-[#FFE08A] disabled:opacity-40 flex items-center gap-1.5 shadow"
                    >
                      <Plus className="w-4 h-4" /> Add Player
                    </button>
                  </form>
                )}

                {/* Player Cards Grid */}
                {gameState.players.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-white/25 p-8 text-center text-base text-[#D7EBE2] font-medium">
                    Add players above or click <strong>QR &amp; Join Link</strong> so everyone can
                    scan in from their phone!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {gameState.players.map((p) => {
                      const tok = PLAYER_TOKENS.find((t) => t.id === p.token);
                      const deeds = getPlayerProperties(gameState, p.id);
                      const { houses, hotels } = getPlayerBuildingCounts(gameState, p.id);
                      const worth = calculatePlayerNetWorth(gameState, p.id);
                      return (
                        <div
                          key={p.id}
                          style={{ borderLeftColor: p.accentColor, borderLeftWidth: '6px' }}
                          className={`rounded-2xl border-2 p-4 sm:p-5 space-y-3.5 transition shadow-lg ${
                            p.isBankrupt
                              ? 'bg-[#0B1712]/60 border-rose-500/40 opacity-65'
                              : 'bg-[#0E1E18] border-white/20 hover:border-[#FFD15C]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="text-3xl">{tok?.emoji}</span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-extrabold text-lg text-white truncate">
                                    {p.name}
                                  </span>
                                  {p.isProxy ? (
                                    <span className="px-2 py-0.5 rounded-md bg-sky-400/25 border border-sky-400/50 text-sky-200 text-xs font-extrabold">
                                      PROXY
                                    </span>
                                  ) : (
                                    <span
                                      className={`w-2.5 h-2.5 rounded-full ${
                                        p.connected ? 'bg-emerald-400' : 'bg-slate-400'
                                      }`}
                                      title={p.connected ? 'Phone connected' : 'Awaiting phone'}
                                    />
                                  )}
                                </div>
                                <div className="text-xs sm:text-sm text-[#D7EBE2] font-currency font-semibold mt-0.5">
                                  Worth {formatCurrency(worth)} • {deeds.length} deeds
                                  {houses + hotels > 0 ? ` • ${houses}H/${hotels}Htl` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="font-currency text-2xl sm:text-3xl font-extrabold text-[#4ADE80] drop-shadow-xs">
                                {formatCurrency(p.cash)}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setQrTargetPlayerId(p.id);
                                  setShowQrModal(true);
                                }}
                                className="text-xs font-bold text-[#FFD15C] hover:underline inline-flex items-center gap-1 mt-0.5"
                              >
                                <QrCode className="w-3.5 h-3.5" /> Seat QR
                              </button>
                            </div>
                          </div>

                          {/* Vivid Color Badges of Owned Properties */}
                          {deeds.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {deeds.map((ps) => {
                                const d = PROPERTY_BY_ID[ps.propertyId];
                                const bTag =
                                  ps.buildings === 5
                                    ? ' 🏨'
                                    : ps.buildings >= 1
                                      ? ` 🏠×${ps.buildings}`
                                      : '';
                                return (
                                  <span
                                    key={ps.propertyId}
                                    title={`${d?.name}${bTag}${ps.mortgaged ? ' (Mortgaged)' : ''}`}
                                    style={{ backgroundColor: d?.colorHex }}
                                    className={`px-2 py-0.5 rounded-md text-xs font-extrabold border border-black/30 shadow-xs ${
                                      d?.textOnColor === '#0D1311' ? 'text-[#0B1712]' : 'text-white'
                                    } ${ps.mortgaged ? 'opacity-45 line-through' : ''}`}
                                  >
                                    {d?.shortName}
                                    {bTag}
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          {/* Quick 1-Tap Banker Actions */}
                          {!p.isBankrupt && (
                            <div className="grid grid-cols-3 gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => onDispatch({ type: 'PASS_GO', playerId: p.id })}
                                className="py-2.5 px-2 rounded-xl bg-emerald-500/20 border-2 border-emerald-400/60 text-emerald-200 font-extrabold text-xs sm:text-sm hover:bg-emerald-500/35 transition"
                              >
                                +{formatCurrency(gameState.rules.passGoAmount)} GO
                              </button>
                              <button
                                type="button"
                                onClick={() => setCashModalPlayerId(p.id)}
                                className="py-2.5 px-2 rounded-xl bg-[#FFD15C]/20 border-2 border-[#FFD15C]/65 text-[#FFE08A] font-extrabold text-xs sm:text-sm hover:bg-[#FFD15C]/35 transition"
                              >
                                Chest / +/-$
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectViewSeat(p.id)}
                                className="py-2.5 px-2 rounded-xl bg-[#1B352B] border-2 border-white/25 text-white font-extrabold text-xs sm:text-sm hover:border-[#FFD15C] transition"
                              >
                                Open Wallet
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* SECTION 2: PROPERTY ISSUANCE, AUCTIONS & 28-DEED REGISTRY */}
              <section className="vault-card rounded-3xl p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                      Title Deed Issuance &amp; Auctions ({unownedDeeds.length} in Bank)
                    </h2>
                    <p className="text-sm text-[#D7EBE2] mt-0.5">
                      Sell deeds at official list price, award verbal auctions at custom bid prices,
                      or launch live phone bidding.
                    </p>
                  </div>
                </div>

                {/* Fast Issuance & Auction Bar */}
                {unownedDeeds.length > 0 && activePlayers.length > 0 && (
                  <div className="rounded-2xl bg-[#0B1712] border-2 border-[#FFD15C]/65 p-4 space-y-4 shadow-lg">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-extrabold uppercase tracking-wider text-[#FFD15C] mb-1.5">
                          Unowned Property
                        </label>
                        <select
                          value={effectiveIssuePropId}
                          onChange={(e) => setSelectedIssuePropId(e.target.value)}
                          aria-label="Select unowned property"
                          className="w-full rounded-xl bg-[#172E25] border-2 border-white/25 px-3 py-2.5 text-sm font-bold text-white"
                        >
                          {unownedDeeds.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name} ({d.groupLabel}) — {formatCurrency(d.price)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-extrabold uppercase tracking-wider text-emerald-300 mb-1.5">
                          Assign to Player
                        </label>
                        <select
                          value={effectiveIssuePlayerId}
                          onChange={(e) => setSelectedIssuePlayerId(e.target.value)}
                          aria-label="Select buyer player"
                          className="w-full rounded-xl bg-[#172E25] border-2 border-white/25 px-3 py-2.5 text-sm font-bold text-white"
                        >
                          {activePlayers.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({formatCurrency(p.cash)})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-extrabold uppercase tracking-wider text-purple-300 mb-1.5">
                          Auction / Custom Bid ($)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={auctionBidPrice}
                          onChange={(e) => setAuctionBidPrice(e.target.value)}
                          placeholder={`List: ${PROPERTY_BY_ID[effectiveIssuePropId]?.price ?? 0}`}
                          className="w-full rounded-xl bg-[#172E25] border-2 border-white/25 px-3 py-2.5 font-currency font-bold text-sm text-white placeholder-[#B8D4C8]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          onDispatch({
                            type: 'ISSUE_OR_BUY_PROPERTY',
                            playerId: effectiveIssuePlayerId,
                            propertyId: effectiveIssuePropId,
                          })
                        }
                        className="px-4 py-2.5 rounded-xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-sm hover:bg-[#FFE08A] shadow"
                      >
                        Issue at List (
                        {formatCurrency(PROPERTY_BY_ID[effectiveIssuePropId]?.price ?? 0)})
                      </button>

                      <button
                        type="button"
                        disabled={auctionBidPrice.trim() === ''}
                        onClick={() => {
                          const res = onDispatch({
                            type: 'ISSUE_OR_BUY_PROPERTY',
                            playerId: effectiveIssuePlayerId,
                            propertyId: effectiveIssuePropId,
                            priceOverride: Number(auctionBidPrice),
                            isAuction: true,
                          });
                          if (res.ok) setAuctionBidPrice('');
                        }}
                        className="px-4 py-2.5 rounded-xl bg-purple-400 text-[#0B1712] font-extrabold text-sm hover:bg-purple-300 disabled:opacity-35 shadow"
                      >
                        🔨 Award Auction Bid (
                        {auctionBidPrice ? formatCurrency(Number(auctionBidPrice)) : '$…'})
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onDispatch({
                            type: 'START_AUCTION',
                            propertyId: effectiveIssuePropId,
                            startingBid: 10,
                          })
                        }
                        className="px-4 py-2.5 rounded-xl bg-purple-500/25 border-2 border-purple-400/70 text-purple-100 font-extrabold text-sm hover:bg-purple-500/35"
                      >
                        Start Live Phone Auction
                      </button>
                    </div>
                  </div>
                )}

                {/* Get Out of Jail Free Cards Assignment */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(['chance_goojf', 'chest_goojf'] as const).map((cid) => {
                    const card = gameState.jailCards[cid];
                    return (
                      <div
                        key={cid}
                        className="rounded-2xl bg-[#0B1712] border-2 border-white/15 px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm"
                      >
                        <span className="truncate font-bold text-white">🎟️ {card.label}</span>
                        <select
                          value={card.ownerId ?? ''}
                          onChange={(e) =>
                            onDispatch({
                              type: 'ASSIGN_JAIL_CARD',
                              cardId: cid,
                              playerId: e.target.value || null,
                            })
                          }
                          className="rounded-xl bg-[#172E25] border-2 border-[#FFD15C]/50 px-2.5 py-1.5 text-xs sm:text-sm font-extrabold text-[#FFD15C]"
                        >
                          <option value="">In Deck</option>
                          {activePlayers.map((p) => (
                            <option key={p.id} value={p.id}>
                              Held by {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>

                {/* Filter Tabs for All 28 Deeds */}
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {[
                    { id: 'unowned', label: `Unowned (${unownedDeeds.length})` },
                    { id: 'owned', label: `Owned (${28 - unownedDeeds.length})` },
                    { id: 'mortgaged', label: 'Mortgaged' },
                    { id: 'all', label: 'All 28 Deeds' },
                    ...GROUP_ORDER.map((g) => ({ id: g, label: GROUP_META[g].label })),
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setDeedFilter(
                          tab.id as 'unowned' | 'all' | 'owned' | 'mortgaged' | PropertyGroup,
                        )
                      }
                      className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold border-2 transition ${
                        deedFilter === tab.id
                          ? 'bg-[#FFD15C] text-[#0B1712] border-[#FFD15C] shadow'
                          : 'bg-[#0B1712] text-[#D7EBE2] border-white/15 hover:border-[#FFD15C]/50 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[600px] overflow-y-auto pr-1">
                  {filteredDeeds.map((d) => {
                    const ps = gameState.properties[d.id];
                    return (
                      <DeedCard
                        key={d.id}
                        propertyId={d.id}
                        gameState={gameState}
                        viewerPlayerId={ps?.ownerId}
                        allowManage={Boolean(ps?.ownerId)}
                        compact
                        onDispatch={(act) => void onDispatch(act)}
                      />
                    );
                  })}
                </div>
              </section>
            </div>

            {/* RIGHT 4 COLS: LIVE FILTERABLE TRANSACTION LEDGER */}
            <div className="lg:col-span-4">
              <LedgerFeed entries={gameState.ledger} maxHeightClass="max-h-[860px]" />
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: BANKER PAYOUT / CHEST / CHANCE / CUSTOM ADJUSTMENT             */}
      {/* ===================================================================== */}
      {cashModalPlayer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg vault-card-gold rounded-3xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0F2019] border-b border-white/15">
              <h3 className="font-display text-base sm:text-lg font-extrabold text-white">
                Bank Operations: {cashModalPlayer.name} ({formatCurrency(cashModalPlayer.cash)})
              </h3>
              <button
                type="button"
                onClick={() => setCashModalPlayerId(null)}
                className="text-[#D7EBE2] hover:text-white"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              <div>
                <div className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#FFD15C] mb-2.5">
                  1-Tap Chance &amp; Community Chest Payouts
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {BANK_PAYOUT_PRESETS.slice(0, 6).map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        onDispatch({
                          type: 'BANK_PAY_PLAYER',
                          playerId: cashModalPlayer.id,
                          amount: preset.amount,
                          reason: preset.reason,
                        });
                        setCashModalPlayerId(null);
                      }}
                      className="p-3 rounded-xl bg-[#0B1712] border-2 border-white/15 hover:border-emerald-400 text-left text-sm transition"
                    >
                      <div className="font-bold text-white truncate">{preset.label}</div>
                      <div className="font-currency font-extrabold text-emerald-400 mt-0.5">
                        +{formatCurrency(preset.amount)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-white/15 space-y-3">
                <div className="text-sm font-extrabold text-white">
                  Custom Bank Credit or Debit Adjustment
                </div>
                <input
                  type="number"
                  min={1}
                  value={customAdjustAmt}
                  onChange={(e) => setCustomAdjustAmt(e.target.value)}
                  placeholder="Dollar amount ($)"
                  className="w-full rounded-xl bg-[#0B1712] border-2 border-white/20 px-3.5 py-2.5 font-currency font-bold text-base text-white"
                />
                <input
                  type="text"
                  value={customAdjustReason}
                  onChange={(e) => setCustomAdjustReason(e.target.value)}
                  placeholder="Reason / Audit memo"
                  className="w-full rounded-xl bg-[#0B1712] border-2 border-white/20 px-3.5 py-2.5 text-sm text-white"
                />
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={!Number(customAdjustAmt)}
                    onClick={() => {
                      const res = onDispatch({
                        type: 'BANK_ADJUST_CASH',
                        playerId: cashModalPlayer.id,
                        delta: Math.abs(Number(customAdjustAmt)),
                        reason: customAdjustReason || 'Banker credit',
                      });
                      if (res.ok) {
                        setCustomAdjustAmt('');
                        setCustomAdjustReason('');
                        setCashModalPlayerId(null);
                      }
                    }}
                    className="py-3 rounded-xl bg-emerald-400 text-[#0B1712] font-extrabold text-sm disabled:opacity-40"
                  >
                    + Credit Player
                  </button>
                  <button
                    type="button"
                    disabled={!Number(customAdjustAmt)}
                    onClick={() => {
                      const res = onDispatch({
                        type: 'BANK_ADJUST_CASH',
                        playerId: cashModalPlayer.id,
                        delta: -Math.abs(Number(customAdjustAmt)),
                        reason: customAdjustReason || 'Banker debit',
                      });
                      if (res.ok) {
                        setCustomAdjustAmt('');
                        setCustomAdjustReason('');
                        setCashModalPlayerId(null);
                      }
                    }}
                    className="py-3 rounded-xl bg-rose-500 text-white font-extrabold text-sm disabled:opacity-40"
                  >
                    - Charge to Bank
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: HOUSE RULES & GAME SETTINGS                                    */}
      {/* ===================================================================== */}
      {showRulesModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg vault-card-gold rounded-3xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0F2019] border-b border-white/15">
              <div className="flex items-center gap-2.5">
                <Sliders className="w-5 h-5 text-[#FFD15C]" />
                <h3 className="font-display text-lg font-extrabold">
                  Game Setup &amp; House Rules
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="text-[#D7EBE2] hover:text-white"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-[#D7EBE2] mb-1">Starting Cash ($)</label>
                  <input
                    type="number"
                    step={100}
                    min={100}
                    value={gameState.rules.startingCash}
                    onChange={(e) =>
                      onDispatch({
                        type: 'UPDATE_RULES',
                        rules: { startingCash: Number(e.target.value) || 1500 },
                      })
                    }
                    className="w-full rounded-xl bg-[#0B1712] border-2 border-white/20 px-3 py-2.5 font-currency font-bold text-base text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#D7EBE2] mb-1">Pass GO Salary ($)</label>
                  <input
                    type="number"
                    step={50}
                    min={0}
                    value={gameState.rules.passGoAmount}
                    onChange={(e) =>
                      onDispatch({
                        type: 'UPDATE_RULES',
                        rules: { passGoAmount: Number(e.target.value) || 200 },
                      })
                    }
                    className="w-full rounded-xl bg-[#0B1712] border-2 border-white/20 px-3 py-2.5 font-currency font-bold text-base text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#D7EBE2] mb-1">
                  Pass GO &amp; Bank Payouts on Player Phones
                </label>
                <select
                  value={gameState.rules.passGoPlayerMode}
                  onChange={(e) =>
                    onDispatch({
                      type: 'UPDATE_RULES',
                      rules: {
                        passGoPlayerMode: e.target.value as 'request_approval' | 'banker_only',
                      },
                    })
                  }
                  className="w-full rounded-xl bg-[#0B1712] border-2 border-[#FFD15C]/50 px-3 py-2.5 text-sm font-bold text-white"
                >
                  <option value="request_approval">
                    Players Can Request $200 → Banker Must Approve (Default)
                  </option>
                  <option value="banker_only">
                    Banker-Only: Only Banker Can Send Pass GO ($200)
                  </option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-[#D7EBE2] mb-1">Free Parking Rule</label>
                <select
                  value={gameState.rules.freeParkingMode}
                  onChange={(e) =>
                    onDispatch({
                      type: 'UPDATE_RULES',
                      rules: { freeParkingMode: e.target.value as 'classic' | 'jackpot' },
                    })
                  }
                  className="w-full rounded-xl bg-[#0B1712] border-2 border-white/20 px-3 py-2.5 text-sm font-bold text-white"
                >
                  <option value="jackpot">
                    House Rule: Taxes, Bail &amp; Fines accumulate in Free Parking Pot
                  </option>
                  <option value="classic">
                    Official Classic Rule: Free Parking is $0 (Taxes go to Bank)
                  </option>
                </select>
              </div>

              <label className="flex items-center justify-between py-1.5 cursor-pointer font-medium">
                <span>Double Salary ($400) for Exact Landing on GO</span>
                <input
                  type="checkbox"
                  checked={gameState.rules.landOnGoDouble}
                  onChange={(e) =>
                    onDispatch({
                      type: 'UPDATE_RULES',
                      rules: { landOnGoDouble: e.target.checked },
                    })
                  }
                  className="w-5 h-5 accent-[#FFD15C]"
                />
              </label>

              <label className="flex items-center justify-between py-1.5 cursor-pointer font-medium">
                <span>Enforce Official Even-Building Rule</span>
                <input
                  type="checkbox"
                  checked={gameState.rules.evenBuilding}
                  onChange={(e) =>
                    onDispatch({
                      type: 'UPDATE_RULES',
                      rules: { evenBuilding: e.target.checked },
                    })
                  }
                  className="w-5 h-5 accent-[#FFD15C]"
                />
              </label>

              <label className="flex items-center justify-between py-1.5 cursor-pointer font-medium">
                <span>Enforce 32 Houses / 12 Hotels Supply Cap</span>
                <input
                  type="checkbox"
                  checked={gameState.rules.enforceBuildingSupply}
                  onChange={(e) =>
                    onDispatch({
                      type: 'UPDATE_RULES',
                      rules: { enforceBuildingSupply: e.target.checked },
                    })
                  }
                  className="w-5 h-5 accent-[#FFD15C]"
                />
              </label>

              <label className="flex items-center justify-between py-1.5 cursor-pointer font-medium">
                <span>Require Banker Approval on Player Free Parking Claims</span>
                <input
                  type="checkbox"
                  checked={gameState.rules.requireBankerApprovalForFreeParking}
                  onChange={(e) =>
                    onDispatch({
                      type: 'UPDATE_RULES',
                      rules: { requireBankerApprovalForFreeParking: e.target.checked },
                    })
                  }
                  className="w-5 h-5 accent-[#FFD15C]"
                />
              </label>

              <div className="pt-4 border-t border-white/15 flex justify-between items-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowRulesModal(false);
                    onStartFreshGame();
                  }}
                  className="px-4 py-2.5 rounded-xl bg-rose-500/20 border-2 border-rose-400/60 text-rose-200 font-extrabold"
                >
                  Open New Room / Reset
                </button>
                <button
                  type="button"
                  onClick={() => setShowRulesModal(false)}
                  className="px-6 py-2.5 rounded-xl bg-[#FFD15C] text-[#0B1712] font-extrabold"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showQrModal && (
        <QrShareModal
          roomCode={gameState.roomCode}
          players={gameState.players}
          initialSelectedPlayerId={qrTargetPlayerId}
          onClose={() => setShowQrModal(false)}
        />
      )}

      {showTradeModal && activePlayers.length >= 2 && (
        <TradeBuilderModal
          gameState={gameState}
          defaultFromPlayerId={activePlayers[0].id}
          allowSwitchFromPlayer
          allowInstantExecute
          onDispatch={onDispatch}
          onClose={() => setShowTradeModal(false)}
        />
      )}
    </div>
  );
};
