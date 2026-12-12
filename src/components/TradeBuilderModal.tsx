import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, Check, X } from 'lucide-react';
import { PLAYER_TOKENS, PROPERTY_BY_ID } from '../data/properties';
import {
  computeMortgageTransferCost,
  formatCurrency,
  getPlayerProperties,
  groupHasAnyBuildings,
} from '../engine/monopolyEngine';
import type {
  GameAction,
  GameState,
  JailCardId,
  MortgageTransferMode,
  TradeOffer,
} from '../types/monopoly';

interface TradeBuilderModalProps {
  gameState: GameState;
  defaultFromPlayerId: string;
  allowSwitchFromPlayer?: boolean;
  allowInstantExecute?: boolean;
  onDispatch: (action: GameAction) => { ok: boolean; error?: string };
  onClose: () => void;
}

export const TradeBuilderModal: React.FC<TradeBuilderModalProps> = ({
  gameState,
  defaultFromPlayerId,
  allowSwitchFromPlayer = false,
  allowInstantExecute = false,
  onDispatch,
  onClose,
}) => {
  const activePlayers = useMemo(
    () => gameState.players.filter((p) => !p.isBankrupt),
    [gameState.players],
  );

  const [fromId, setFromId] = useState<string>(defaultFromPlayerId);
  const [toId, setToId] = useState<string>(
    () => activePlayers.find((p) => p.id !== defaultFromPlayerId)?.id ?? '',
  );

  const [offerCash, setOfferCash] = useState<string>('');
  const [requestCash, setRequestCash] = useState<string>('');
  const [offerProps, setOfferProps] = useState<string[]>([]);
  const [requestProps, setRequestProps] = useState<string[]>([]);
  const [offerCards, setOfferCards] = useState<JailCardId[]>([]);
  const [requestCards, setRequestCards] = useState<JailCardId[]>([]);
  const [fromMortMode, setFromMortMode] = useState<MortgageTransferMode>('pay_10_percent');
  const [toMortMode, setToMortMode] = useState<MortgageTransferMode>('pay_10_percent');
  const [note, setNote] = useState('');

  const fromPlayer = activePlayers.find((p) => p.id === fromId);
  const toPlayer = activePlayers.find((p) => p.id === toId);

  const fromOwnedProps = useMemo(
    () => (fromPlayer ? getPlayerProperties(gameState, fromPlayer.id) : []),
    [gameState, fromPlayer],
  );
  const toOwnedProps = useMemo(
    () => (toPlayer ? getPlayerProperties(gameState, toPlayer.id) : []),
    [gameState, toPlayer],
  );

  const fromJailCards = useMemo(
    () =>
      Object.values(gameState.jailCards).filter((c) => fromPlayer && c.ownerId === fromPlayer.id),
    [gameState.jailCards, fromPlayer],
  );
  const toJailCards = useMemo(
    () => Object.values(gameState.jailCards).filter((c) => toPlayer && c.ownerId === toPlayer.id),
    [gameState.jailCards, toPlayer],
  );

  const toggleProp = (pid: string, side: 'offer' | 'request') => {
    if (side === 'offer') {
      setOfferProps((prev) => (prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid]));
    } else {
      setRequestProps((prev) =>
        prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid],
      );
    }
  };

  const toggleCard = (cid: JailCardId, side: 'offer' | 'request') => {
    if (side === 'offer') {
      setOfferCards((prev) => (prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]));
    } else {
      setRequestCards((prev) =>
        prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid],
      );
    }
  };

  const offerMortgaged = offerProps.some((id) => gameState.properties[id]?.mortgaged);
  const requestMortgaged = requestProps.some((id) => gameState.properties[id]?.mortgaged);

  const proposerMortFee = computeMortgageTransferCost(gameState, requestProps, fromMortMode);
  const receiverMortFee = computeMortgageTransferCost(gameState, offerProps, toMortMode);

  const handleSubmit = (instant: boolean) => {
    if (!fromPlayer || !toPlayer) return;
    const res = onDispatch({
      type: 'PROPOSE_TRADE',
      fromPlayerId: fromPlayer.id,
      toPlayerId: toPlayer.id,
      offerCash: Number(offerCash) || 0,
      offerProperties: offerProps,
      offerJailCards: offerCards,
      requestCash: Number(requestCash) || 0,
      requestProperties: requestProps,
      requestJailCards: requestCards,
      note,
      executeImmediately: instant,
      fromMortgageMode: fromMortMode,
      toMortgageMode: toMortMode,
    });
    if (res.ok) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Multi-Asset Trade Builder"
    >
      <div className="w-full max-w-2xl vault-card-gold rounded-3xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 bg-[#0F2019] border-b border-white/15">
          <div className="flex items-center gap-3">
            <ArrowLeftRight className="w-6 h-6 text-[#FFD15C]" />
            <div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                Multi-Asset Trade Builder
              </h2>
              <p className="text-xs sm:text-sm text-[#D7EBE2]">
                Combine Cash, Title Deeds, and Get Out of Jail Free cards
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-[#D7EBE2] hover:text-white hover:bg-white/15"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Player Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs uppercase tracking-wider font-extrabold text-[#FFD15C] mb-1.5">
                Offering Player
              </label>
              <select
                value={fromId}
                disabled={!allowSwitchFromPlayer}
                onChange={(e) => {
                  const nextFrom = e.target.value;
                  setFromId(nextFrom);
                  setOfferProps([]);
                  setOfferCards([]);
                  if (nextFrom === toId) {
                    const fallback = activePlayers.find((p) => p.id !== nextFrom)?.id ?? '';
                    setToId(fallback);
                    setRequestProps([]);
                    setRequestCards([]);
                  }
                }}
                className="w-full rounded-xl bg-[#0B1712] border-2 border-white/20 px-3.5 py-3 text-base font-bold text-white disabled:opacity-80"
              >
                {activePlayers.map((p) => {
                  const tok = PLAYER_TOKENS.find((t) => t.id === p.token);
                  return (
                    <option key={p.id} value={p.id}>
                      {tok?.emoji} {p.name} ({formatCurrency(p.cash)})
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider font-extrabold text-emerald-300 mb-1.5">
                Trading Partner
              </label>
              <select
                value={toId}
                onChange={(e) => {
                  setToId(e.target.value);
                  setRequestProps([]);
                  setRequestCards([]);
                }}
                className="w-full rounded-xl bg-[#0B1712] border-2 border-[#FFD15C]/60 px-3.5 py-3 text-base font-bold text-white"
              >
                {activePlayers
                  .filter((p) => p.id !== fromId)
                  .map((p) => {
                    const tok = PLAYER_TOKENS.find((t) => t.id === p.token);
                    return (
                      <option key={p.id} value={p.id}>
                        {tok?.emoji} {p.name} ({formatCurrency(p.cash)})
                      </option>
                    );
                  })}
              </select>
            </div>
          </div>

          {/* Two-Column Trade Comparison */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* LEFT: Offering Side */}
            <div className="rounded-2xl bg-[#0B1712] border-2 border-[#FFD15C]/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-[#FFD15C] uppercase tracking-wider">
                  {fromPlayer?.name ?? 'Offer'} Gives
                </span>
                <span className="text-xs sm:text-sm font-currency font-bold text-[#D7EBE2]">
                  Max {formatCurrency(fromPlayer?.cash ?? 0)}
                </span>
              </div>

              <div>
                <label className="text-xs sm:text-sm font-semibold text-[#D7EBE2] block mb-1">
                  Cash Offered ($)
                </label>
                <input
                  type="number"
                  min={0}
                  max={fromPlayer?.cash ?? 0}
                  value={offerCash}
                  onChange={(e) => setOfferCash(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-xl bg-[#162C23] border-2 border-white/15 px-3.5 py-2.5 font-currency font-bold text-base text-white"
                />
              </div>

              <div>
                <label className="text-xs sm:text-sm font-semibold text-[#D7EBE2] block mb-1.5">
                  Deeds ({offerProps.length} selected)
                </label>
                {fromOwnedProps.length === 0 ? (
                  <p className="text-sm text-[#B8D4C8] italic">No properties owned.</p>
                ) : (
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {fromOwnedProps.map((ps) => {
                      const def = PROPERTY_BY_ID[ps.propertyId];
                      if (!def) return null;
                      const blockedByBuildings =
                        def.kind === 'street' && groupHasAnyBuildings(gameState, def.group);
                      const checked = offerProps.includes(def.id);
                      return (
                        <button
                          key={def.id}
                          type="button"
                          disabled={blockedByBuildings}
                          onClick={() => toggleProp(def.id, 'offer')}
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-bold border-2 text-left transition ${
                            checked
                              ? 'bg-[#FFD15C]/25 border-[#FFD15C] text-white'
                              : 'bg-[#162C23] border-white/15 text-[#E2F2EB]'
                          } disabled:opacity-40 disabled:cursor-not-allowed`}
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            <span
                              className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/40"
                              style={{ backgroundColor: def.colorHex }}
                            />
                            <span className="truncate">{def.name}</span>
                          </span>
                          <span className="shrink-0 ml-1 text-xs font-currency">
                            {blockedByBuildings
                              ? 'Sell Houses 1st'
                              : ps.mortgaged
                                ? 'MORTGAGED'
                                : formatCurrency(def.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {fromJailCards.length > 0 && (
                <div>
                  <label className="text-xs font-semibold text-[#D7EBE2] block mb-1">
                    Jail Free Cards
                  </label>
                  {fromJailCards.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleCard(c.id, 'offer')}
                      className={`w-full px-3 py-2 rounded-xl text-sm font-bold border-2 text-left mb-1.5 ${
                        offerCards.includes(c.id)
                          ? 'bg-[#FFD15C]/25 border-[#FFD15C] text-white'
                          : 'bg-[#162C23] border-white/15 text-[#E2F2EB]'
                      }`}
                    >
                      🎟️ {c.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* RIGHT: Requesting Side */}
            <div className="rounded-2xl bg-[#0B1712] border-2 border-emerald-400/40 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-emerald-300 uppercase tracking-wider">
                  {toPlayer?.name ?? 'Partner'} Gives
                </span>
                <span className="text-xs sm:text-sm font-currency font-bold text-[#D7EBE2]">
                  Max {formatCurrency(toPlayer?.cash ?? 0)}
                </span>
              </div>

              <div>
                <label className="text-xs sm:text-sm font-semibold text-[#D7EBE2] block mb-1">
                  Cash Requested ($)
                </label>
                <input
                  type="number"
                  min={0}
                  max={toPlayer?.cash ?? 0}
                  value={requestCash}
                  onChange={(e) => setRequestCash(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-xl bg-[#162C23] border-2 border-white/15 px-3.5 py-2.5 font-currency font-bold text-base text-white"
                />
              </div>

              <div>
                <label className="text-xs sm:text-sm font-semibold text-[#D7EBE2] block mb-1.5">
                  Deeds ({requestProps.length} selected)
                </label>
                {toOwnedProps.length === 0 ? (
                  <p className="text-sm text-[#B8D4C8] italic">No properties owned.</p>
                ) : (
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {toOwnedProps.map((ps) => {
                      const def = PROPERTY_BY_ID[ps.propertyId];
                      if (!def) return null;
                      const blockedByBuildings =
                        def.kind === 'street' && groupHasAnyBuildings(gameState, def.group);
                      const checked = requestProps.includes(def.id);
                      return (
                        <button
                          key={def.id}
                          type="button"
                          disabled={blockedByBuildings}
                          onClick={() => toggleProp(def.id, 'request')}
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-bold border-2 text-left transition ${
                            checked
                              ? 'bg-emerald-500/25 border-emerald-400 text-white'
                              : 'bg-[#162C23] border-white/15 text-[#E2F2EB]'
                          } disabled:opacity-40 disabled:cursor-not-allowed`}
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            <span
                              className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/40"
                              style={{ backgroundColor: def.colorHex }}
                            />
                            <span className="truncate">{def.name}</span>
                          </span>
                          <span className="shrink-0 ml-1 text-xs font-currency">
                            {blockedByBuildings
                              ? 'Sell Houses 1st'
                              : ps.mortgaged
                                ? 'MORTGAGED'
                                : formatCurrency(def.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {toJailCards.length > 0 && (
                <div>
                  <label className="text-xs font-semibold text-[#D7EBE2] block mb-1">
                    Jail Free Cards
                  </label>
                  {toJailCards.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleCard(c.id, 'request')}
                      className={`w-full px-3 py-2 rounded-xl text-sm font-bold border-2 text-left mb-1.5 ${
                        requestCards.includes(c.id)
                          ? 'bg-emerald-500/25 border-emerald-400 text-white'
                          : 'bg-[#162C23] border-white/15 text-[#E2F2EB]'
                      }`}
                    >
                      🎟️ {c.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 10% Mortgaged Property Transfer Reminder & Handling */}
          {(requestMortgaged || offerMortgaged) && (
            <div className="rounded-2xl bg-amber-500/15 border-2 border-amber-400/60 p-4 space-y-3 text-sm">
              <div className="flex items-center gap-2 text-amber-200 font-extrabold">
                <AlertTriangle className="w-5 h-5 shrink-0 text-amber-300" />
                <span>Mortgaged Property Rule (10% Bank Transfer Interest)</span>
              </div>

              {requestMortgaged && (
                <div>
                  <label className="block text-white mb-1.5">
                    {fromPlayer?.name} is receiving mortgaged deed(s) (Bank fee:{' '}
                    <strong className="font-currency text-[#FFD15C]">
                      {formatCurrency(proposerMortFee)}
                    </strong>
                    ):
                  </label>
                  <select
                    value={fromMortMode}
                    onChange={(e) => setFromMortMode(e.target.value as MortgageTransferMode)}
                    className="w-full rounded-xl bg-[#0B1712] border-2 border-amber-400/50 px-3 py-2 text-sm font-semibold text-white"
                  >
                    <option value="pay_10_percent">
                      Official: Pay 10% transfer fee now &amp; keep mortgaged
                    </option>
                    <option value="unmortgage_now">
                      Official: Pay Principal + 10% now to unmortgage immediately
                    </option>
                    <option value="waive_fee">House Rule: $0 transfer fee now</option>
                  </select>
                </div>
              )}

              {offerMortgaged && allowInstantExecute && (
                <div>
                  <label className="block text-white mb-1.5">
                    {toPlayer?.name} is receiving mortgaged deed(s) (Bank fee:{' '}
                    <strong className="font-currency text-[#FFD15C]">
                      {formatCurrency(receiverMortFee)}
                    </strong>
                    ):
                  </label>
                  <select
                    value={toMortMode}
                    onChange={(e) => setToMortMode(e.target.value as MortgageTransferMode)}
                    className="w-full rounded-xl bg-[#0B1712] border-2 border-amber-400/50 px-3 py-2 text-sm font-semibold text-white"
                  >
                    <option value="pay_10_percent">
                      Official: Pay 10% transfer fee now &amp; keep mortgaged
                    </option>
                    <option value="unmortgage_now">
                      Official: Pay Principal + 10% now to unmortgage immediately
                    </option>
                    <option value="waive_fee">House Rule: $0 transfer fee now</option>
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Optional Note */}
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional deal note (e.g. 'Gives us both full color sets!')"
            className="w-full rounded-xl bg-[#0B1712] border-2 border-white/15 px-4 py-3 text-sm text-white placeholder-[#B8D4C8]"
          />

          {/* Submit Buttons */}
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            {!allowInstantExecute && (
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                className="flex-1 py-3.5 px-5 rounded-2xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-base hover:bg-[#FFE08A] shadow-lg transition"
              >
                Send Trade Offer to {toPlayer?.name ?? 'Player'}
              </button>
            )}

            {(allowInstantExecute || toPlayer?.isProxy) && (
              <button
                type="button"
                onClick={() => handleSubmit(true)}
                className="flex-1 py-3.5 px-5 rounded-2xl bg-emerald-400 text-[#0B1712] font-extrabold text-base hover:bg-emerald-300 shadow-lg transition flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5" />
                Execute Trade Immediately
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Incoming Trade Review Card (Shown on Receiving Player's Phone)
// ============================================================================

export const IncomingTradeBanner: React.FC<{
  trade: TradeOffer;
  gameState: GameState;
  onDispatch: (action: GameAction) => void;
}> = ({ trade, gameState, onDispatch }) => {
  const proposer = gameState.players.find((p) => p.id === trade.fromPlayerId);
  const receiver = gameState.players.find((p) => p.id === trade.toPlayerId);
  const [mortMode, setMortMode] = useState<MortgageTransferMode>('pay_10_percent');

  const receivingMortgaged = trade.offerProperties.some(
    (pid) => gameState.properties[pid]?.mortgaged,
  );
  const mortFee = computeMortgageTransferCost(gameState, trade.offerProperties, mortMode);

  return (
    <div className="rounded-3xl bg-indigo-950/90 border-2 border-indigo-400 p-5 space-y-4 shadow-2xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <ArrowLeftRight className="w-5 h-5 text-[#FFD15C]" />
          <span className="text-sm font-extrabold uppercase tracking-wider text-[#FFD15C]">
            Incoming Trade Offer from {proposer?.name}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-2xl bg-[#0B1712] p-3.5 border border-white/15">
          <div className="text-xs uppercase text-emerald-300 font-extrabold mb-1.5">You Receive</div>
          {trade.offerCash > 0 && (
            <div className="font-currency font-extrabold text-white text-base">
              + {formatCurrency(trade.offerCash)} Cash
            </div>
          )}
          {trade.offerProperties.map((pid) => {
            const d = PROPERTY_BY_ID[pid];
            const m = gameState.properties[pid]?.mortgaged;
            return (
              <div key={pid} className="text-white font-semibold flex items-center gap-2 mt-1">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: d?.colorHex }}
                />
                <span className="truncate">{d?.name}</span>
                {m && <span className="text-xs text-rose-400 font-extrabold">(M)</span>}
              </div>
            );
          })}
          {trade.offerJailCards.map((cid) => (
            <div key={cid} className="text-amber-300 font-semibold mt-1">
              🎟️ {gameState.jailCards[cid]?.label}
            </div>
          ))}
          {trade.offerCash === 0 &&
            trade.offerProperties.length === 0 &&
            trade.offerJailCards.length === 0 && (
              <div className="text-[#B8D4C8] italic">Nothing</div>
            )}
        </div>

        <div className="rounded-2xl bg-[#0B1712] p-3.5 border border-white/15">
          <div className="text-xs uppercase text-rose-300 font-extrabold mb-1.5">You Give</div>
          {trade.requestCash > 0 && (
            <div className="font-currency font-extrabold text-white text-base">
              - {formatCurrency(trade.requestCash)} Cash
            </div>
          )}
          {trade.requestProperties.map((pid) => {
            const d = PROPERTY_BY_ID[pid];
            const m = gameState.properties[pid]?.mortgaged;
            return (
              <div key={pid} className="text-white font-semibold flex items-center gap-2 mt-1">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: d?.colorHex }}
                />
                <span className="truncate">{d?.name}</span>
                {m && <span className="text-xs text-rose-400 font-extrabold">(M)</span>}
              </div>
            );
          })}
          {trade.requestJailCards.map((cid) => (
            <div key={cid} className="text-amber-300 font-semibold mt-1">
              🎟️ {gameState.jailCards[cid]?.label}
            </div>
          ))}
          {trade.requestCash === 0 &&
            trade.requestProperties.length === 0 &&
            trade.requestJailCards.length === 0 && (
              <div className="text-[#B8D4C8] italic">Nothing</div>
            )}
        </div>
      </div>

      {trade.note && <p className="text-sm italic text-[#E2F2EB]">&ldquo;{trade.note}&rdquo;</p>}

      {receivingMortgaged && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-400/50 p-3 text-sm space-y-2">
          <div className="text-amber-200 font-extrabold">
            ⚠️ Includes Mortgaged Property ({receiver?.name} fee: {formatCurrency(mortFee)})
          </div>
          <select
            value={mortMode}
            onChange={(e) => setMortMode(e.target.value as MortgageTransferMode)}
            className="w-full rounded-xl bg-[#0B1712] border border-amber-400/50 px-3 py-2 text-sm font-semibold text-white"
          >
            <option value="pay_10_percent">Pay 10% transfer fee now &amp; keep mortgaged</option>
            <option value="unmortgage_now">Pay 110% now &amp; unmortgage immediately</option>
            <option value="waive_fee">Waive fee ($0 house rule)</option>
          </select>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() =>
            onDispatch({
              type: 'RESPOND_TRADE',
              tradeId: trade.id,
              accept: true,
              actorPlayerId: trade.toPlayerId,
              receiverMortgageMode: mortMode,
            })
          }
          className="py-3 px-4 rounded-2xl bg-emerald-400 text-[#0B1712] font-extrabold text-sm hover:bg-emerald-300 transition"
        >
          Accept Trade
        </button>
        <button
          type="button"
          onClick={() =>
            onDispatch({
              type: 'RESPOND_TRADE',
              tradeId: trade.id,
              accept: false,
              actorPlayerId: trade.toPlayerId,
            })
          }
          className="py-3 px-4 rounded-2xl bg-rose-500/20 border-2 border-rose-400/60 text-rose-200 font-extrabold text-sm hover:bg-rose-500/30 transition"
        >
          Decline
        </button>
      </div>
    </div>
  );
};
