import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  CarFront,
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
  const [deedFilter, setDeedFilter] = useState<'unowned' | 'all' | 'owned' | 'mortgaged' | PropertyGroup>('unowned');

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

  return (
    <div className="min-h-screen bg-[#0D1311] text-[#F5F7F6] pb-12">
      {/* Top Device / Proxy / Demo Switcher Bar */}
      <div className="sticky top-0 z-30 bg-[#0D1311]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 max-w-full">
            <button
              type="button"
              onClick={() => onSelectViewSeat(null)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                bankerViewSeatId === null
                  ? 'bg-[#D4AF37] text-[#0D1311] border-[#D4AF37]'
                  : 'bg-[#141D1A] text-[#C9D6D1] border-white/10 hover:border-[#D4AF37]/50'
              }`}
            >
              <Landmark className="w-3.5 h-3.5" />
              Banker Portal
            </button>

            {gameState.players.map((p) => {
              const tok = PLAYER_TOKENS.find((t) => t.id === p.token);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectViewSeat(p.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                    bankerViewSeatId === p.id
                      ? 'bg-emerald-400 text-[#0D1311] border-emerald-400 font-bold'
                      : 'bg-[#141D1A] text-[#C9D6D1] border-white/10 hover:border-emerald-400/50'
                  }`}
                >
                  <span>{tok?.emoji}</span>
                  <span>{p.name}</span>
                  <span className="font-currency opacity-80">{formatCurrency(p.cash)}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {isDemoMode && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/40 text-sky-300 text-[11px] font-bold">
                <Sparkles className="w-3 h-3" /> Demo Switcher Active
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setQrTargetPlayerId(null);
                setShowQrModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#D4AF37] text-[#0D1311] font-bold text-xs hover:bg-[#F3D678] transition"
            >
              <QrCode className="w-3.5 h-3.5" />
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#141D1A] border border-white/15 text-xs font-semibold text-[#F3D678] hover:border-[#D4AF37] disabled:opacity-35 transition"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              onClick={() => setShowRulesModal(true)}
              className="p-2 rounded-xl bg-[#141D1A] border border-white/15 text-[#C9D6D1] hover:text-white"
              title="House Rules & Settings"
              aria-label="House Rules and Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onExit}
              className="p-2 rounded-xl bg-[#141D1A] border border-white/15 text-[#98ABA4] hover:text-rose-300"
              title="Exit to Home"
              aria-label="Exit to Home"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* If Banker switched to a Simulated / Proxy Player Seat View, render their Mobile Wallet */}
      {bankerViewSeatId !== null ? (
        <div className="pt-2">
          <div className="max-w-lg mx-auto px-3.5 mb-1">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 flex items-center justify-between text-xs text-emerald-300">
              <span>
                Viewing Player Wallet on Banker Device — tap <strong>Banker Portal</strong> above to
                return
              </span>
              <button
                type="button"
                onClick={() => onSelectViewSeat(null)}
                className="font-bold underline"
              >
                Back to Bank
              </button>
            </div>
          </div>
          <PlayerPhoneView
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
        <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-5 space-y-6">
          {/* Winner Banner */}
          {winner && (
            <div className="rounded-2xl bg-gradient-to-r from-amber-500/20 via-[#D4AF37]/25 to-emerald-500/20 border-2 border-[#D4AF37] p-5 flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-3">
                <Crown className="w-9 h-9 text-[#D4AF37]" />
                <div>
                  <div className="text-xs uppercase tracking-widest text-[#F3D678] font-bold">
                    Monopoly Champion
                  </div>
                  <h2 className="font-display text-2xl font-bold text-[#F5F7F6]">
                    {winner.name} Wins the Game! (Net Worth:{' '}
                    {formatCurrency(calculatePlayerNetWorth(gameState, winner.id))})
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDispatch({ type: 'UNDO_LAST' })}
                className="px-4 py-2 rounded-xl bg-[#0D1311] border border-[#D4AF37]/50 text-xs font-semibold text-[#F3D678]"
              >
                Undo Final Elimination
              </button>
            </div>
          )}

          {/* Executive Status Strip: Room Sync, Free Parking Vault, Building Inventory */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Card 1: Room & Sync Telemetry */}
            <div className="rounded-2xl bg-[#141D1A] border border-white/10 p-4 flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] uppercase tracking-widest text-[#98ABA4] block">
                    Authoritative Bank Room
                  </span>
                  <span className="font-currency text-2xl font-extrabold tracking-[0.18em] text-[#D4AF37]">
                    {gameState.roomCode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQrTargetPlayerId(null);
                    setShowQrModal(true);
                  }}
                  className="p-2.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] hover:bg-[#D4AF37]/25 transition"
                  title="Open Join QR Code"
                >
                  <QrCode className="w-6 h-6" />
                </button>
              </div>

              <div className="text-xs space-y-1 text-[#98ABA4]">
                <div className="flex items-center gap-2">
                  <Wifi
                    className={`w-3.5 h-3.5 ${
                      transportStatus.peerConnected || transportStatus.wssConnected
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }`}
                  />
                  <span>
                    P2P WebRTC: {transportStatus.peerConnected ? 'Online' : 'Standby'} (
                    {transportStatus.peerCount} direct) • Relay: {transportStatus.wssBrokerName}
                  </span>
                </div>
                <div>
                  Rules: Pass GO{' '}
                  <strong className="font-currency text-[#F5F7F6]">
                    {formatCurrency(gameState.rules.passGoAmount)}
                  </strong>{' '}
                  • Even Build{' '}
                  <strong className="text-[#F5F7F6]">
                    {gameState.rules.evenBuilding ? 'ON' : 'OFF'}
                  </strong>
                </div>
              </div>
            </div>

            {/* Card 2: Free Parking Vault */}
            <div className="rounded-2xl bg-[#141D1A] border border-amber-500/35 p-4 flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-amber-300 font-bold">
                    <CarFront className="w-3.5 h-3.5" />
                    <span>
                      Free Parking Vault (
                      {gameState.rules.freeParkingMode === 'jackpot'
                        ? 'Collects Taxes/Fines'
                        : 'Classic $0'}
                      )
                    </span>
                  </div>
                  <div className="font-currency text-3xl font-extrabold text-amber-300 mt-0.5">
                    {formatCurrency(gameState.freeParkingPot)}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onDispatch({ type: 'BANK_SEED_FREE_PARKING', amount: 100, mode: 'add' })
                    }
                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-200 font-currency text-[11px] font-bold hover:bg-amber-500/25"
                  >
                    +Seed $100
                  </button>
                  {gameState.freeParkingPot > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onDispatch({ type: 'BANK_SEED_FREE_PARKING', amount: 0, mode: 'set' })
                      }
                      className="px-2.5 py-1 rounded-lg bg-white/5 text-[#98ABA4] text-[10px] hover:text-white"
                    >
                      Reset $0
                    </button>
                  )}
                </div>
              </div>

              {gameState.freeParkingRequests.length > 0 && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 px-3 py-2 flex items-center justify-between text-xs">
                  <span className="text-amber-200 font-semibold">
                    {
                      gameState.players.find(
                        (p) => p.id === gameState.freeParkingRequests[0].playerId,
                      )?.name
                    }{' '}
                    requested pot!
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onDispatch({
                          type: 'CLAIM_FREE_PARKING',
                          playerId: gameState.freeParkingRequests[0].playerId,
                          approvedByBanker: true,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-amber-400 text-[#0D1311] font-bold"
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
                      className="px-2 py-1 rounded-lg bg-black/40 text-white"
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
                    className="flex-1 rounded-xl bg-[#0D1311] border border-white/15 px-2.5 py-1.5 text-xs"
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
                    className="px-3 py-1.5 rounded-xl bg-amber-400 text-[#0D1311] font-bold text-xs hover:bg-amber-300 disabled:opacity-35"
                  >
                    Award Pot
                  </button>
                </div>
              )}
            </div>

            {/* Card 3: Bank House & Hotel Reserve (32 Houses / 12 Hotels) */}
            <div className="rounded-2xl bg-[#141D1A] border border-white/10 p-4 flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-[#98ABA4] font-bold">
                  Bank Building Inventory
                </span>
                <button
                  type="button"
                  disabled={activePlayers.length < 2}
                  onClick={() => setShowTradeModal(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-400/40 text-indigo-300 text-xs font-semibold hover:bg-indigo-500/25 disabled:opacity-35"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  Execute Trade
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#0D1311] border border-white/10 p-2.5">
                  <div className="flex items-center justify-between text-xs text-emerald-300 font-semibold">
                    <span className="flex items-center gap-1">
                      <Home className="w-3.5 h-3.5" /> Houses
                    </span>
                    <span className="font-currency">
                      {gameState.bankHouses}/{MAX_BANK_HOUSES}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${(gameState.bankHouses / MAX_BANK_HOUSES) * 100}%` }}
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-[#0D1311] border border-white/10 p-2.5">
                  <div className="flex items-center justify-between text-xs text-[#F3D678] font-semibold">
                    <span className="flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5" /> Hotels
                    </span>
                    <span className="font-currency">
                      {gameState.bankHotels}/{MAX_BANK_HOTELS}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#D4AF37]"
                      style={{ width: `${(gameState.bankHotels / MAX_BANK_HOTELS) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Active Live Phone Auction Control Banner */}
          {gameState.activeAuction && (
            <div className="rounded-2xl bg-purple-950/60 border-2 border-purple-400/60 p-4 flex items-center justify-between flex-wrap gap-4">
              <div className="space-y-0.5">
                <div className="text-xs font-bold uppercase tracking-wider text-purple-200 flex items-center gap-2">
                  <Gavel className="w-4 h-4 text-[#D4AF37]" />
                  <span>
                    Live Phone Auction Open:{' '}
                    {PROPERTY_BY_ID[gameState.activeAuction.propertyId]?.name}
                  </span>
                </div>
                <div className="text-sm font-currency">
                  Current High Bid:{' '}
                  <strong className="text-[#F3D678] text-lg">
                    {formatCurrency(gameState.activeAuction.highBid)}
                  </strong>{' '}
                  {gameState.activeAuction.highBidderId
                    ? `by ${gameState.players.find((p) => p.id === gameState.activeAuction?.highBidderId)?.name}`
                    : '(Waiting for bids on phones…)'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!gameState.activeAuction.highBidderId}
                  onClick={() => onDispatch({ type: 'COMPLETE_AUCTION' })}
                  className="px-4 py-2.5 rounded-xl bg-[#D4AF37] text-[#0D1311] font-bold text-xs hover:bg-[#F3D678] disabled:opacity-40"
                >
                  🔨 Sold! Award Deed
                </button>
                <button
                  type="button"
                  onClick={() => onDispatch({ type: 'CANCEL_AUCTION' })}
                  className="px-3 py-2.5 rounded-xl bg-white/10 text-xs font-semibold"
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
              <section className="rounded-2xl bg-[#141D1A] border border-white/10 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#F5F7F6]">
                      Players &amp; Quick Bank Desk ({gameState.players.length}/8)
                    </h2>
                    <p className="text-xs text-[#98ABA4]">
                      Players can scan the QR code on their phones, or add Proxy seats here for kids
                      without phones.
                    </p>
                  </div>

                  {gameState.status === 'lobby' && gameState.players.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => onDispatch({ type: 'START_GAME' })}
                      className="px-4 py-2 rounded-xl bg-emerald-500 text-[#0D1311] font-bold text-xs hover:bg-emerald-400"
                    >
                      Start Official Game
                    </button>
                  )}
                </div>

                {/* Add Player Inline Bar */}
                {gameState.players.length < 8 && (
                  <form
                    onSubmit={handleAddPlayer}
                    className="rounded-xl bg-[#0D1311] border border-white/10 p-3 flex flex-wrap items-center gap-2.5"
                  >
                    <UserPlus className="w-4 h-4 text-[#D4AF37] shrink-0 hidden sm:block" />
                    <input
                      type="text"
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      placeholder="Add player name…"
                      className="flex-1 min-w-[140px] rounded-lg bg-[#141D1A] border border-white/15 px-3 py-2 text-xs text-[#F5F7F6]"
                    />
                    <select
                      value={playerToken}
                      onChange={(e) => setPlayerToken(e.target.value as PlayerTokenId)}
                      aria-label="Player Token"
                      className="rounded-lg bg-[#141D1A] border border-white/15 px-2.5 py-2 text-xs"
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
                    <label className="flex items-center gap-1.5 text-xs text-[#C9D6D1] cursor-pointer px-1">
                      <input
                        type="checkbox"
                        checked={isProxyPlayer}
                        onChange={(e) => setIsProxyPlayer(e.target.checked)}
                        className="accent-[#D4AF37]"
                      />
                      <span>Proxy (No Phone)</span>
                    </label>
                    <button
                      type="submit"
                      disabled={!playerName.trim()}
                      className="px-3.5 py-2 rounded-lg bg-[#D4AF37] text-[#0D1311] font-bold text-xs hover:bg-[#F3D678] disabled:opacity-40 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Player
                    </button>
                  </form>
                )}

                {/* Player Cards Grid */}
                {gameState.players.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-[#98ABA4]">
                    Add players above or click <strong>QR &amp; Join Link</strong> so everyone can
                    scan in from their phone!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {gameState.players.map((p) => {
                      const tok = PLAYER_TOKENS.find((t) => t.id === p.token);
                      const deeds = getPlayerProperties(gameState, p.id);
                      const { houses, hotels } = getPlayerBuildingCounts(gameState, p.id);
                      const worth = calculatePlayerNetWorth(gameState, p.id);
                      return (
                        <div
                          key={p.id}
                          className={`rounded-2xl border p-4 space-y-3 transition ${
                            p.isBankrupt
                              ? 'bg-[#0D1311]/50 border-rose-500/30 opacity-65'
                              : 'bg-[#0D1311] border-white/10 hover:border-[#D4AF37]/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-2xl">{tok?.emoji}</span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-sm truncate">{p.name}</span>
                                  {p.isProxy ? (
                                    <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                                      PROXY
                                    </span>
                                  ) : (
                                    <span
                                      className={`w-2 h-2 rounded-full ${
                                        p.connected ? 'bg-emerald-400' : 'bg-slate-500'
                                      }`}
                                      title={p.connected ? 'Phone connected' : 'Awaiting phone'}
                                    />
                                  )}
                                </div>
                                <div className="text-[11px] text-[#98ABA4] font-currency">
                                  Worth {formatCurrency(worth)} • {deeds.length} deeds
                                  {houses + hotels > 0 ? ` • ${houses}H/${hotels}Htl` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="font-currency text-xl font-extrabold text-[#D4AF37]">
                                {formatCurrency(p.cash)}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setQrTargetPlayerId(p.id);
                                  setShowQrModal(true);
                                }}
                                className="text-[11px] text-[#98ABA4] hover:text-[#D4AF37] inline-flex items-center gap-1"
                              >
                                <QrCode className="w-3 h-3" /> Seat QR
                              </button>
                            </div>
                          </div>

                          {/* Color Dot Strip of Owned Properties */}
                          {deeds.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {deeds.map((ps) => {
                                const d = PROPERTY_BY_ID[ps.propertyId];
                                return (
                                  <span
                                    key={ps.propertyId}
                                    title={`${d?.name}${ps.mortgaged ? ' (Mortgaged)' : ''}`}
                                    style={{ backgroundColor: d?.colorHex }}
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                      d?.textOnColor === '#0D1311' ? 'text-[#0D1311]' : 'text-white'
                                    } ${ps.mortgaged ? 'opacity-40 line-through' : ''}`}
                                  >
                                    {d?.shortName}
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          {/* Quick 1-Tap Banker Actions */}
                          {!p.isBankrupt && (
                            <div className="grid grid-cols-3 gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => onDispatch({ type: 'PASS_GO', playerId: p.id })}
                                className="py-1.5 px-2 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-bold text-xs hover:bg-emerald-500/25"
                              >
                                +{formatCurrency(gameState.rules.passGoAmount)} GO
                              </button>
                              <button
                                type="button"
                                onClick={() => setCashModalPlayerId(p.id)}
                                className="py-1.5 px-2 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-[#F3D678] font-bold text-xs hover:bg-[#D4AF37]/25"
                              >
                                Chest / +/-$
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectViewSeat(p.id)}
                                className="py-1.5 px-2 rounded-lg bg-white/5 border border-white/15 text-[#E5ECE9] font-semibold text-xs hover:border-white/30"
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
              <section className="rounded-2xl bg-[#141D1A] border border-white/10 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#F5F7F6]">
                      Title Deed Issuance &amp; Auctions ({unownedDeeds.length} in Bank)
                    </h2>
                    <p className="text-xs text-[#98ABA4]">
                      Sell deeds at official list price, award verbal auctions at custom bid prices,
                      or launch live phone bidding.
                    </p>
                  </div>
                </div>

                {/* Fast Issuance & Auction Bar */}
                {unownedDeeds.length > 0 && activePlayers.length > 0 && (
                  <div className="rounded-xl bg-[#0D1311] border border-[#D4AF37]/35 p-3.5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-[#98ABA4] mb-1">
                          Unowned Property
                        </label>
                        <select
                          value={effectiveIssuePropId}
                          onChange={(e) => setSelectedIssuePropId(e.target.value)}
                          aria-label="Select unowned property"
                          className="w-full rounded-lg bg-[#141D1A] border border-white/15 px-3 py-2 text-xs text-[#F5F7F6]"
                        >
                          {unownedDeeds.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name} ({d.groupLabel}) — {formatCurrency(d.price)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] text-[#98ABA4] mb-1">
                          Assign to Player
                        </label>
                        <select
                          value={effectiveIssuePlayerId}
                          onChange={(e) => setSelectedIssuePlayerId(e.target.value)}
                          aria-label="Select buyer player"
                          className="w-full rounded-lg bg-[#141D1A] border border-white/15 px-3 py-2 text-xs text-[#F5F7F6]"
                        >
                          {activePlayers.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({formatCurrency(p.cash)})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] text-[#98ABA4] mb-1">
                          Auction / Custom Bid ($)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={auctionBidPrice}
                          onChange={(e) => setAuctionBidPrice(e.target.value)}
                          placeholder={`List: ${PROPERTY_BY_ID[effectiveIssuePropId]?.price ?? 0}`}
                          className="w-full rounded-lg bg-[#141D1A] border border-white/15 px-3 py-2 font-currency text-xs text-[#F5F7F6]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onDispatch({
                            type: 'ISSUE_OR_BUY_PROPERTY',
                            playerId: effectiveIssuePlayerId,
                            propertyId: effectiveIssuePropId,
                          })
                        }
                        className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0D1311] font-bold text-xs hover:bg-[#F3D678]"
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
                        className="px-4 py-2 rounded-xl bg-purple-400 text-[#0D1311] font-bold text-xs hover:bg-purple-300 disabled:opacity-35"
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
                        className="px-3.5 py-2 rounded-xl bg-purple-500/20 border border-purple-400/40 text-purple-200 font-semibold text-xs hover:bg-purple-500/30"
                      >
                        Start Live Phone Auction
                      </button>
                    </div>
                  </div>
                )}

                {/* Get Out of Jail Free Cards Assignment */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(['chance_goojf', 'chest_goojf'] as const).map((cid) => {
                    const card = gameState.jailCards[cid];
                    return (
                      <div
                        key={cid}
                        className="rounded-xl bg-[#0D1311] border border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="truncate font-semibold text-[#C9D6D1]">
                          🎟️ {card.label}
                        </span>
                        <select
                          value={card.ownerId ?? ''}
                          onChange={(e) =>
                            onDispatch({
                              type: 'ASSIGN_JAIL_CARD',
                              cardId: cid,
                              playerId: e.target.value || null,
                            })
                          }
                          className="rounded-lg bg-[#141D1A] border border-white/15 px-2 py-1 text-xs text-[#D4AF37]"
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
                <div className="flex gap-1.5 overflow-x-auto pb-1">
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
                      className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                        deedFilter === tab.id
                          ? 'bg-[#D4AF37] text-[#0D1311] border-[#D4AF37]'
                          : 'bg-[#0D1311] text-[#98ABA4] border-white/10 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[540px] overflow-y-auto pr-1">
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
              <LedgerFeed entries={gameState.ledger} maxHeightClass="max-h-[780px]" />
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: BANKER PAYOUT / CHEST / CHANCE / CUSTOM ADJUSTMENT             */}
      {/* ===================================================================== */}
      {cashModalPlayer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#141D1A] border border-[#D4AF37]/40 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0D1311] border-b border-white/10">
              <h3 className="font-display text-sm font-bold text-[#F5F7F6]">
                Bank Operations for {cashModalPlayer.name} ({formatCurrency(cashModalPlayer.cash)})
              </h3>
              <button
                type="button"
                onClick={() => setCashModalPlayerId(null)}
                className="text-[#98ABA4] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div>
                <div className="text-xs font-semibold text-[#98ABA4] mb-2">
                  1-Tap Chance &amp; Community Chest Payouts
                </div>
                <div className="grid grid-cols-2 gap-1.5">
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
                      className="p-2 rounded-xl bg-[#0D1311] border border-white/10 hover:border-emerald-400/50 text-left text-xs"
                    >
                      <div className="font-semibold truncate">{preset.label}</div>
                      <div className="font-currency text-emerald-400">
                        +{formatCurrency(preset.amount)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 space-y-2.5">
                <div className="text-xs font-semibold text-[#C9D6D1]">
                  Custom Bank Credit or Debit Adjustment
                </div>
                <input
                  type="number"
                  min={1}
                  value={customAdjustAmt}
                  onChange={(e) => setCustomAdjustAmt(e.target.value)}
                  placeholder="Dollar amount ($)"
                  className="w-full rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2 font-currency text-sm"
                />
                <input
                  type="text"
                  value={customAdjustReason}
                  onChange={(e) => setCustomAdjustReason(e.target.value)}
                  placeholder="Reason / Audit memo"
                  className="w-full rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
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
                    className="py-2.5 rounded-xl bg-emerald-500 text-[#0D1311] font-bold text-xs disabled:opacity-40"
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
                    className="py-2.5 rounded-xl bg-rose-500 text-white font-bold text-xs disabled:opacity-40"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#141D1A] border border-[#D4AF37]/40 overflow-hidden my-auto">
            <div className="flex items-center justify-between px-5 py-4 bg-[#0D1311] border-b border-white/10">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="font-display text-base font-bold">Game Setup &amp; House Rules</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="text-[#98ABA4] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#98ABA4] mb-1">Starting Cash ($)</label>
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
                    className="w-full rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2 font-currency text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[#98ABA4] mb-1">Pass GO Salary ($)</label>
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
                    className="w-full rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2 font-currency text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#98ABA4] mb-1">Free Parking Rule</label>
                <select
                  value={gameState.rules.freeParkingMode}
                  onChange={(e) =>
                    onDispatch({
                      type: 'UPDATE_RULES',
                      rules: { freeParkingMode: e.target.value as 'classic' | 'jackpot' },
                    })
                  }
                  className="w-full rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2.5 text-xs"
                >
                  <option value="jackpot">
                    House Rule: Taxes, Bail &amp; Fines accumulate in Free Parking Pot
                  </option>
                  <option value="classic">
                    Official Classic Rule: Free Parking is $0 (Taxes go to Bank)
                  </option>
                </select>
              </div>

              <label className="flex items-center justify-between py-1 cursor-pointer">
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
                  className="accent-[#D4AF37]"
                />
              </label>

              <label className="flex items-center justify-between py-1 cursor-pointer">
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
                  className="accent-[#D4AF37]"
                />
              </label>

              <label className="flex items-center justify-between py-1 cursor-pointer">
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
                  className="accent-[#D4AF37]"
                />
              </label>

              <label className="flex items-center justify-between py-1 cursor-pointer">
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
                  className="accent-[#D4AF37]"
                />
              </label>

              <div className="pt-3 border-t border-white/10 flex justify-between items-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowRulesModal(false);
                    onStartFreshGame();
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 font-semibold"
                >
                  Open New Room / Reset
                </button>
                <button
                  type="button"
                  onClick={() => setShowRulesModal(false)}
                  className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#0D1311] font-bold"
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
