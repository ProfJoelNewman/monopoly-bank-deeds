import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  Building2,
  CarFront,
  Coins,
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
      <div className="min-h-screen bg-[#0D1311] text-[#F5F7F6] flex flex-col items-center justify-center p-6 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#141D1A] border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37] animate-pulse">
          <Wifi className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold">Connecting to Room {roomCode}…</h1>
          <p className="text-xs text-[#98ABA4] max-w-xs mx-auto">
            Linking to the Banker&apos;s Vault via PeerJS WebRTC &amp; Cloud WSS. Make sure the
            Banker Portal for Room <strong className="text-[#D4AF37]">{roomCode}</strong> is open.
          </p>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="px-4 py-2.5 rounded-xl bg-[#141D1A] border border-white/15 text-xs font-semibold text-[#C9D6D1] hover:text-white"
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
      <div className="min-h-screen bg-[#0D1311] text-[#F5F7F6] px-4 py-8">
        <div className="max-w-md mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] uppercase tracking-widest text-[#D4AF37] font-bold">
                Room {gameState.roomCode}
              </span>
              <h1 className="font-display text-2xl font-bold">Claim Your Wallet</h1>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="p-2 rounded-xl bg-[#141D1A] border border-white/10 text-[#98ABA4]"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {gameState.players.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs uppercase tracking-wider text-[#98ABA4]">
                Tap Your Seat at the Table
              </div>
              {gameState.players.map((p) => {
                const tok = PLAYER_TOKENS.find((t) => t.id === p.token);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onClaimSeat?.(p.id, true)}
                    className="w-full p-4 rounded-2xl bg-[#141D1A] border border-white/10 hover:border-[#D4AF37] flex items-center justify-between text-left transition"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{tok?.emoji ?? '🎩'}</span>
                      <div>
                        <div className="font-bold text-sm text-[#F5F7F6]">{p.name}</div>
                        <div className="text-[11px] text-[#98ABA4]">
                          {p.isBankrupt
                            ? 'Bankrupt'
                            : p.isProxy
                              ? 'Proxy Seat — Tap to Claim on Phone'
                              : 'Tap to Open Wallet'}
                        </div>
                      </div>
                    </div>
                    <span className="font-currency font-bold text-sm text-[#D4AF37]">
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
              className="rounded-2xl bg-[#141D1A] border border-[#D4AF37]/35 p-4 space-y-3.5"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                + Join Table as New Player
              </div>
              <input
                type="text"
                value={newPlayerName}
                onChange={(e) => setNewPlayerName(e.target.value)}
                placeholder="Your Name (e.g. Danielle)"
                className="w-full rounded-xl bg-[#0D1311] border border-white/15 px-3.5 py-2.5 text-sm text-[#F5F7F6]"
              />
              <div>
                <div className="text-[11px] text-[#98ABA4] mb-1.5">Choose Token</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {PLAYER_TOKENS.map((t) => {
                    const taken = gameState.players.some((p) => p.token === t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={taken}
                        onClick={() => setNewPlayerToken(t.id)}
                        className={`py-2 px-1 rounded-xl border text-center text-xs transition ${
                          newPlayerToken === t.id
                            ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5F7F6]'
                            : 'bg-[#0D1311] border-white/10 text-[#98ABA4]'
                        } disabled:opacity-30`}
                      >
                        <div className="text-lg">{t.emoji}</div>
                        <div className="text-[10px] truncate">{t.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="submit"
                disabled={!newPlayerName.trim()}
                className="w-full py-3 rounded-xl bg-[#D4AF37] text-[#0D1311] font-bold text-sm hover:bg-[#F3D678] disabled:opacity-40"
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
    <div className={embeddedInBanker ? 'pb-8' : 'min-h-screen bg-[#0D1311] text-[#F5F7F6] pb-24'}>
      <div className="max-w-lg mx-auto px-3.5 pt-3.5 space-y-4">
        {/* Wallet Hero Card */}
        <div className="rounded-2xl bg-gradient-to-br from-[#16231F] to-[#111916] border border-[#D4AF37]/45 p-4 shadow-xl space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-2xl shrink-0">{tokenMeta.emoji}</span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-bold text-base text-[#F5F7F6] truncate">{player.name}</h2>
                  {player.isProxy && (
                    <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                      PROXY
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-[#98ABA4]">
                  <span
                    className={`w-2 h-2 rounded-full ${isSynced ? 'bg-emerald-400' : 'bg-amber-400'}`}
                  />
                  <span>Room {gameState.roomCode}</span>
                  <span>•</span>
                  <span>{myDeeds.length} Deeds</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setPeekHidden((v) => !v)}
                className="p-2 rounded-xl bg-[#0D1311]/70 border border-white/10 text-[#98ABA4] hover:text-white"
                title="Peek Guard (hide balance)"
                aria-label="Toggle balance privacy"
              >
                {peekHidden ? <EyeOff className="w-4 h-4 text-[#D4AF37]" /> : <Eye className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="p-2 rounded-xl bg-[#0D1311]/70 border border-white/10 text-[#D4AF37] hover:bg-[#D4AF37]/15"
                title="Room QR & Share Link"
                aria-label="Show Room QR"
              >
                <QrCode className="w-4 h-4" />
              </button>
              {!embeddedInBanker && onSwitchSeat && (
                <button
                  type="button"
                  onClick={onSwitchSeat}
                  className="px-2.5 py-1.5 rounded-xl bg-[#0D1311]/70 border border-white/10 text-[11px] text-[#98ABA4] hover:text-white"
                >
                  Switch
                </button>
              )}
            </div>
          </div>

          {/* Big Tabular Cash Display */}
          <div className="flex items-end justify-between pt-1">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#98ABA4]">
                Available Cash
              </div>
              <div className="font-currency text-3xl sm:text-4xl font-extrabold text-[#F5F7F6] tracking-tight">
                {peekHidden ? '$••••' : formatCurrency(player.cash)}
              </div>
            </div>
            <div className="text-right space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-xs">
                <CarFront className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-[#C9D6D1]">Free Parking:</span>
                <strong className="font-currency text-amber-300">
                  {formatCurrency(gameState.freeParkingPot)}
                </strong>
              </div>
              <div className="text-[11px] text-[#98ABA4] font-currency">
                Net Worth: {peekHidden ? '$••••' : formatCurrency(netWorth)}
              </div>
            </div>
          </div>

          {player.isBankrupt && (
            <div className="rounded-xl bg-rose-950/90 border border-rose-500/50 px-3 py-2 text-xs font-bold text-rose-200 text-center">
              💥 ELIMINATED (BANKRUPT) — Spectating Live Table
            </div>
          )}
        </div>

        {/* Urgent Live Banners: Auction, Rent Bills, Incoming Trades, Cash Shortfall */}
        {gameState.activeAuction && !player.isBankrupt && (
          <div className="rounded-2xl bg-purple-950/60 border border-purple-400/50 p-4 space-y-2.5 shadow-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-purple-200 text-xs font-bold uppercase tracking-wider">
                <Gavel className="w-4 h-4 text-[#D4AF37]" />
                <span>Live Auction!</span>
              </div>
              <span className="font-currency text-xs text-[#D4AF37]">
                List {formatCurrency(PROPERTY_BY_ID[gameState.activeAuction.propertyId]?.price ?? 0)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm">
                {PROPERTY_BY_ID[gameState.activeAuction.propertyId]?.name}
              </span>
              <span className="font-currency text-sm font-bold text-emerald-300">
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
                    className="py-2 rounded-xl bg-[#D4AF37] text-[#0D1311] font-currency font-bold text-xs hover:bg-[#F3D678] disabled:opacity-35"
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
                className="flex-1 rounded-xl bg-[#0D1311] border border-white/15 px-3 py-1.5 font-currency text-xs"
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
                className="px-3.5 py-1.5 rounded-xl bg-purple-400 text-[#0D1311] font-bold text-xs"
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
              className="rounded-2xl bg-amber-950/60 border border-amber-400/50 p-3.5 flex items-center justify-between gap-3"
            >
              <div className="text-xs space-y-0.5">
                <div className="font-bold text-amber-300">
                  Rent Bill from {landlord?.name}: {formatCurrency(bill.amount)}
                </div>
                <div className="text-[#C9D6D1]">
                  {prop?.name} ({bill.note})
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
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
                  className="px-3 py-2 rounded-xl bg-emerald-500 text-[#0D1311] font-bold text-xs"
                >
                  Pay {formatCurrency(bill.amount)}
                </button>
                <button
                  type="button"
                  onClick={() => onDispatch({ type: 'DISMISS_RENT_REQUEST', requestId: bill.id })}
                  className="px-2.5 py-2 rounded-xl bg-white/10 text-xs text-[#C9D6D1]"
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
          <div className="rounded-2xl bg-rose-950/70 border border-rose-400/50 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-rose-200">
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                <span>Short by {formatCurrency(lastShortfall)} Cash!</span>
              </div>
              <button
                type="button"
                onClick={onClearShortfall}
                className="text-rose-300 hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="text-[#E5ECE9]">
              Your maximum liquidatable value (cash + 50% buildings + mortgages) is{' '}
              <strong className="font-currency text-[#F3D678]">{formatCurrency(maxLiquid)}</strong>.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setBottomTab('deeds');
                  onClearShortfall?.();
                }}
                className="flex-1 py-2 rounded-xl bg-[#D4AF37] text-[#0D1311] font-bold"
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
                className="py-2 px-3 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold"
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
            {/* Big Thumb-Friendly 2x3 Action Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              <ActionTile
                active={activePanel === 'pay_rent'}
                onClick={() => setActivePanel('pay_rent')}
                icon={<HandCoins className="w-5 h-5 text-[#D4AF37]" />}
                title="Pay Rent"
                subtitle="Auto-calculated deeds"
              />
              <ActionTile
                active={activePanel === 'pay_tax_fp'}
                onClick={() => setActivePanel('pay_tax_fp')}
                icon={<Landmark className="w-5 h-5 text-rose-400" />}
                title="Pay Bank / Tax"
                subtitle={`To ${gameState.rules.freeParkingMode === 'jackpot' ? 'Free Parking' : 'Bank'}`}
              />
              <ActionTile
                active={activePanel === 'send_cash'}
                onClick={() => setActivePanel('send_cash')}
                icon={<Send className="w-5 h-5 text-sky-400" />}
                title="Send Cash"
                subtitle="Direct P2P transfer"
              />
              <ActionTile
                active={false}
                onClick={() => setShowTradeModal(true)}
                icon={<ArrowLeftRight className="w-5 h-5 text-indigo-400" />}
                title="Trade"
                subtitle="Cash + Deeds + Cards"
              />
              <ActionTile
                active={false}
                onClick={() => setBottomTab('deeds')}
                icon={<Building2 className="w-5 h-5 text-emerald-400" />}
                title="Manage Properties"
                subtitle="Build & Mortgage"
              />
              <ActionTile
                active={activePanel === 'collect_go_buy'}
                onClick={() => setActivePanel('collect_go_buy')}
                icon={<Sparkles className="w-5 h-5 text-amber-300" />}
                title="GO / Buy / Pot"
                subtitle="Pass GO & Free Parking"
              />
            </div>

            {/* PANEL A: SMART PAY RENT & REQUEST RENT */}
            {activePanel === 'pay_rent' && (
              <div className="rounded-2xl bg-[#141D1A] border border-white/10 p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[#D4AF37]">
                    Smart Rent Terminal
                  </h3>
                  <div className="inline-flex rounded-lg bg-[#0D1311] p-0.5 border border-white/10 text-xs">
                    <button
                      type="button"
                      onClick={() => setRentMode('pay')}
                      className={`px-2.5 py-1 rounded-md font-semibold ${
                        rentMode === 'pay' ? 'bg-[#D4AF37] text-[#0D1311]' : 'text-[#98ABA4]'
                      }`}
                    >
                      Pay Rent
                    </button>
                    <button
                      type="button"
                      onClick={() => setRentMode('request')}
                      className={`px-2.5 py-1 rounded-md font-semibold ${
                        rentMode === 'request' ? 'bg-[#D4AF37] text-[#0D1311]' : 'text-[#98ABA4]'
                      }`}
                    >
                      Bill Tenant
                    </button>
                  </div>
                </div>

                {rentMode === 'pay' ? (
                  opponentProperties.length === 0 ? (
                    <p className="text-xs text-[#98ABA4] py-2">
                      No opponents own any properties yet. Use <strong>Send Cash</strong> for custom
                      transfers.
                    </p>
                  ) : (
                    <>
                      {/* Filter by Landlord */}
                      <div className="flex gap-1.5 overflow-x-auto pb-1">
                        <button
                          type="button"
                          onClick={() => setSelectedLandlordId('all')}
                          className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                            selectedLandlordId === 'all'
                              ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5F7F6]'
                              : 'bg-[#0D1311] border-white/10 text-[#98ABA4]'
                          }`}
                        >
                          All Opponents
                        </button>
                        {opponents.map((opp) => (
                          <button
                            key={opp.id}
                            type="button"
                            onClick={() => setSelectedLandlordId(opp.id)}
                            className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                              selectedLandlordId === opp.id
                                ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5F7F6]'
                                : 'bg-[#0D1311] border-white/10 text-[#98ABA4]'
                            }`}
                          >
                            {opp.name}
                          </button>
                        ))}
                      </div>

                      {/* Select Property */}
                      <div>
                        <label className="block text-[11px] text-[#98ABA4] mb-1">
                          Property You Landed On
                        </label>
                        <select
                          value={effectiveRentPropId}
                          onChange={(e) => {
                            setSelectedRentPropId(e.target.value);
                            setChanceMultiplier(false);
                          }}
                          className="w-full rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2.5 text-sm text-[#F5F7F6]"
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
                          <label className="block text-[11px] text-[#98ABA4] mb-1">
                            Dice Roll Thrown (2–12)
                          </label>
                          <div className="grid grid-cols-6 gap-1.5">
                            {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((roll) => (
                              <button
                                key={roll}
                                type="button"
                                onClick={() => setUtilityDice(roll)}
                                className={`py-1.5 rounded-lg font-currency text-xs font-bold border ${
                                  utilityDice === roll
                                    ? 'bg-[#D4AF37] text-[#0D1311] border-[#D4AF37]'
                                    : 'bg-[#0D1311] border-white/10 text-[#C9D6D1]'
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
                          <label className="flex items-center gap-2 text-xs text-[#C9D6D1] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={chanceMultiplier}
                              onChange={(e) => setChanceMultiplier(e.target.checked)}
                              className="accent-[#D4AF37]"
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
                        <div className="rounded-xl bg-[#0D1311] border border-[#D4AF37]/30 p-3.5 flex items-center justify-between">
                          <div>
                            <div className="text-xs font-bold text-[#F5F7F6]">
                              To {rentLandlord?.name}
                            </div>
                            <div className="text-[11px] text-[#98ABA4]">{rentPreview.breakdown}</div>
                          </div>
                          <div className="font-currency text-2xl font-extrabold text-[#D4AF37]">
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
                        className="w-full py-3.5 rounded-xl bg-[#D4AF37] text-[#0D1311] font-bold text-sm hover:bg-[#F3D678] transition"
                      >
                        {rentPreview?.isMortgaged
                          ? 'Log $0 Mortgaged Landing'
                          : `Pay ${formatCurrency(rentPreview?.amount ?? 0)} Rent to ${rentLandlord?.name ?? ''}`}
                      </button>
                    </>
                  )
                ) : myUnmortgagedProps.length === 0 ? (
                  <p className="text-xs text-[#98ABA4]">
                    You have no unmortgaged properties to bill rent on yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] text-[#98ABA4] mb-1">Tenant Player</label>
                      <select
                        value={effectiveReqTenantId}
                        onChange={(e) => setRequestTenantId(e.target.value)}
                        className="w-full rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2 text-sm"
                      >
                        {opponents.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} ({formatCurrency(o.cash)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#98ABA4] mb-1">Your Property</label>
                      <select
                        value={effectiveReqPropId}
                        onChange={(e) => setSelectedRentPropId(e.target.value)}
                        className="w-full rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2 text-sm"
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
                      className="w-full py-3 rounded-xl bg-emerald-500 text-[#0D1311] font-bold text-sm"
                    >
                      Send {formatCurrency(reqRentPreview?.amount ?? 0)} Rent Bill
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* PANEL B: PAY BANK / TAX / FREE PARKING / STREET REPAIRS */}
            {activePanel === 'pay_tax_fp' && (
              <div className="rounded-2xl bg-[#141D1A] border border-white/10 p-4 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="font-display text-sm font-bold text-rose-300">
                    Taxes, Fines &amp; Repairs
                  </h3>
                  <select
                    value={taxDestOverride}
                    onChange={(e) =>
                      setTaxDestOverride(e.target.value as 'auto' | 'bank' | 'free_parking')
                    }
                    className="rounded-lg bg-[#0D1311] border border-white/15 px-2.5 py-1 text-[11px] text-[#D4AF37]"
                  >
                    <option value="auto">
                      Auto Rule → {gameState.rules.freeParkingMode === 'jackpot' ? 'Free Parking' : 'Bank'}
                    </option>
                    <option value="free_parking">Route to Free Parking Pot</option>
                    <option value="bank">Route Directly to Bank</option>
                  </select>
                </div>

                {/* Quick Tax & Fine Buttons */}
                <div className="grid grid-cols-2 gap-2">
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
                      className="p-2.5 rounded-xl bg-[#0D1311] border border-white/10 hover:border-rose-400/50 text-left transition"
                    >
                      <div className="text-xs font-semibold text-[#F5F7F6] truncate">
                        {preset.label}
                      </div>
                      <div className="text-[11px] font-currency text-rose-300">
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
                    className="p-2.5 rounded-xl bg-[#0D1311] border border-white/10 hover:border-rose-400/50 text-left"
                  >
                    <div className="text-xs font-semibold text-[#F5F7F6]">10% Income Tax</div>
                    <div className="text-[11px] font-currency text-rose-300">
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
                    className="p-2.5 rounded-xl bg-[#0D1311] border border-white/10 hover:border-rose-400/50 text-left"
                  >
                    <div className="text-xs font-semibold text-[#F5F7F6]">Chairman of Board</div>
                    <div className="text-[11px] font-currency text-rose-300">
                      -$50 × {opponents.length} players ({formatCurrency(50 * opponents.length)})
                    </div>
                  </button>
                </div>

                {/* Street Repairs Auto-Calculator */}
                <div className="rounded-xl bg-[#0D1311] border border-white/10 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#D4AF37]">
                      Street Repairs Calculator ({myHouses}H, {myHotels} Hotel)
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setRepairPerHouse('25');
                          setRepairPerHotel('100');
                        }}
                        className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-semibold"
                      >
                        Chance $25/$100
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRepairPerHouse('40');
                          setRepairPerHotel('115');
                        }}
                        className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-semibold"
                      >
                        Chest $40/$115
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-[#98ABA4]">$ / House</label>
                      <input
                        type="number"
                        min={0}
                        value={repairPerHouse}
                        onChange={(e) => setRepairPerHouse(e.target.value)}
                        className="w-full rounded-lg bg-[#141D1A] border border-white/10 px-2.5 py-1.5 font-currency text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[#98ABA4]">$ / Hotel</label>
                      <input
                        type="number"
                        min={0}
                        value={repairPerHotel}
                        onChange={(e) => setRepairPerHotel(e.target.value)}
                        className="w-full rounded-lg bg-[#141D1A] border border-white/10 px-2.5 py-1.5 font-currency text-xs"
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
                    className="w-full py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold text-xs hover:bg-rose-500/30"
                  >
                    Pay Auto-Calculated Repairs: {formatCurrency(repairsCalc.total)}
                  </button>
                </div>

                {/* Custom Payment to Bank or Free Parking */}
                <div className="space-y-2 pt-1 border-t border-white/10">
                  <div className="text-xs font-semibold text-[#C9D6D1]">
                    Custom Payment to {defaultFineDest}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      value={customTaxAmount}
                      onChange={(e) => setCustomTaxAmount(e.target.value)}
                      placeholder="$ Amount"
                      className="w-28 rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2 font-currency text-xs"
                    />
                    <input
                      type="text"
                      value={customTaxReason}
                      onChange={(e) => setCustomTaxReason(e.target.value)}
                      placeholder="Reason (e.g. Speeding $15)"
                      className="flex-1 rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2 text-xs"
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
                    className="w-full py-2.5 rounded-xl bg-rose-500 text-white font-bold text-xs disabled:opacity-40"
                  >
                    Pay {customTaxAmount ? formatCurrency(Number(customTaxAmount)) : ''} to{' '}
                    {defaultFineDest}
                  </button>
                </div>
              </div>
            )}

            {/* PANEL C: DIRECT CASH TRANSFER */}
            {activePanel === 'send_cash' && (
              <div className="rounded-2xl bg-[#141D1A] border border-white/10 p-4 space-y-3">
                <h3 className="font-display text-sm font-bold text-sky-300">
                  Send Cash to Another Player
                </h3>
                <div>
                  <label className="block text-[11px] text-[#98ABA4] mb-1">Recipient</label>
                  <select
                    value={effectiveRecipientId}
                    onChange={(e) => setCashRecipientId(e.target.value)}
                    className="w-full rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2.5 text-sm"
                  >
                    {opponents.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({formatCurrency(o.cash)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    max={player.cash}
                    value={cashSendAmount}
                    onChange={(e) => setCashSendAmount(e.target.value)}
                    placeholder="Amount ($)"
                    className="rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2.5 font-currency text-sm"
                  />
                  <input
                    type="text"
                    value={cashSendMemo}
                    onChange={(e) => setCashSendMemo(e.target.value)}
                    placeholder="Optional memo"
                    className="rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2.5 text-xs"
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
                  className="w-full py-3 rounded-xl bg-sky-400 text-[#0D1311] font-bold text-sm disabled:opacity-40"
                >
                  Send {cashSendAmount ? formatCurrency(Number(cashSendAmount)) : 'Cash'}
                </button>
              </div>
            )}

            {/* PANEL D: PASS GO / COLLECT WINNINGS / FREE PARKING / BUY PROPERTY / BANKRUPTCY */}
            {activePanel === 'collect_go_buy' && (
              <div className="rounded-2xl bg-[#141D1A] border border-white/10 p-4 space-y-4">
                <h3 className="font-display text-sm font-bold text-emerald-400">
                  Pass GO, Winnings, Free Parking &amp; Buy Deeds
                </h3>

                {/* Pass GO + Claim Free Parking */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onDispatch({ type: 'PASS_GO', playerId: player.id })}
                    className="py-3 px-3 rounded-xl bg-emerald-500 text-[#0D1311] font-bold text-xs hover:bg-emerald-400"
                  >
                    Pass GO (+{formatCurrency(gameState.rules.passGoAmount)})
                  </button>

                  {gameState.rules.landOnGoDouble ? (
                    <button
                      type="button"
                      onClick={() =>
                        onDispatch({ type: 'PASS_GO', playerId: player.id, landedExact: true })
                      }
                      className="py-3 px-3 rounded-xl bg-[#D4AF37] text-[#0D1311] font-bold text-xs"
                    >
                      Land on GO (+{formatCurrency(gameState.rules.passGoAmount * 2)})
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={gameState.freeParkingPot <= 0}
                      onClick={() =>
                        onDispatch({ type: 'REQUEST_FREE_PARKING', playerId: player.id })
                      }
                      className="py-3 px-3 rounded-xl bg-amber-400 text-[#0D1311] font-bold text-xs disabled:opacity-35"
                    >
                      Claim Free Parking ({formatCurrency(gameState.freeParkingPot)})
                    </button>
                  )}
                </div>

                {gameState.rules.landOnGoDouble && gameState.freeParkingPot > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onDispatch({ type: 'REQUEST_FREE_PARKING', playerId: player.id })
                    }
                    className="w-full py-2.5 rounded-xl bg-amber-400 text-[#0D1311] font-bold text-xs"
                  >
                    Claim Free Parking Vault ({formatCurrency(gameState.freeParkingPot)})
                  </button>
                )}

                {/* Buy Unowned Property at List Price */}
                {unownedProperties.length > 0 && (
                  <div className="rounded-xl bg-[#0D1311] border border-white/10 p-3 space-y-2">
                    <div className="text-xs font-bold text-[#D4AF37]">
                      Buy Unowned Property from Bank
                    </div>
                    <select
                      value={effectiveBuyPropId}
                      onChange={(e) => setBuyPropId(e.target.value)}
                      className="w-full rounded-lg bg-[#141D1A] border border-white/15 px-3 py-2 text-xs"
                    >
                      {unownedProperties.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.groupLabel}) — {formatCurrency(d.price)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        onDispatch({
                          type: 'ISSUE_OR_BUY_PROPERTY',
                          playerId: player.id,
                          propertyId: effectiveBuyPropId,
                        })
                      }
                      className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-[#0D1311] font-bold text-xs"
                    >
                      Buy {PROPERTY_BY_ID[effectiveBuyPropId]?.name} (
                      {formatCurrency(PROPERTY_BY_ID[effectiveBuyPropId]?.price ?? 0)})
                    </button>
                  </div>
                )}

                {/* Community Chest / Chance Payout Presets + Birthday */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#98ABA4]">
                    Community Chest &amp; Chance Winnings
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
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
                      className="p-2 rounded-lg bg-[#0D1311] border border-white/10 text-left text-xs hover:border-emerald-400/50"
                    >
                      <div className="font-semibold truncate">It&apos;s Your Birthday</div>
                      <div className="font-currency text-emerald-400">
                        +$10 × {opponents.length} players
                      </div>
                    </button>
                    {BANK_PAYOUT_PRESETS.slice(0, 5).map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() =>
                          onDispatch({
                            type: 'BANK_PAY_PLAYER',
                            playerId: player.id,
                            amount: p.amount,
                            reason: p.reason,
                          })
                        }
                        className="p-2 rounded-lg bg-[#0D1311] border border-white/10 text-left text-xs hover:border-emerald-400/50"
                      >
                        <div className="font-semibold truncate">{p.label}</div>
                        <div className="font-currency text-emerald-400">
                          +{formatCurrency(p.amount)}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Bank Payout */}
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={customBankClaimAmount}
                    onChange={(e) => setCustomBankClaimAmount(e.target.value)}
                    placeholder="$ Amount"
                    className="w-24 rounded-xl bg-[#0D1311] border border-white/15 px-2.5 py-2 font-currency text-xs"
                  />
                  <input
                    type="text"
                    value={customBankClaimReason}
                    onChange={(e) => setCustomBankClaimReason(e.target.value)}
                    placeholder="Card description"
                    className="flex-1 rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={!Number(customBankClaimAmount)}
                    onClick={() => {
                      const res = onDispatch({
                        type: 'BANK_PAY_PLAYER',
                        playerId: player.id,
                        amount: Number(customBankClaimAmount),
                        reason: customBankClaimReason || 'Card payout',
                      });
                      if (res.ok) {
                        setCustomBankClaimAmount('');
                        setCustomBankClaimReason('');
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-emerald-500 text-[#0D1311] font-bold text-xs disabled:opacity-40"
                  >
                    Collect
                  </button>
                </div>

                <div className="pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setActivePanel('bankruptcy')}
                    className="w-full py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Skull className="w-3.5 h-3.5" />
                    Insolvent? Open Bankruptcy Options
                  </button>
                </div>
              </div>
            )}

            {/* PANEL E: BANKRUPTCY DECLARATION */}
            {activePanel === 'bankruptcy' && (
              <div className="rounded-2xl bg-rose-950/40 border border-rose-500/40 p-4 space-y-3">
                <div className="flex items-center gap-2 text-rose-300 font-display text-sm font-bold">
                  <Skull className="w-4 h-4" />
                  <span>Declare Bankruptcy</span>
                </div>
                <p className="text-xs text-[#C9D6D1]">
                  Tip: You can raise up to{' '}
                  <strong className="font-currency text-[#F3D678]">
                    {formatCurrency(maxLiquid)}
                  </strong>{' '}
                  by selling houses/hotels and mortgaging deeds before declaring bankruptcy!
                </p>
                <div>
                  <label className="block text-[11px] text-[#98ABA4] mb-1">
                    Who Bankrupted You? (Creditor)
                  </label>
                  <select
                    value={bankruptCreditor}
                    onChange={(e) => setBankruptCreditor(e.target.value)}
                    className="w-full rounded-xl bg-[#0D1311] border border-rose-500/40 px-3 py-2.5 text-sm"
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
                    <label className="block text-[11px] text-[#98ABA4] mb-1">
                      Creditor Mortgage Fee Mode
                    </label>
                    <select
                      value={bankruptMortMode}
                      onChange={(e) => setBankruptMortMode(e.target.value as MortgageTransferMode)}
                      className="w-full rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2 text-xs"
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
                    className="w-full py-3 rounded-xl bg-rose-600 text-white font-bold text-xs"
                  >
                    Declare Bankruptcy…
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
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
                      className="py-2.5 rounded-xl bg-rose-500 text-white font-bold text-xs"
                    >
                      Confirm Eliminate Me
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBankrupt(false)}
                      className="py-2.5 rounded-xl bg-white/10 text-xs font-semibold"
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
            <div className="flex items-center justify-between text-xs text-[#98ABA4]">
              <span>
                Bank Supply:{' '}
                <strong className="font-currency text-[#F5F7F6]">{gameState.bankHouses}</strong>{' '}
                Houses •{' '}
                <strong className="font-currency text-[#F5F7F6]">{gameState.bankHotels}</strong>{' '}
                Hotels
              </span>
              <span>Max Liquid: {formatCurrency(maxLiquid)}</span>
            </div>

            {myJailCards.length > 0 && (
              <div className="space-y-2">
                {myJailCards.map((card) => (
                  <div
                    key={card.id}
                    className="rounded-xl bg-[#141D1A] border border-[#D4AF37]/40 p-3 flex items-center justify-between"
                  >
                    <span className="text-xs font-bold text-[#F3D678]">🎟️ {card.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onDispatch({
                          type: 'USE_JAIL_CARD',
                          playerId: player.id,
                          cardId: card.id,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#0D1311] font-bold text-xs"
                    >
                      Use Card
                    </button>
                  </div>
                ))}
              </div>
            )}

            {myDeeds.length === 0 ? (
              <div className="rounded-2xl bg-[#141D1A] border border-white/10 p-8 text-center space-y-2">
                <Home className="w-7 h-7 text-[#D4AF37] mx-auto opacity-70" />
                <p className="text-sm font-semibold">No Title Deeds Yet</p>
                <p className="text-xs text-[#98ABA4]">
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
                  <div key={group} className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#C9D6D1] flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-sm"
                          style={{ backgroundColor: meta.colorHex }}
                        />
                        {meta.label} ({ownedInGroup.length}/{meta.count})
                      </span>
                    </div>
                    <div className="space-y-2.5">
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
        {/* TAB 3: BOARD DIRECTORY (ALL PLAYERS & ALL 28 PROPERTIES)            */}
        {/* =================================================================== */}
        {bottomTab === 'board' && (
          <div className="space-y-4">
            {/* Players Standings */}
            <div className="rounded-2xl bg-[#141D1A] border border-white/10 p-3.5 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                Table Balances &amp; Net Worth
              </div>
              {gameState.players.map((p) => {
                const tok = PLAYER_TOKENS.find((t) => t.id === p.token);
                const pDeeds = getPlayerProperties(gameState, p.id);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between py-2 border-b border-white/5 last:border-0 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{tok?.emoji}</span>
                      <div>
                        <div className="font-bold text-[#F5F7F6]">
                          {p.name} {p.id === player.id ? '(You)' : ''}
                        </div>
                        <div className="text-[11px] text-[#98ABA4]">
                          {p.isBankrupt
                            ? 'Bankrupt'
                            : `${pDeeds.length} deeds • Worth ${formatCurrency(calculatePlayerNetWorth(gameState, p.id))}`}
                        </div>
                      </div>
                    </div>
                    <span className="font-currency font-bold text-[#D4AF37]">
                      {formatCurrency(p.cash)}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* All 28 Properties by Group */}
            {GROUP_ORDER.map((group) => (
              <div key={group} className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#98ABA4] px-1">
                  {GROUP_META[group].label}
                </div>
                <div className="space-y-2">
                  {PROPERTIES_BY_GROUP[group].map((d) => (
                    <DeedCard
                      key={d.id}
                      propertyId={d.id}
                      gameState={gameState}
                      viewerPlayerId={player.id}
                      compact
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 4: LIVE LEDGER                                                  */}
        {/* =================================================================== */}
        {bottomTab === 'ledger' && <LedgerFeed entries={gameState.ledger} />}
      </div>

      {/* Bottom Mobile Navigation Bar */}
      {!embeddedInBanker ? (
        <nav className="fixed bottom-0 inset-x-0 z-40 bg-[#0D1311]/95 backdrop-blur-md border-t border-white/10">
          <div className="max-w-lg mx-auto grid grid-cols-4 py-1.5 px-2">
            <NavBtn
              active={bottomTab === 'wallet'}
              onClick={() => setBottomTab('wallet')}
              icon={<Banknote className="w-5 h-5" />}
              label="Pay & Act"
            />
            <NavBtn
              active={bottomTab === 'deeds'}
              onClick={() => setBottomTab('deeds')}
              icon={<Home className="w-5 h-5" />}
              label={`My Deeds (${myDeeds.length})`}
            />
            <NavBtn
              active={bottomTab === 'board'}
              onClick={() => setBottomTab('board')}
              icon={<Coins className="w-5 h-5" />}
              label="Board"
            />
            <NavBtn
              active={bottomTab === 'ledger'}
              onClick={() => setBottomTab('ledger')}
              icon={<ReceiptText className="w-5 h-5" />}
              label="Ledger"
            />
          </div>
        </nav>
      ) : (
        <div className="max-w-lg mx-auto px-3.5 pt-4">
          <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#141D1A] p-1 border border-white/10">
            {(['wallet', 'deeds', 'board', 'ledger'] as BottomTab[]).map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => setBottomTab(tb)}
                className={`py-2 rounded-lg text-xs font-bold capitalize ${
                  bottomTab === tb ? 'bg-[#D4AF37] text-[#0D1311]' : 'text-[#98ABA4]'
                }`}
              >
                {tb === 'deeds' ? `Deeds (${myDeeds.length})` : tb}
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
    className={`p-3.5 rounded-2xl border text-left transition flex items-start gap-3 ${
      active
        ? 'bg-[#1A2823] border-[#D4AF37] shadow-md'
        : 'bg-[#141D1A] border-white/10 hover:border-[#D4AF37]/40'
    }`}
  >
    <div className="p-2 rounded-xl bg-[#0D1311] border border-white/10 shrink-0">{icon}</div>
    <div className="min-w-0">
      <div className="font-bold text-sm text-[#F5F7F6] truncate">{title}</div>
      <div className="text-[11px] text-[#98ABA4] truncate">{subtitle}</div>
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
    className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-semibold transition ${
      active ? 'text-[#D4AF37]' : 'text-[#98ABA4] hover:text-white'
    }`}
  >
    {icon}
    <span className="mt-0.5 truncate max-w-full px-1">{label}</span>
  </button>
);
