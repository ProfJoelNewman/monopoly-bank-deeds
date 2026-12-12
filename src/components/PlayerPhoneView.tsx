import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  Building2,
  CarFront,
  Eye,
  EyeOff,
  Gavel,
  HandCoins,
  Home,
  Landmark,
  LogOut,
  QrCode,
  ReceiptText,
  Send,
  Skull,
  Sparkles,
  Users,
  Wifi,
} from 'lucide-react';
import {
  BANK_PAYOUT_PRESETS,
  GROUP_META,
  GROUP_ORDER,
  MONOPOLY_PROPERTIES,
  PLAYER_TOKENS,
  PROPERTIES_BY_GROUP,
  PROPERTY_BY_ID,
  TAX_AND_FINE_PRESETS,
} from '../data/properties';
import {
  calculatePlayerLiquidationValue,
  calculatePlayerNetWorth,
  calculateRent,
  calculateStreetRepairsTotal,
  formatCurrency,
  getPlayerBuildingCounts,
  getPlayerProperties,
} from '../engine/monopolyEngine';
import type { TransportStatus } from '../sync/realtimeSync';
import type {
  GameAction,
  GameState,
  MortgageTransferMode,
  Player,
  PlayerTokenId,
} from '../types/monopoly';
import { DeedCard } from './DeedCard';
import { LedgerFeed } from './LedgerFeed';
import { QrShareModal } from './QrShareModal';
import { TableEmpiresView } from './TableEmpiresView';
import { IncomingTradeBanner, TradeBuilderModal } from './TradeBuilderModal';

interface PlayerPhoneViewProps {
  roomCode: string;
  gameState: GameState | null;
  activePlayerId: string | null;
  transportStatus: TransportStatus;
  embeddedInBanker?: boolean;
  lastShortfall?: number | null;
  onClearShortfall?: () => void;
  onClaimSeat?: (playerId: string, forceRebind?: boolean) => void;
  onSwitchSeat?: () => void;
  onDispatch: (action: GameAction) => { ok: boolean; error?: string };
  onExit: () => void;
}

type ActionPanel =
  | 'pay_rent'
  | 'buy_property'
  | 'pay_tax_fp'
  | 'send_cash'
  | 'collect_go_buy'
  | 'bankruptcy'
  | null;

type BottomTab = 'wallet' | 'deeds' | 'board' | 'ledger';

export const PlayerPhoneView: React.FC<PlayerPhoneViewProps> = ({
  roomCode,
  gameState,
  activePlayerId,
  transportStatus,
  embeddedInBanker = false,
  lastShortfall = null,
  onClearShortfall,
  onClaimSeat,
  onSwitchSeat,
  onDispatch,
  onExit,
}) => {
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerToken, setNewPlayerToken] = useState<PlayerTokenId>('top_hat');
  const [peekHidden, setPeekHidden] = useState(false);
  const [bottomTab, setBottomTab] = useState<BottomTab>('wallet');
  const [focusedEmpirePlayerId, setFocusedEmpirePlayerId] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<ActionPanel>('pay_rent');
  const [showTradeModal, setShowTradeModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  // Pay Rent / Request Rent form state
  const [rentMode, setRentMode] = useState<'pay' | 'request'>('pay');
  const [selectedLandlordId, setSelectedLandlordId] = useState<string>('all');
  const [selectedRentPropId, setSelectedRentPropId] = useState<string>('');
  const [requestTenantId, setRequestTenantId] = useState<string>('');
  const [utilityDice, setUtilityDice] = useState<number>(7);
  const [chanceMultiplier, setChanceMultiplier] = useState<boolean>(false);

  // Tax / Bank / Free Parking / Street Repairs state
  const [customTaxAmount, setCustomTaxAmount] = useState('');
  const [customTaxReason, setCustomTaxReason] = useState('');
  const [taxDestOverride, setTaxDestOverride] = useState<'auto' | 'bank' | 'free_parking'>('auto');
  const [repairPerHouse, setRepairPerHouse] = useState<string>('40');
  const [repairPerHotel, setRepairPerHotel] = useState<string>('115');

  // Direct Cash Transfer state
  const [cashRecipientId, setCashRecipientId] = useState<string>('');
  const [cashSendAmount, setCashSendAmount] = useState<string>('');
  const [cashSendMemo, setCashSendMemo] = useState<string>('');

  // Collect / Buy Deed state
  const [customBankClaimAmount, setCustomBankClaimAmount] = useState('');
  const [customBankClaimReason, setCustomBankClaimReason] = useState('');
  const [buyPropId, setBuyPropId] = useState<string>('');

  // Auction custom bid state
  const [customAuctionBid, setCustomAuctionBid] = useState<string>('');

  // Bankruptcy state
  const [bankruptCreditor, setBankruptCreditor] = useState<string>('bank');
  const [bankruptMortMode, setBankruptMortMode] =
    useState<MortgageTransferMode>('pay_10_percent');
  const [confirmBankrupt, setConfirmBankrupt] = useState(false);

  const player: Player | null = useMemo(
    () => gameState?.players.find((p) => p.id === activePlayerId) ?? null,
    [gameState, activePlayerId],
  );

  const isSynced =
    embeddedInBanker ||
    transportStatus.peerConnected ||
    transportStatus.wssConnected ||
    transportStatus.broadcastActive;

  // --------------------------------------------------------------------------
  // 1. Waiting for Banker State / Seat Selection Lobby
  // --------------------------------------------------------------------------
  if (!gameState) {
    return (
      <div className="min-h-screen text-white flex flex-col items-center justify-center p-6 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-[#1A332A] border-2 border-[#FFD15C] flex items-center justify-center text-[#FFD15C] animate-pulse shadow-xl">
          <Wifi className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            Connecting to Room {roomCode}…
          </h1>
          <p className="text-sm sm:text-base text-[#D7EBE2] max-w-sm mx-auto">
            Linking to the Banker&apos;s Vault via PeerJS WebRTC &amp; Cloud WSS. Make sure the
            Banker Portal for Room <strong className="text-[#FFD15C]">{roomCode}</strong> is open.
          </p>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="px-5 py-3 rounded-2xl bg-[#1A332A] border-2 border-white/25 text-sm font-extrabold text-white"
        >
          Back to Home
        </button>
      </div>
    );
  }

  if (!player) {
    const handleJoinNew = (e: React.FormEvent) => {
      e.preventDefault();
      if (!newPlayerName.trim()) return;
      onDispatch({
        type: 'ADD_PLAYER',
        name: newPlayerName.trim(),
        token: newPlayerToken,
      });
      setNewPlayerName('');
    };

    return (
      <div className="min-h-screen text-white px-4 py-8">
        <div className="max-w-md mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs sm:text-sm uppercase tracking-widest text-[#FFD15C] font-extrabold">
                Room {gameState.roomCode}
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
                Claim Your Wallet
              </h1>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="p-2.5 rounded-xl bg-[#1A332A] border-2 border-white/20 text-[#D7EBE2]"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>

          {gameState.players.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs sm:text-sm uppercase tracking-wider font-extrabold text-[#D7EBE2]">
                Tap Your Seat at the Table
              </div>
              {gameState.players.map((p) => {
                const tok = PLAYER_TOKENS.find((t) => t.id === p.token);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onClaimSeat?.(p.id, true)}
                    className="w-full p-4 rounded-2xl vault-card hover:border-[#FFD15C] flex items-center justify-between text-left transition"
                  >
                    <div className="flex items-center gap-3.5">
                      <span className="text-3xl">{tok?.emoji ?? '🎩'}</span>
                      <div>
                        <div className="font-extrabold text-base sm:text-lg text-white">
                          {p.name}
                        </div>
                        <div className="text-xs sm:text-sm text-[#D7EBE2]">
                          {p.isBankrupt
                            ? 'Bankrupt'
                            : p.isProxy
                              ? 'Proxy Seat — Tap to Claim on Phone'
                              : 'Tap to Open Wallet'}
                        </div>
                      </div>
                    </div>
                    <span className="font-currency font-extrabold text-lg text-[#4ADE80]">
                      {formatCurrency(p.cash)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Join as a brand new player */}
          {gameState.players.length < 8 && (
            <form
              onSubmit={handleJoinNew}
              className="vault-card-gold rounded-3xl p-5 space-y-4"
            >
              <div className="text-sm font-extrabold uppercase tracking-wider text-[#FFD15C]">
                + Join Table as New Player
              </div>
              <input
                type="text"
                value={newPlayerName}
                onChange={(e) => setNewPlayerName(e.target.value)}
                placeholder="Your Name (e.g. Danielle)"
                className="w-full rounded-xl bg-[#0B1712] border-2 border-white/25 px-4 py-3 text-base font-semibold text-white placeholder-[#B8D4C8]"
              />
              <div>
                <div className="text-xs sm:text-sm font-bold text-[#D7EBE2] mb-2">Choose Token</div>
                <div className="grid grid-cols-4 gap-2">
                  {PLAYER_TOKENS.map((t) => {
                    const taken = gameState.players.some((p) => p.token === t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={taken}
                        onClick={() => setNewPlayerToken(t.id)}
                        className={`py-2.5 px-1.5 rounded-xl border-2 text-center text-xs font-bold transition ${
                          newPlayerToken === t.id
                            ? 'bg-[#FFD15C]/25 border-[#FFD15C] text-white'
                            : 'bg-[#0B1712] border-white/15 text-[#D7EBE2]'
                        } disabled:opacity-30`}
                      >
                        <div className="text-xl">{t.emoji}</div>
                        <div className="text-xs truncate mt-0.5">{t.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="submit"
                disabled={!newPlayerName.trim()}
                className="w-full py-3.5 rounded-2xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-base hover:bg-[#FFE08A] disabled:opacity-40 shadow-lg"
              >
                Join with {formatCurrency(gameState.rules.startingCash)}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // 2. Active Player Mobile Wallet Computations
  // --------------------------------------------------------------------------
  const tokenMeta = PLAYER_TOKENS.find((t) => t.id === player.token) ?? PLAYER_TOKENS[0];
  const myDeeds = getPlayerProperties(gameState, player.id);
  const myJailCards = Object.values(gameState.jailCards).filter((c) => c.ownerId === player.id);
  const netWorth = calculatePlayerNetWorth(gameState, player.id);
  const maxLiquid = calculatePlayerLiquidationValue(gameState, player.id);
  const { houses: myHouses, hotels: myHotels } = getPlayerBuildingCounts(gameState, player.id);
  const opponents = gameState.players.filter((p) => p.id !== player.id && !p.isBankrupt);

  const opponentProperties = MONOPOLY_PROPERTIES.filter((d) => {
    const ownerId = gameState.properties[d.id]?.ownerId;
    if (!ownerId || ownerId === player.id) return false;
    if (selectedLandlordId !== 'all' && ownerId !== selectedLandlordId) return false;
    return true;
  });

  const effectiveRentPropId =
    opponentProperties.some((p) => p.id === selectedRentPropId)
      ? selectedRentPropId
      : (opponentProperties[0]?.id ?? '');

  const rentPreview = effectiveRentPropId
    ? calculateRent(gameState, effectiveRentPropId, {
        diceRoll: utilityDice,
        chanceMultiplier,
      })
    : null;
  const rentPropDef = effectiveRentPropId ? PROPERTY_BY_ID[effectiveRentPropId] : null;
  const rentLandlord = rentPreview?.ownerId
    ? gameState.players.find((p) => p.id === rentPreview.ownerId)
    : null;

  const myUnmortgagedProps = myDeeds.filter((ps) => !ps.mortgaged);
  const effectiveReqPropId =
    myUnmortgagedProps.some((ps) => ps.propertyId === selectedRentPropId)
      ? selectedRentPropId
      : (myUnmortgagedProps[0]?.propertyId ?? '');
  const effectiveReqTenantId =
    opponents.some((o) => o.id === requestTenantId) ? requestTenantId : (opponents[0]?.id ?? '');
  const reqRentPreview = effectiveReqPropId
    ? calculateRent(gameState, effectiveReqPropId, {
        diceRoll: utilityDice,
        chanceMultiplier,
      })
    : null;

  const unownedProperties = MONOPOLY_PROPERTIES.filter(
    (d) => gameState.properties[d.id]?.ownerId === null,
  );
  const effectiveBuyPropId =
    unownedProperties.some((d) => d.id === buyPropId)
      ? buyPropId
      : (unownedProperties[0]?.id ?? '');

  const effectiveRecipientId =
    opponents.some((o) => o.id === cashRecipientId) ? cashRecipientId : (opponents[0]?.id ?? '');

  const incomingTrades = gameState.trades.filter(
    (t) => t.toPlayerId === player.id && t.status === 'pending',
  );
  const incomingRentBills = gameState.rentRequests.filter((r) => r.tenantId === player.id);

  const myPendingPayouts = (gameState.payoutRequests ?? []).filter(
    (r) => r.playerId === player.id,
  );
  const myPendingPurchases = (gameState.propertyPurchaseRequests ?? []).filter(
    (r) => r.playerId === player.id,
  );
  const myPendingFp = (gameState.freeParkingRequests ?? []).filter(
    (r) => r.playerId === player.id,
  );

  const repairsCalc = calculateStreetRepairsTotal(
    gameState,
    player.id,
    Number(repairPerHouse) || 0,
    Number(repairPerHotel) || 0,
  );

  const tenPctIncomeTax = Math.max(1, Math.round(netWorth * 0.1));
  const defaultFineDest =
    taxDestOverride === 'free_parking' ||
    (taxDestOverride === 'auto' && gameState.rules.freeParkingMode === 'jackpot')
      ? 'Free Parking Pot'
      : 'Bank';

  return (
    <div className={embeddedInBanker ? 'pb-10' : 'min-h-screen text-white pb-28'}>
      <div className="max-w-xl mx-auto px-3.5 pt-3.5 space-y-4">
        {/* High-Contrast Glowing Wallet Hero Card */}
        <div className="vault-card-gold rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-3xl shrink-0">{tokenMeta.emoji}</span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-extrabold text-xl text-white truncate">{player.name}</h2>
                  {player.isProxy && (
                    <span className="px-2 py-0.5 rounded-md bg-sky-400/25 border border-sky-400/50 text-sky-200 text-xs font-extrabold">
                      PROXY
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs sm:text-sm text-[#D7EBE2] font-semibold">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${isSynced ? 'bg-emerald-400' : 'bg-amber-300'}`}
                  />
                  <span>Room {gameState.roomCode}</span>
                  <span>•</span>
                  <span>{myDeeds.length} Deeds</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPeekHidden((v) => !v)}
                className="p-2.5 rounded-xl bg-[#0B1712] border-2 border-white/20 text-[#D7EBE2] hover:text-white"
                title="Peek Guard (hide balance)"
                aria-label="Toggle balance privacy"
              >
                {peekHidden ? (
                  <EyeOff className="w-5 h-5 text-[#FFD15C]" />
                ) : (
                  <Eye className="w-5 h-5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="p-2.5 rounded-xl bg-[#FFD15C] text-[#0B1712] hover:bg-[#FFE08A] shadow"
                title="Room QR & Share Link"
                aria-label="Show Room QR"
              >
                <QrCode className="w-5 h-5" />
              </button>
              {!embeddedInBanker && onSwitchSeat && (
                <button
                  type="button"
                  onClick={onSwitchSeat}
                  className="px-3 py-2 rounded-xl bg-[#0B1712] border-2 border-white/20 text-xs sm:text-sm font-bold text-[#D7EBE2] hover:text-white"
                >
                  Switch
                </button>
              )}
            </div>
          </div>

          {/* Big Tabular Cash Display */}
          <div className="flex items-end justify-between flex-wrap gap-3 pt-1">
            <div>
              <div className="text-xs sm:text-sm uppercase tracking-wider font-extrabold text-[#D7EBE2]">
                Available Cash
              </div>
              <div className="font-currency text-4xl sm:text-5xl font-extrabold text-[#4ADE80] tracking-tight drop-shadow">
                {peekHidden ? '$••••' : formatCurrency(player.cash)}
              </div>
            </div>
            <div className="text-right space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-400/20 border-2 border-amber-400/75 text-sm">
                <CarFront className="w-4 h-4 text-amber-300" />
                <span className="text-amber-100 font-bold">Free Parking:</span>
                <strong className="font-currency font-extrabold text-amber-300">
                  {formatCurrency(gameState.freeParkingPot)}
                </strong>
              </div>
              <div className="text-xs sm:text-sm text-[#E2F2EB] font-currency font-bold">
                Net Worth: {peekHidden ? '$••••' : formatCurrency(netWorth)}
              </div>
            </div>
          </div>

          {player.isBankrupt && (
            <div className="rounded-2xl bg-rose-950 border-2 border-rose-400 px-4 py-3 text-sm font-extrabold text-rose-100 text-center">
              💥 ELIMINATED (BANKRUPT) — Spectating Live Table
            </div>
          )}
        </div>

        {/* Live Players' Cash & Properties Strip (Tap any player to inspect their deeds & houses/hotels) */}
        {gameState.players.length > 1 && (
          <div className="rounded-2xl bg-[#12261E] border-2 border-white/15 p-3 space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#FFD15C] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                Players&apos; Cash &amp; Properties
              </span>
              <button
                type="button"
                onClick={() => {
                  setFocusedEmpirePlayerId(null);
                  setBottomTab('board');
                }}
                className="text-xs font-extrabold text-emerald-300 hover:underline"
              >
                Full Table View →
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-0.5">
              {gameState.players.map((p) => {
                const tok = PLAYER_TOKENS.find((t) => t.id === p.token);
                const pDeeds = getPlayerProperties(gameState, p.id);
                const { houses, hotels } = getPlayerBuildingCounts(gameState, p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setFocusedEmpirePlayerId(p.id);
                      setBottomTab('board');
                    }}
                    className={`shrink-0 rounded-xl px-3 py-2 border text-left transition ${
                      p.isBankrupt
                        ? 'bg-[#0B1712]/50 border-rose-500/30 opacity-60'
                        : 'bg-[#0B1712] border-white/15 hover:border-[#FFD15C]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                      <span>{tok?.emoji}</span>
                      <span>{p.name}</span>
                    </div>
                    <div className="font-currency text-sm font-extrabold text-[#4ADE80] mt-0.5">
                      {p.isBankrupt ? 'Bankrupt' : formatCurrency(p.cash)}
                    </div>
                    <div className="text-[11px] text-[#D7EBE2] font-semibold">
                      {pDeeds.length} deeds
                      {houses > 0 ? ` • 🏠${houses}` : ''}
                      {hotels > 0 ? ` • 🏨${hotels}` : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Live Status Banner for Requests Waiting on Banker Verification */}
        {(myPendingPurchases.length > 0 ||
          myPendingPayouts.length > 0 ||
          myPendingFp.length > 0) && (
          <div className="rounded-3xl bg-amber-950/80 border-2 border-[#FFD15C] p-4 space-y-2.5 shadow-xl">
            <div className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#FFD15C]">
              ⏳ Waiting for Banker Approval
            </div>

            {myPendingPurchases.map((req) => {
              const prop = PROPERTY_BY_ID[req.propertyId];
              return (
                <div
                  key={req.id}
                  className="rounded-xl bg-[#0B1712] border border-white/15 px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <span className="font-extrabold text-white">Buy {prop?.name}</span>{' '}
                    <span className="font-currency font-bold text-[#FFD15C]">
                      ({formatCurrency(req.price)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onDispatch({ type: 'DISMISS_PROPERTY_PURCHASE', requestId: req.id })
                    }
                    className="px-2.5 py-1 rounded-lg bg-white/10 text-xs font-bold text-[#D7EBE2] hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              );
            })}

            {myPendingPayouts.map((req) => (
              <div
                key={req.id}
                className="rounded-xl bg-[#0B1712] border border-white/15 px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm"
              >
                <div>
                  <span className="font-extrabold text-white">{req.reason}</span>{' '}
                  <span className="font-currency font-bold text-emerald-400">
                    (+{formatCurrency(req.amount)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onDispatch({ type: 'DISMISS_BANK_PAYOUT', requestId: req.id })}
                  className="px-2.5 py-1 rounded-lg bg-white/10 text-xs font-bold text-[#D7EBE2] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            ))}

            {myPendingFp.map((req) => (
              <div
                key={req.id}
                className="rounded-xl bg-[#0B1712] border border-white/15 px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm"
              >
                <span className="font-extrabold text-amber-300">
                  Claim Free Parking ({formatCurrency(gameState.freeParkingPot)})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onDispatch({ type: 'DISMISS_FREE_PARKING_REQUEST', requestId: req.id })
                  }
                  className="px-2.5 py-1 rounded-lg bg-white/10 text-xs font-bold text-[#D7EBE2] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Urgent Live Banners: Auction, Rent Bills, Incoming Trades, Cash Shortfall */}
        {gameState.activeAuction && !player.isBankrupt && (
          <div className="rounded-3xl bg-purple-950/90 border-2 border-purple-400 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-purple-200 text-sm font-extrabold uppercase tracking-wider">
                <Gavel className="w-5 h-5 text-[#FFD15C]" />
                <span>Live Auction!</span>
              </div>
              <span className="font-currency font-bold text-sm text-[#FFD15C]">
                List {formatCurrency(PROPERTY_BY_ID[gameState.activeAuction.propertyId]?.price ?? 0)}
              </span>
            </div>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-extrabold text-lg">
                {PROPERTY_BY_ID[gameState.activeAuction.propertyId]?.name}
              </span>
              <span className="font-currency text-base font-extrabold text-emerald-300">
                High Bid: {formatCurrency(gameState.activeAuction.highBid)}{' '}
                {gameState.activeAuction.highBidderId
                  ? `(${gameState.players.find((p) => p.id === gameState.activeAuction?.highBidderId)?.name})`
                  : '(None)'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[10, 25, 50].map((inc) => {
                const nextBid = gameState.activeAuction!.highBid + inc;
                return (
                  <button
                    key={inc}
                    type="button"
                    disabled={player.cash < nextBid}
                    onClick={() =>
                      onDispatch({
                        type: 'PLACE_AUCTION_BID',
                        playerId: player.id,
                        bidAmount: nextBid,
                      })
                    }
                    className="py-2.5 rounded-xl bg-[#FFD15C] text-[#0B1712] font-currency font-extrabold text-sm hover:bg-[#FFE08A] disabled:opacity-35"
                  >
                    Bid {formatCurrency(nextBid)}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                value={customAuctionBid}
                onChange={(e) => setCustomAuctionBid(e.target.value)}
                placeholder="Custom bid $"
                className="flex-1 rounded-xl bg-[#0B1712] border-2 border-white/25 px-3.5 py-2 font-currency font-bold text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  const amt = Number(customAuctionBid);
                  if (amt > 0) {
                    onDispatch({
                      type: 'PLACE_AUCTION_BID',
                      playerId: player.id,
                      bidAmount: amt,
                    });
                    setCustomAuctionBid('');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-purple-400 text-[#0B1712] font-extrabold text-sm"
              >
                Place Bid
              </button>
            </div>
          </div>
        )}

        {incomingRentBills.map((bill) => {
          const landlord = gameState.players.find((p) => p.id === bill.landlordId);
          const prop = PROPERTY_BY_ID[bill.propertyId];
          return (
            <div
              key={bill.id}
              className="rounded-2xl bg-amber-950/90 border-2 border-amber-400 p-4 flex items-center justify-between gap-3 shadow-xl"
            >
              <div className="text-sm space-y-0.5">
                <div className="font-extrabold text-amber-300">
                  Rent Bill from {landlord?.name}: {formatCurrency(bill.amount)}
                </div>
                <div className="text-white font-medium">
                  {prop?.name} ({bill.note})
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onDispatch({
                      type: 'PAY_RENT',
                      tenantId: player.id,
                      propertyId: bill.propertyId,
                      diceRoll: bill.diceRoll,
                      chanceMultiplier: bill.chanceMultiplier,
                      rentRequestId: bill.id,
                    })
                  }
                  className="px-3.5 py-2.5 rounded-xl bg-emerald-400 text-[#0B1712] font-extrabold text-sm"
                >
                  Pay {formatCurrency(bill.amount)}
                </button>
                <button
                  type="button"
                  onClick={() => onDispatch({ type: 'DISMISS_RENT_REQUEST', requestId: bill.id })}
                  className="px-3 py-2.5 rounded-xl bg-white/15 text-sm font-bold text-white"
                >
                  ✕
                </button>
              </div>
            </div>
          );
        })}

        {incomingTrades.map((trd) => (
          <IncomingTradeBanner
            key={trd.id}
            trade={trd}
            gameState={gameState}
            onDispatch={onDispatch}
          />
        ))}

        {/* Cash Shortfall / Raise Cash Liquidation Assistant */}
        {lastShortfall && lastShortfall > 0 && (
          <div className="rounded-3xl bg-rose-950/90 border-2 border-rose-400 p-5 space-y-3 text-sm shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-extrabold text-rose-200 text-base">
                <AlertTriangle className="w-5 h-5 text-rose-300" />
                <span>Short by {formatCurrency(lastShortfall)} Cash!</span>
              </div>
              <button
                type="button"
                onClick={onClearShortfall}
                className="text-rose-200 hover:text-white font-bold"
              >
                ✕
              </button>
            </div>
            <p className="text-white">
              Your maximum liquidatable value (cash + 50% buildings + mortgages) is{' '}
              <strong className="font-currency text-[#FFD15C] font-extrabold">
                {formatCurrency(maxLiquid)}
              </strong>
              .
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setBottomTab('deeds');
                  onClearShortfall?.();
                }}
                className="flex-1 py-3 rounded-xl bg-[#FFD15C] text-[#0B1712] font-extrabold"
              >
                Sell Buildings / Mortgage Deeds
              </button>
              <button
                type="button"
                onClick={() => {
                  setBottomTab('wallet');
                  setActivePanel('bankruptcy');
                  onClearShortfall?.();
                }}
                className="py-3 px-4 rounded-xl bg-rose-500/30 border-2 border-rose-400 text-rose-100 font-extrabold"
              >
                Bankruptcy
              </button>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 1: WALLET & BIG THUMB ACTION BUTTONS                            */}
        {/* =================================================================== */}
        {bottomTab === 'wallet' && !player.isBankrupt && (
          <div className="space-y-4">
            {/* Big Thumb-Friendly Action Grid */}
            <div className="grid grid-cols-2 gap-3">
              <ActionTile
                active={activePanel === 'pay_rent'}
                onClick={() => setActivePanel('pay_rent')}
                icon={<HandCoins className="w-6 h-6 text-[#FFD15C]" />}
                title="Pay Rent"
                subtitle="Auto-calculated deeds"
              />
              <ActionTile
                active={activePanel === 'buy_property'}
                onClick={() => setActivePanel('buy_property')}
                icon={<Home className="w-6 h-6 text-emerald-400" />}
                title="Buy Property"
                subtitle="Request Banker verify"
              />
              <ActionTile
                active={activePanel === 'pay_tax_fp'}
                onClick={() => setActivePanel('pay_tax_fp')}
                icon={<Landmark className="w-6 h-6 text-rose-400" />}
                title="Pay Bank / Tax"
                subtitle={`To ${gameState.rules.freeParkingMode === 'jackpot' ? 'Free Parking' : 'Bank'}`}
              />
              <ActionTile
                active={activePanel === 'collect_go_buy'}
                onClick={() => setActivePanel('collect_go_buy')}
                icon={<Sparkles className="w-6 h-6 text-amber-300" />}
                title="Pass GO / Pot"
                subtitle={
                  gameState.rules.passGoPlayerMode === 'banker_only'
                    ? 'Banker issues $200'
                    : 'Request $200 & Cards'
                }
              />
              <ActionTile
                active={activePanel === 'send_cash'}
                onClick={() => setActivePanel('send_cash')}
                icon={<Send className="w-6 h-6 text-sky-400" />}
                title="Send Cash"
                subtitle="Direct P2P transfer"
              />
              <ActionTile
                active={false}
                onClick={() => setShowTradeModal(true)}
                icon={<ArrowLeftRight className="w-6 h-6 text-indigo-300" />}
                title="Trade"
                subtitle="Cash + Deeds + Cards"
              />
            </div>

            {/* Quick shortcut bars to Manage My Properties & View All Players' Empires */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setBottomTab('deeds')}
                className="w-full py-3 px-4 rounded-2xl bg-[#162C23] border-2 border-emerald-400/50 hover:border-emerald-300 flex items-center justify-between text-sm font-extrabold text-white shadow transition"
              >
                <span className="flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>Manage Properties</span>
                </span>
                <span className="font-currency text-emerald-300">{myDeeds.length} →</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFocusedEmpirePlayerId(null);
                  setBottomTab('board');
                }}
                className="w-full py-3 px-4 rounded-2xl bg-[#162C23] border-2 border-[#FFD15C]/55 hover:border-[#FFD15C] flex items-center justify-between text-sm font-extrabold text-white shadow transition"
              >
                <span className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#FFD15C] shrink-0" />
                  <span>Who Owns What &amp; Cash</span>
                </span>
                <span className="text-[#FFD15C]">View →</span>
              </button>
            </div>

            {/* PANEL A2: REQUEST TO PURCHASE UNOWNED PROPERTY (BANKER VERIFIED) */}
            {activePanel === 'buy_property' && (
              <div className="vault-card rounded-3xl p-5 space-y-4">
                <div>
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-emerald-300">
                    Request Property Purchase
                  </h3>
                  <p className="text-xs sm:text-sm text-[#D7EBE2] mt-0.5">
                    Select the unowned space you landed on. The Banker will verify your board spot
                    and approve the deed transfer.
                  </p>
                </div>

                {unownedProperties.length === 0 ? (
                  <p className="text-sm text-[#D7EBE2] font-medium">
                    All 28 properties are currently owned! Use <strong>Trade</strong> to acquire
                    deeds from other players.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs sm:text-sm font-bold text-[#FFD15C] mb-1.5">
                        Unowned Property Landed On ({unownedProperties.length} available)
                      </label>
                      <select
                        value={effectiveBuyPropId}
                        onChange={(e) => setBuyPropId(e.target.value)}
                        aria-label="Select unowned property to request"
                        className="w-full rounded-xl bg-[#0B1712] border-2 border-[#FFD15C]/60 px-3.5 py-3 text-base font-bold text-white"
                      >
                        {unownedProperties.map((d) => (
                          <option key={d.id} value={d.id}>
                            Space #{d.boardPosition}: {d.name} ({d.groupLabel}) —{' '}
                            {formatCurrency(d.price)}
                          </option>
                        ))}
                      </select>
                    </div>

                    {effectiveBuyPropId && (
                      <DeedCard
                        propertyId={effectiveBuyPropId}
                        gameState={gameState}
                        viewerPlayerId={player.id}
                        allowRequestPurchase
                        onDispatch={(act) => void onDispatch(act)}
                      />
                    )}

                    {myPendingPurchases.some((r) => r.propertyId === effectiveBuyPropId) ? (
                      <div className="w-full py-3.5 px-4 rounded-2xl bg-amber-500/20 border-2 border-[#FFD15C] text-[#FFE08A] font-extrabold text-sm sm:text-base text-center">
                        ⏳ Purchase Request Sent — Waiting for Banker Verification
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!effectiveBuyPropId}
                        onClick={() =>
                          onDispatch({
                            type: 'REQUEST_PROPERTY_PURCHASE',
                            playerId: player.id,
                            propertyId: effectiveBuyPropId,
                          })
                        }
                        className="w-full py-4 rounded-2xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-base hover:bg-[#FFE08A] shadow-lg transition"
                      >
                        Request to Buy {PROPERTY_BY_ID[effectiveBuyPropId]?.name} (
                        {formatCurrency(PROPERTY_BY_ID[effectiveBuyPropId]?.price ?? 0)})
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* PANEL A: SMART PAY RENT & REQUEST RENT */}
            {activePanel === 'pay_rent' && (
              <div className="vault-card rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-[#FFD15C]">
                    Smart Rent Terminal
                  </h3>
                  <div className="inline-flex rounded-xl bg-[#0B1712] p-1 border-2 border-white/15 text-xs sm:text-sm">
                    <button
                      type="button"
                      onClick={() => setRentMode('pay')}
                      className={`px-3 py-1.5 rounded-lg font-extrabold ${
                        rentMode === 'pay' ? 'bg-[#FFD15C] text-[#0B1712]' : 'text-[#D7EBE2]'
                      }`}
                    >
                      Pay Rent
                    </button>
                    <button
                      type="button"
                      onClick={() => setRentMode('request')}
                      className={`px-3 py-1.5 rounded-lg font-extrabold ${
                        rentMode === 'request' ? 'bg-[#FFD15C] text-[#0B1712]' : 'text-[#D7EBE2]'
                      }`}
                    >
                      Bill Tenant
                    </button>
                  </div>
                </div>

                {rentMode === 'pay' ? (
                  opponentProperties.length === 0 ? (
                    <p className="text-sm text-[#D7EBE2] py-2 font-medium">
                      No opponents own any properties yet. Use <strong>Send Cash</strong> for custom
                      transfers.
                    </p>
                  ) : (
                    <>
                      {/* Filter by Landlord */}
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        <button
                          type="button"
                          onClick={() => setSelectedLandlordId('all')}
                          className={`shrink-0 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold border-2 ${
                            selectedLandlordId === 'all'
                              ? 'bg-[#FFD15C] text-[#0B1712] border-[#FFD15C]'
                              : 'bg-[#0B1712] border-white/20 text-[#D7EBE2]'
                          }`}
                        >
                          All Opponents
                        </button>
                        {opponents.map((opp) => (
                          <button
                            key={opp.id}
                            type="button"
                            onClick={() => setSelectedLandlordId(opp.id)}
                            className={`shrink-0 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold border-2 ${
                              selectedLandlordId === opp.id
                                ? 'bg-[#FFD15C] text-[#0B1712] border-[#FFD15C]'
                                : 'bg-[#0B1712] border-white/20 text-[#D7EBE2]'
                            }`}
                          >
                            {opp.name}
                          </button>
                        ))}
                      </div>

                      {/* Select Property */}
                      <div>
                        <label className="block text-xs sm:text-sm font-bold text-[#D7EBE2] mb-1.5">
                          Property You Landed On
                        </label>
                        <select
                          value={effectiveRentPropId}
                          onChange={(e) => {
                            setSelectedRentPropId(e.target.value);
                            setChanceMultiplier(false);
                          }}
                          className="w-full rounded-xl bg-[#0B1712] border-2 border-white/25 px-3.5 py-3 text-base font-bold text-white"
                        >
                          {opponentProperties.map((d) => {
                            const ownerName =
                              gameState.players.find(
                                (p) => p.id === gameState.properties[d.id]?.ownerId,
                              )?.name ?? '';
                            const ps = gameState.properties[d.id];
                            const tag = ps?.mortgaged
                              ? ' [MORTGAGED $0]'
                              : ps?.buildings === 5
                                ? ' [HOTEL]'
                                : ps?.buildings
                                  ? ` [${ps.buildings}H]`
                                  : '';
                            return (
                              <option key={d.id} value={d.id}>
                                {d.name} — {ownerName}
                                {tag}
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      {/* Utility Dice Input */}
                      {rentPropDef?.kind === 'utility' && !rentPreview?.isMortgaged && (
                        <div>
                          <label className="block text-xs sm:text-sm font-bold text-[#D7EBE2] mb-1.5">
                            Dice Roll Thrown (2–12)
                          </label>
                          <div className="grid grid-cols-6 gap-2">
                            {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((roll) => (
                              <button
                                key={roll}
                                type="button"
                                onClick={() => setUtilityDice(roll)}
                                className={`py-2 rounded-xl font-currency text-sm font-extrabold border-2 ${
                                  utilityDice === roll
                                    ? 'bg-[#FFD15C] text-[#0B1712] border-[#FFD15C]'
                                    : 'bg-[#0B1712] border-white/20 text-white'
                                }`}
                              >
                                {roll}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Chance Card Multiplier Toggle for Railroad / Utility */}
                      {(rentPropDef?.kind === 'railroad' || rentPropDef?.kind === 'utility') &&
                        !rentPreview?.isMortgaged && (
                          <label className="flex items-center gap-2.5 text-sm font-semibold text-white cursor-pointer">
                            <input
                              type="checkbox"
                              checked={chanceMultiplier}
                              onChange={(e) => setChanceMultiplier(e.target.checked)}
                              className="w-4 h-4 accent-[#FFD15C]"
                            />
                            <span>
                              Chance Card: &ldquo;Nearest{' '}
                              {rentPropDef.kind === 'railroad'
                                ? 'Railroad (2× Rent)'
                                : 'Utility (10× Dice)'}
                              &rdquo;
                            </span>
                          </label>
                        )}

                      {/* Live Rent Calculation Box */}
                      {rentPreview && rentPropDef && (
                        <div className="rounded-2xl bg-[#0B1712] border-2 border-[#FFD15C]/60 p-4 flex items-center justify-between">
                          <div>
                            <div className="text-sm sm:text-base font-extrabold text-white">
                              To {rentLandlord?.name}
                            </div>
                            <div className="text-xs sm:text-sm text-[#D7EBE2] font-medium">
                              {rentPreview.breakdown}
                            </div>
                          </div>
                          <div className="font-currency text-3xl font-extrabold text-[#FFD15C]">
                            {formatCurrency(rentPreview.amount)}
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={!effectiveRentPropId}
                        onClick={() =>
                          onDispatch({
                            type: 'PAY_RENT',
                            tenantId: player.id,
                            propertyId: effectiveRentPropId,
                            diceRoll:
                              rentPropDef?.kind === 'utility' ? utilityDice : undefined,
                            chanceMultiplier,
                          })
                        }
                        className="w-full py-4 rounded-2xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-base hover:bg-[#FFE08A] shadow-lg transition"
                      >
                        {rentPreview?.isMortgaged
                          ? 'Log $0 Mortgaged Landing'
                          : `Pay ${formatCurrency(rentPreview?.amount ?? 0)} Rent to ${rentLandlord?.name ?? ''}`}
                      </button>
                    </>
                  )
                ) : myUnmortgagedProps.length === 0 ? (
                  <p className="text-sm text-[#D7EBE2]">
                    You have no unmortgaged properties to bill rent on yet.
                  </p>
                ) : (
                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-xs sm:text-sm font-bold text-[#D7EBE2] mb-1">
                        Tenant Player
                      </label>
                      <select
                        value={effectiveReqTenantId}
                        onChange={(e) => setRequestTenantId(e.target.value)}
                        className="w-full rounded-xl bg-[#0B1712] border-2 border-white/25 px-3.5 py-2.5 text-base font-bold text-white"
                      >
                        {opponents.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} ({formatCurrency(o.cash)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs sm:text-sm font-bold text-[#D7EBE2] mb-1">
                        Your Property
                      </label>
                      <select
                        value={effectiveReqPropId}
                        onChange={(e) => setSelectedRentPropId(e.target.value)}
                        className="w-full rounded-xl bg-[#0B1712] border-2 border-white/25 px-3.5 py-2.5 text-base font-bold text-white"
                      >
                        {myUnmortgagedProps.map((ps) => (
                          <option key={ps.propertyId} value={ps.propertyId}>
                            {PROPERTY_BY_ID[ps.propertyId]?.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onDispatch({
                          type: 'REQUEST_RENT',
                          landlordId: player.id,
                          tenantId: effectiveReqTenantId,
                          propertyId: effectiveReqPropId,
                          diceRoll:
                            PROPERTY_BY_ID[effectiveReqPropId]?.kind === 'utility'
                              ? utilityDice
                              : undefined,
                          chanceMultiplier,
                        })
                      }
                      className="w-full py-3.5 rounded-2xl bg-emerald-400 text-[#0B1712] font-extrabold text-base shadow-lg"
                    >
                      Send {formatCurrency(reqRentPreview?.amount ?? 0)} Rent Bill
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* PANEL B: PAY BANK / TAX / FREE PARKING / STREET REPAIRS */}
            {activePanel === 'pay_tax_fp' && (
              <div className="vault-card rounded-3xl p-5 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-rose-300">
                    Taxes, Fines &amp; Repairs
                  </h3>
                  <select
                    value={taxDestOverride}
                    onChange={(e) =>
                      setTaxDestOverride(e.target.value as 'auto' | 'bank' | 'free_parking')
                    }
                    className="rounded-xl bg-[#0B1712] border-2 border-[#FFD15C]/50 px-3 py-1.5 text-xs sm:text-sm font-bold text-[#FFD15C]"
                  >
                    <option value="auto">
                      Auto Rule →{' '}
                      {gameState.rules.freeParkingMode === 'jackpot' ? 'Free Parking' : 'Bank'}
                    </option>
                    <option value="free_parking">Route to Free Parking Pot</option>
                    <option value="bank">Route Directly to Bank</option>
                  </select>
                </div>

                {/* Quick Tax & Fine Buttons */}
                <div className="grid grid-cols-2 gap-2.5">
                  {TAX_AND_FINE_PRESETS.slice(0, 6).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onDispatch({
                          type: 'PLAYER_PAY_BANK_OR_FP',
                          playerId: player.id,
                          amount: preset.amount,
                          reason: preset.reason,
                          destination: taxDestOverride,
                        })
                      }
                      className="p-3 rounded-2xl bg-[#0B1712] border-2 border-white/15 hover:border-rose-400 text-left transition"
                    >
                      <div className="text-sm font-extrabold text-white truncate">
                        {preset.label}
                      </div>
                      <div className="text-xs sm:text-sm font-currency font-bold text-rose-300 mt-0.5">
                        -{formatCurrency(preset.amount)} → {defaultFineDest}
                      </div>
                    </button>
                  ))}

                  {/* 10% Income Tax Calculator Button */}
                  <button
                    type="button"
                    onClick={() =>
                      onDispatch({
                        type: 'PLAYER_PAY_BANK_OR_FP',
                        playerId: player.id,
                        amount: tenPctIncomeTax,
                        taxType: 'income_tax_10pct',
                        reason: 'Income Tax (10% Net Worth)',
                        destination: taxDestOverride,
                      })
                    }
                    className="p-3 rounded-2xl bg-[#0B1712] border-2 border-white/15 hover:border-rose-400 text-left"
                  >
                    <div className="text-sm font-extrabold text-white">10% Income Tax</div>
                    <div className="text-xs sm:text-sm font-currency font-bold text-rose-300 mt-0.5">
                      -{formatCurrency(tenPctIncomeTax)} (10% worth)
                    </div>
                  </button>

                  {/* Chairman of the Board ($50 to each player) */}
                  <button
                    type="button"
                    onClick={() =>
                      onDispatch({
                        type: 'MULTI_PLAYER_CARD',
                        playerId: player.id,
                        direction: 'pay_each',
                        amountPerPlayer: 50,
                        reason: 'Chance: Chairman of the Board',
                      })
                    }
                    className="p-3 rounded-2xl bg-[#0B1712] border-2 border-white/15 hover:border-rose-400 text-left"
                  >
                    <div className="text-sm font-extrabold text-white">Chairman of Board</div>
                    <div className="text-xs sm:text-sm font-currency font-bold text-rose-300 mt-0.5">
                      -$50 × {opponents.length} ({formatCurrency(50 * opponents.length)})
                    </div>
                  </button>
                </div>

                {/* Street Repairs Auto-Calculator */}
                <div className="rounded-2xl bg-[#0B1712] border-2 border-white/15 p-4 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-sm font-extrabold text-[#FFD15C]">
                      Street Repairs ({myHouses}H, {myHotels} Hotel)
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setRepairPerHouse('25');
                          setRepairPerHotel('100');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#1A332A] border border-white/20 text-xs font-extrabold text-white"
                      >
                        Chance $25/$100
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRepairPerHouse('40');
                          setRepairPerHotel('115');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#1A332A] border border-white/20 text-xs font-extrabold text-white"
                      >
                        Chest $40/$115
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-xs font-bold text-[#D7EBE2]">$ / House</label>
                      <input
                        type="number"
                        min={0}
                        value={repairPerHouse}
                        onChange={(e) => setRepairPerHouse(e.target.value)}
                        className="w-full rounded-xl bg-[#162C23] border-2 border-white/20 px-3 py-2 font-currency font-bold text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-[#D7EBE2]">$ / Hotel</label>
                      <input
                        type="number"
                        min={0}
                        value={repairPerHotel}
                        onChange={(e) => setRepairPerHotel(e.target.value)}
                        className="w-full rounded-xl bg-[#162C23] border-2 border-white/20 px-3 py-2 font-currency font-bold text-sm text-white"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onDispatch({
                        type: 'PAY_STREET_REPAIRS',
                        playerId: player.id,
                        perHouse: Number(repairPerHouse) || 0,
                        perHotel: Number(repairPerHotel) || 0,
                        destination: taxDestOverride,
                      })
                    }
                    className="w-full py-3 rounded-xl bg-rose-500/25 border-2 border-rose-400 text-rose-100 font-extrabold text-sm hover:bg-rose-500/35"
                  >
                    Pay Auto-Calculated Repairs: {formatCurrency(repairsCalc.total)}
                  </button>
                </div>

                {/* Custom Payment to Bank or Free Parking */}
                <div className="space-y-2.5 pt-2 border-t border-white/15">
                  <div className="text-sm font-extrabold text-white">
                    Custom Payment to {defaultFineDest}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      value={customTaxAmount}
                      onChange={(e) => setCustomTaxAmount(e.target.value)}
                      placeholder="$ Amount"
                      className="w-32 rounded-xl bg-[#0B1712] border-2 border-white/20 px-3 py-2.5 font-currency font-bold text-sm text-white"
                    />
                    <input
                      type="text"
                      value={customTaxReason}
                      onChange={(e) => setCustomTaxReason(e.target.value)}
                      placeholder="Reason (e.g. Speeding $15)"
                      className="flex-1 rounded-xl bg-[#0B1712] border-2 border-white/20 px-3 py-2.5 text-sm text-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!Number(customTaxAmount)}
                    onClick={() => {
                      const res = onDispatch({
                        type: 'PLAYER_PAY_BANK_OR_FP',
                        playerId: player.id,
                        amount: Number(customTaxAmount),
                        reason: customTaxReason || 'Card fine',
                        destination: taxDestOverride,
                      });
                      if (res.ok) {
                        setCustomTaxAmount('');
                        setCustomTaxReason('');
                      }
                    }}
                    className="w-full py-3 rounded-2xl bg-rose-500 text-white font-extrabold text-sm disabled:opacity-40 shadow"
                  >
                    Pay {customTaxAmount ? formatCurrency(Number(customTaxAmount)) : ''} to{' '}
                    {defaultFineDest}
                  </button>
                </div>
              </div>
            )}

            {/* PANEL C: DIRECT CASH TRANSFER */}
            {activePanel === 'send_cash' && (
              <div className="vault-card rounded-3xl p-5 space-y-4">
                <h3 className="font-display text-base sm:text-lg font-extrabold text-sky-300">
                  Send Cash to Another Player
                </h3>
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-[#D7EBE2] mb-1.5">
                    Recipient
                  </label>
                  <select
                    value={effectiveRecipientId}
                    onChange={(e) => setCashRecipientId(e.target.value)}
                    className="w-full rounded-xl bg-[#0B1712] border-2 border-white/25 px-3.5 py-3 text-base font-bold text-white"
                  >
                    {opponents.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({formatCurrency(o.cash)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min={1}
                    max={player.cash}
                    value={cashSendAmount}
                    onChange={(e) => setCashSendAmount(e.target.value)}
                    placeholder="Amount ($)"
                    className="rounded-xl bg-[#0B1712] border-2 border-white/25 px-3.5 py-3 font-currency font-bold text-base text-white"
                  />
                  <input
                    type="text"
                    value={cashSendMemo}
                    onChange={(e) => setCashSendMemo(e.target.value)}
                    placeholder="Optional memo"
                    className="rounded-xl bg-[#0B1712] border-2 border-white/25 px-3.5 py-3 text-sm text-white"
                  />
                </div>
                <button
                  type="button"
                  disabled={!Number(cashSendAmount) || !effectiveRecipientId}
                  onClick={() => {
                    const res = onDispatch({
                      type: 'TRANSFER_CASH',
                      fromPlayerId: player.id,
                      toPlayerId: effectiveRecipientId,
                      amount: Number(cashSendAmount),
                      note: cashSendMemo,
                    });
                    if (res.ok) {
                      setCashSendAmount('');
                      setCashSendMemo('');
                    }
                  }}
                  className="w-full py-3.5 rounded-2xl bg-sky-400 text-[#0B1712] font-extrabold text-base disabled:opacity-40 shadow-lg"
                >
                  Send {cashSendAmount ? formatCurrency(Number(cashSendAmount)) : 'Cash'}
                </button>
              </div>
            )}

            {/* PANEL D: REQUEST PASS GO / FREE PARKING / CARD WINNINGS / BANKRUPTCY */}
            {activePanel === 'collect_go_buy' && (
              <div className="vault-card rounded-3xl p-5 space-y-4">
                <h3 className="font-display text-base sm:text-lg font-extrabold text-emerald-300">
                  Pass GO, Free Parking &amp; Card Winnings
                </h3>

                {/* Pass GO: Banker-Approved Request OR Banker-Only Mode */}
                {gameState.rules.passGoPlayerMode === 'banker_only' ? (
                  <div className="rounded-2xl bg-[#0B1712] border-2 border-[#FFD15C]/60 p-4 text-sm text-[#FFE08A] font-bold">
                    🏦 <strong>Banker-Only Mode:</strong> Only the Banker can send your{' '}
                    {formatCurrency(gameState.rules.passGoAmount)} Pass GO salary and Bank card
                    payouts. Let the Banker know when you pass GO!
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="text-xs sm:text-sm text-[#D7EBE2] font-medium">
                      Requests are sent to the Banker Portal for 1-tap verification:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={myPendingPayouts.some((r) => r.kind === 'pass_go')}
                        onClick={() =>
                          onDispatch({ type: 'REQUEST_PASS_GO', playerId: player.id })
                        }
                        className="py-3.5 px-4 rounded-2xl bg-emerald-400 text-[#0B1712] font-extrabold text-sm hover:bg-emerald-300 disabled:opacity-45 shadow"
                      >
                        {myPendingPayouts.some((r) => r.kind === 'pass_go')
                          ? '⏳ Pass GO Pending…'
                          : `Request Pass GO (+${formatCurrency(gameState.rules.passGoAmount)})`}
                      </button>

                      {gameState.rules.landOnGoDouble && (
                        <button
                          type="button"
                          disabled={myPendingPayouts.some((r) => r.kind === 'land_go')}
                          onClick={() =>
                            onDispatch({
                              type: 'REQUEST_PASS_GO',
                              playerId: player.id,
                              landedExact: true,
                            })
                          }
                          className="py-3.5 px-4 rounded-2xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-sm disabled:opacity-45 shadow"
                        >
                          {myPendingPayouts.some((r) => r.kind === 'land_go')
                            ? '⏳ Land on GO Pending…'
                            : `Request Land on GO (+${formatCurrency(gameState.rules.passGoAmount * 2)})`}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={gameState.freeParkingPot <= 0 || myPendingFp.length > 0}
                        onClick={() =>
                          onDispatch({ type: 'REQUEST_FREE_PARKING', playerId: player.id })
                        }
                        className="py-3.5 px-4 rounded-2xl bg-amber-400 text-[#0B1712] font-extrabold text-sm disabled:opacity-35 shadow"
                      >
                        {myPendingFp.length > 0
                          ? '⏳ Free Parking Pending…'
                          : `Request Free Parking (${formatCurrency(gameState.freeParkingPot)})`}
                      </button>
                    </div>
                  </div>
                )}

                {gameState.rules.passGoPlayerMode === 'banker_only' &&
                  gameState.freeParkingPot > 0 && (
                    <button
                      type="button"
                      disabled={myPendingFp.length > 0}
                      onClick={() =>
                        onDispatch({ type: 'REQUEST_FREE_PARKING', playerId: player.id })
                      }
                      className="w-full py-3.5 rounded-2xl bg-amber-400 text-[#0B1712] font-extrabold text-sm disabled:opacity-40 shadow"
                    >
                      {myPendingFp.length > 0
                        ? '⏳ Free Parking Claim Pending Banker Approval…'
                        : `Request Free Parking Vault (${formatCurrency(gameState.freeParkingPot)})`}
                    </button>
                  )}

                {/* Community Chest / Chance Payout Requests + Birthday */}
                <div className="space-y-2">
                  <div className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#D7EBE2]">
                    {gameState.rules.passGoPlayerMode === 'banker_only'
                      ? 'Player-to-Player Card Sweep'
                      : 'Request Chance / Community Chest Payout (Banker Approves)'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onDispatch({
                          type: 'MULTI_PLAYER_CARD',
                          playerId: player.id,
                          direction: 'collect_from_each',
                          amountPerPlayer: 10,
                          reason: 'Community Chest: It is your birthday',
                        })
                      }
                      className="p-3 rounded-xl bg-[#0B1712] border-2 border-white/15 text-left text-sm hover:border-emerald-400"
                    >
                      <div className="font-bold text-white truncate">It&apos;s Your Birthday</div>
                      <div className="font-currency font-extrabold text-emerald-400">
                        +$10 × {opponents.length} players
                      </div>
                    </button>
                    {gameState.rules.passGoPlayerMode !== 'banker_only' &&
                      BANK_PAYOUT_PRESETS.slice(0, 5).map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() =>
                            onDispatch({
                              type: 'REQUEST_BANK_PAYOUT',
                              playerId: player.id,
                              amount: p.amount,
                              reason: p.reason,
                            })
                          }
                          className="p-3 rounded-xl bg-[#0B1712] border-2 border-white/15 text-left text-sm hover:border-emerald-400"
                        >
                          <div className="font-bold text-white truncate">{p.label}</div>
                          <div className="font-currency font-extrabold text-emerald-400">
                            Request +{formatCurrency(p.amount)}
                          </div>
                        </button>
                      ))}
                  </div>
                </div>

                {/* Custom Bank Payout Request */}
                {gameState.rules.passGoPlayerMode !== 'banker_only' && (
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      value={customBankClaimAmount}
                      onChange={(e) => setCustomBankClaimAmount(e.target.value)}
                      placeholder="$ Amount"
                      className="w-28 rounded-xl bg-[#0B1712] border-2 border-white/20 px-3 py-2.5 font-currency font-bold text-sm text-white"
                    />
                    <input
                      type="text"
                      value={customBankClaimReason}
                      onChange={(e) => setCustomBankClaimReason(e.target.value)}
                      placeholder="Card description"
                      className="flex-1 rounded-xl bg-[#0B1712] border-2 border-white/20 px-3 py-2.5 text-sm text-white"
                    />
                    <button
                      type="button"
                      disabled={!Number(customBankClaimAmount)}
                      onClick={() => {
                        const res = onDispatch({
                          type: 'REQUEST_BANK_PAYOUT',
                          playerId: player.id,
                          amount: Number(customBankClaimAmount),
                          reason: customBankClaimReason || 'Card payout',
                        });
                        if (res.ok) {
                          setCustomBankClaimAmount('');
                          setCustomBankClaimReason('');
                        }
                      }}
                      className="px-4 py-2.5 rounded-xl bg-emerald-400 text-[#0B1712] font-extrabold text-sm disabled:opacity-40"
                    >
                      Request
                    </button>
                  </div>
                )}

                <div className="pt-2 border-t border-white/15">
                  <button
                    type="button"
                    onClick={() => setActivePanel('bankruptcy')}
                    className="w-full py-2.5 rounded-xl bg-rose-500/15 border-2 border-rose-400/50 text-rose-200 text-sm font-extrabold flex items-center justify-center gap-2"
                  >
                    <Skull className="w-4 h-4" />
                    Insolvent? Open Bankruptcy Options
                  </button>
                </div>
              </div>
            )}

            {/* PANEL E: BANKRUPTCY DECLARATION */}
            {activePanel === 'bankruptcy' && (
              <div className="rounded-3xl bg-rose-950/75 border-2 border-rose-400 p-5 space-y-3.5">
                <div className="flex items-center gap-2 text-rose-200 font-display text-base font-extrabold">
                  <Skull className="w-5 h-5" />
                  <span>Declare Bankruptcy</span>
                </div>
                <p className="text-sm text-white">
                  Tip: You can raise up to{' '}
                  <strong className="font-currency text-[#FFD15C] font-extrabold">
                    {formatCurrency(maxLiquid)}
                  </strong>{' '}
                  by selling houses/hotels and mortgaging deeds before declaring bankruptcy!
                </p>
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-rose-200 mb-1.5">
                    Who Bankrupted You? (Creditor)
                  </label>
                  <select
                    value={bankruptCreditor}
                    onChange={(e) => setBankruptCreditor(e.target.value)}
                    className="w-full rounded-xl bg-[#0B1712] border-2 border-rose-400/60 px-3.5 py-3 text-sm font-bold text-white"
                  >
                    <option value="bank">
                      The Bank (Taxes / Fines — Deeds return to Bank unmortgaged)
                    </option>
                    {opponents.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} (Transfers all cash, 50% building value &amp; deeds)
                      </option>
                    ))}
                  </select>
                </div>
                {bankruptCreditor !== 'bank' && myDeeds.some((p) => p.mortgaged) && (
                  <div>
                    <label className="block text-xs sm:text-sm font-bold text-rose-200 mb-1.5">
                      Creditor Mortgage Fee Mode
                    </label>
                    <select
                      value={bankruptMortMode}
                      onChange={(e) => setBankruptMortMode(e.target.value as MortgageTransferMode)}
                      className="w-full rounded-xl bg-[#0B1712] border-2 border-white/25 px-3.5 py-2.5 text-sm font-semibold text-white"
                    >
                      <option value="pay_10_percent">Creditor pays 10% fee now</option>
                      <option value="unmortgage_now">Creditor unmortgages immediately (110%)</option>
                      <option value="waive_fee">Waive 10% fee (House rule)</option>
                    </select>
                  </div>
                )}
                {!confirmBankrupt ? (
                  <button
                    type="button"
                    onClick={() => setConfirmBankrupt(true)}
                    className="w-full py-3.5 rounded-2xl bg-rose-600 text-white font-extrabold text-sm shadow"
                  >
                    Declare Bankruptcy…
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onDispatch({
                          type: 'DECLARE_BANKRUPTCY',
                          playerId: player.id,
                          creditor: bankruptCreditor,
                          creditorMortgageMode: bankruptMortMode,
                        });
                        setConfirmBankrupt(false);
                      }}
                      className="py-3 rounded-xl bg-rose-500 text-white font-extrabold text-sm"
                    >
                      Confirm Eliminate Me
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBankrupt(false)}
                      className="py-3 rounded-xl bg-white/15 text-sm font-extrabold text-white"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 2: MY TITLE DEEDS (GROUPED BY COLOR SET, BUILD & MORTGAGE)      */}
        {/* =================================================================== */}
        {bottomTab === 'deeds' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-sm text-[#D7EBE2] font-semibold px-1">
              <span>
                Bank Supply:{' '}
                <strong className="font-currency text-white">{gameState.bankHouses}</strong> Houses •{' '}
                <strong className="font-currency text-white">{gameState.bankHotels}</strong> Hotels
              </span>
              <span className="font-currency text-[#FFD15C]">
                Max Liquid: {formatCurrency(maxLiquid)}
              </span>
            </div>

            {myJailCards.length > 0 && (
              <div className="space-y-2.5">
                {myJailCards.map((card) => (
                  <div
                    key={card.id}
                    className="vault-card-gold rounded-2xl p-4 flex items-center justify-between"
                  >
                    <span className="text-sm font-extrabold text-[#FFE08A]">🎟️ {card.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onDispatch({
                          type: 'USE_JAIL_CARD',
                          playerId: player.id,
                          cardId: card.id,
                        })
                      }
                      className="px-3.5 py-2 rounded-xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-sm"
                    >
                      Use Card
                    </button>
                  </div>
                ))}
              </div>
            )}

            {myDeeds.length === 0 ? (
              <div className="vault-card rounded-3xl p-8 text-center space-y-2.5">
                <Home className="w-9 h-9 text-[#FFD15C] mx-auto" />
                <p className="text-lg font-extrabold">No Title Deeds Yet</p>
                <p className="text-sm text-[#D7EBE2]">
                  Properties issued by the Banker, won at auction, or bought on your turn appear
                  here grouped by color set.
                </p>
              </div>
            ) : (
              GROUP_ORDER.map((group) => {
                const ownedInGroup = PROPERTIES_BY_GROUP[group].filter(
                  (d) => gameState.properties[d.id]?.ownerId === player.id,
                );
                if (ownedInGroup.length === 0) return null;
                const meta = GROUP_META[group];
                return (
                  <div key={group} className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-2">
                        <span
                          className="w-4 h-4 rounded-sm border border-white/40"
                          style={{ backgroundColor: meta.colorHex }}
                        />
                        {meta.label} ({ownedInGroup.length}/{meta.count})
                      </span>
                    </div>
                    <div className="space-y-3">
                      {ownedInGroup.map((d) => (
                        <DeedCard
                          key={d.id}
                          propertyId={d.id}
                          gameState={gameState}
                          viewerPlayerId={player.id}
                          allowManage={!player.isBankrupt}
                          onDispatch={(act) => void onDispatch(act)}
                        />
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 3: PLAYERS, CASH, OWNED PROPERTIES & HOUSES/HOTELS              */}
        {/* =================================================================== */}
        {bottomTab === 'board' && (
          <TableEmpiresView
            key={focusedEmpirePlayerId ?? 'all'}
            gameState={gameState}
            viewerPlayerId={player.id}
            focusedPlayerId={focusedEmpirePlayerId}
            onQuickPayRent={(propId) => {
              setSelectedLandlordId('all');
              setSelectedRentPropId(propId);
              setActivePanel('pay_rent');
              setBottomTab('wallet');
            }}
            onDispatch={(act) => void onDispatch(act)}
          />
        )}

        {/* =================================================================== */}
        {/* TAB 4: LIVE LEDGER                                                  */}
        {/* =================================================================== */}
        {bottomTab === 'ledger' && <LedgerFeed entries={gameState.ledger} />}
      </div>

      {/* High-Visibility Bottom Mobile Navigation Bar */}
      {!embeddedInBanker ? (
        <nav className="fixed bottom-0 inset-x-0 z-40 bg-[#0B1712]/95 backdrop-blur-md border-t-2 border-[#FFD15C]/40 shadow-2xl">
          <div className="max-w-xl mx-auto grid grid-cols-4 py-2 px-2 gap-1">
            <NavBtn
              active={bottomTab === 'wallet'}
              onClick={() => setBottomTab('wallet')}
              icon={<Banknote className="w-6 h-6" />}
              label="Pay & Act"
            />
            <NavBtn
              active={bottomTab === 'deeds'}
              onClick={() => setBottomTab('deeds')}
              icon={<Home className="w-6 h-6" />}
              label={`My Deeds (${myDeeds.length})`}
            />
            <NavBtn
              active={bottomTab === 'board'}
              onClick={() => {
                setFocusedEmpirePlayerId(null);
                setBottomTab('board');
              }}
              icon={<Users className="w-6 h-6" />}
              label="Players"
            />
            <NavBtn
              active={bottomTab === 'ledger'}
              onClick={() => setBottomTab('ledger')}
              icon={<ReceiptText className="w-6 h-6" />}
              label="Ledger"
            />
          </div>
        </nav>
      ) : (
        <div className="max-w-xl mx-auto px-3.5 pt-5">
          <div className="grid grid-cols-4 gap-2 rounded-2xl bg-[#0B1712] p-1.5 border-2 border-white/20">
            {(['wallet', 'deeds', 'board', 'ledger'] as BottomTab[]).map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => {
                  if (tb === 'board') setFocusedEmpirePlayerId(null);
                  setBottomTab(tb);
                }}
                className={`py-2.5 rounded-xl text-sm font-extrabold capitalize transition ${
                  bottomTab === tb
                    ? 'bg-[#FFD15C] text-[#0B1712] shadow'
                    : 'text-[#D7EBE2] hover:text-white'
                }`}
              >
                {tb === 'deeds'
                  ? `Deeds (${myDeeds.length})`
                  : tb === 'board'
                    ? 'Players'
                    : tb}
              </button>
            ))}
          </div>
        </div>
      )}

      {showTradeModal && (
        <TradeBuilderModal
          gameState={gameState}
          defaultFromPlayerId={player.id}
          onDispatch={onDispatch}
          onClose={() => setShowTradeModal(false)}
        />
      )}

      {showQrModal && (
        <QrShareModal
          roomCode={gameState.roomCode}
          players={gameState.players}
          initialSelectedPlayerId={player.id}
          onClose={() => setShowQrModal(false)}
        />
      )}
    </div>
  );
};

const ActionTile: React.FC<{
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
}> = ({ active, onClick, icon, title, subtitle }) => (
  <button
    type="button"
    onClick={onClick}
    className={`p-4 rounded-2xl border-2 text-left transition flex items-start gap-3.5 shadow-lg ${
      active
        ? 'bg-[#213F33] border-[#FFD15C] shadow-[#FFD15C]/15'
        : 'bg-[#162C23] border-white/20 hover:border-[#FFD15C]/70'
    }`}
  >
    <div className="p-2.5 rounded-xl bg-[#0B1712] border border-white/15 shrink-0">{icon}</div>
    <div className="min-w-0">
      <div className="font-extrabold text-base text-white truncate">{title}</div>
      <div className="text-xs sm:text-sm text-[#D7EBE2] font-medium truncate">{subtitle}</div>
    </div>
  </button>
);

const NavBtn: React.FC<{
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}> = ({ active, onClick, icon, label }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-xs font-extrabold transition ${
      active ? 'bg-[#FFD15C]/20 text-[#FFD15C]' : 'text-[#D7EBE2] hover:text-white'
    }`}
  >
    {icon}
    <span className="mt-0.5 truncate max-w-full px-1">{label}</span>
  </button>
);
