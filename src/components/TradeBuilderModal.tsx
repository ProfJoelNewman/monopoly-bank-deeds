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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Multi-Asset Trade Builder"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#141D1A] border border-[#D4AF37]/40 shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 bg-[#0D1311] border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <ArrowLeftRight className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h2 className="font-display text-base font-bold text-[#F5F7F6]">
                Multi-Asset Trade Builder
              </h2>
              <p className="text-xs text-[#98ABA4]">
                Combine Cash, Title Deeds, and Get Out of Jail Free cards
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-[#98ABA4] hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Player Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#98ABA4] mb-1">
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
                className="w-full rounded-xl bg-[#0D1311] border border-white/15 px-3 py-2.5 text-sm text-[#F5F7F6] disabled:opacity-75"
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
              <label className="block text-[11px] uppercase tracking-wider text-[#98ABA4] mb-1">
                Trading Partner
              </label>
              <select
                value={toId}
                onChange={(e) => {
                  setToId(e.target.value);
                  setRequestProps([]);
                  setRequestCards([]);
                }}
                className="w-full rounded-xl bg-[#0D1311] border border-[#D4AF37]/40 px-3 py-2.5 text-sm text-[#F5F7F6]"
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
            <div className="rounded-xl bg-[#0D1311] border border-white/10 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider">
                  {fromPlayer?.name ?? 'Offer'} Gives
                </span>
                <span className="text-xs font-currency text-[#98ABA4]">
                  Max {formatCurrency(fromPlayer?.cash ?? 0)}
                </span>
              </div>

              <div>
                <label className="text-[11px] text-[#98ABA4] block mb-1">Cash Offered ($)</label>
                <input
                  type="number"
                  min={0}
                  max={fromPlayer?.cash ?? 0}
                  value={offerCash}
                  onChange={(e) => setOfferCash(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg bg-[#141D1A] border border-white/10 px-3 py-2 font-currency text-sm text-[#F5F7F6]"
                />
              </div>

              <div>
                <label className="text-[11px] text-[#98ABA4] block mb-1.5">
                  Deeds ({offerProps.length} selected)
                </label>
                {fromOwnedProps.length === 0 ? (
                  <p className="text-xs text-[#98ABA4]/70 italic">No properties owned.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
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
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs border text-left transition ${
                            checked
                              ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5F7F6]'
                              : 'bg-[#141D1A] border-white/10 text-[#C9D6D1]'
                          } disabled:opacity-40 disabled:cursor-not-allowed`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: def.colorHex }}
                            />
                            <span className="truncate">{def.name}</span>
                          </span>
                          <span className="shrink-0 ml-1 text-[10px] font-currency">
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
                  <label className="text-[11px] text-[#98ABA4] block mb-1">Jail Free Cards</label>
                  {fromJailCards.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleCard(c.id, 'offer')}
                      className={`w-full px-2.5 py-1.5 rounded-lg text-xs border text-left mb-1 ${
                        offerCards.includes(c.id)
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5F7F6]'
                          : 'bg-[#141D1A] border-white/10 text-[#C9D6D1]'
                      }`}
                    >
                      🎟️ {c.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* RIGHT: Requesting Side */}
            <div className="rounded-xl bg-[#0D1311] border border-white/10 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                  {toPlayer?.name ?? 'Partner'} Gives
                </span>
                <span className="text-xs font-currency text-[#98ABA4]">
                  Max {formatCurrency(toPlayer?.cash ?? 0)}
                </span>
              </div>

              <div>
                <label className="text-[11px] text-[#98ABA4] block mb-1">Cash Requested ($)</label>
                <input
                  type="number"
                  min={0}
                  max={toPlayer?.cash ?? 0}
                  value={requestCash}
                  onChange={(e) => setRequestCash(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg bg-[#141D1A] border border-white/10 px-3 py-2 font-currency text-sm text-[#F5F7F6]"
                />
              </div>

              <div>
                <label className="text-[11px] text-[#98ABA4] block mb-1.5">
                  Deeds ({requestProps.length} selected)
                </label>
                {toOwnedProps.length === 0 ? (
                  <p className="text-xs text-[#98ABA4]/70 italic">No properties owned.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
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
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs border text-left transition ${
                            checked
                              ? 'bg-emerald-500/20 border-emerald-400 text-[#F5F7F6]'
                              : 'bg-[#141D1A] border-white/10 text-[#C9D6D1]'
                          } disabled:opacity-40 disabled:cursor-not-allowed`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: def.colorHex }}
                            />
                            <span className="truncate">{def.name}</span>
                          </span>
                          <span className="shrink-0 ml-1 text-[10px] font-currency">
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
                  <label className="text-[11px] text-[#98ABA4] block mb-1">Jail Free Cards</label>
                  {toJailCards.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleCard(c.id, 'request')}
                      className={`w-full px-2.5 py-1.5 rounded-lg text-xs border text-left mb-1 ${
                        requestCards.includes(c.id)
                          ? 'bg-emerald-500/20 border-emerald-400 text-[#F5F7F6]'
                          : 'bg-[#141D1A] border-white/10 text-[#C9D6D1]'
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
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 text-amber-300 font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Mortgaged Property Rule (10% Bank Transfer Interest)</span>
              </div>

              {requestMortgaged && (
                <div>
                  <label className="block text-[#C9D6D1] mb-1">
                    {fromPlayer?.name} is receiving mortgaged deed(s) (Bank fee:{' '}
                    <strong className="font-currency text-[#F3D678]">
                      {formatCurrency(proposerMortFee)}
                    </strong>
                    ):
                  </label>
                  <select
                    value={fromMortMode}
                    onChange={(e) => setFromMortMode(e.target.value as MortgageTransferMode)}
                    className="w-full rounded-lg bg-[#0D1311] border border-amber-500/30 px-2.5 py-1.5 text-xs text-[#F5F7F6]"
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
                  <label className="block text-[#C9D6D1] mb-1">
                    {toPlayer?.name} is receiving mortgaged deed(s) (Bank fee:{' '}
                    <strong className="font-currency text-[#F3D678]">
                      {formatCurrency(receiverMortFee)}
                    </strong>
                    ):
                  </label>
                  <select
                    value={toMortMode}
                    onChange={(e) => setToMortMode(e.target.value as MortgageTransferMode)}
                    className="w-full rounded-lg bg-[#0D1311] border border-amber-500/30 px-2.5 py-1.5 text-xs text-[#F5F7F6]"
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
            className="w-full rounded-xl bg-[#0D1311] border border-white/10 px-3.5 py-2 text-xs text-[#F5F7F6]"
          />

          {/* Submit Buttons */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            {!allowInstantExecute && (
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                className="flex-1 py-3 px-4 rounded-xl bg-[#D4AF37] text-[#0D1311] font-bold text-sm hover:bg-[#F3D678] transition"
              >
                Send Trade Offer to {toPlayer?.name ?? 'Player'}
              </button>
            )}

            {(allowInstantExecute || toPlayer?.isProxy) && (
              <button
                type="button"
                onClick={() => handleSubmit(true)}
                className="flex-1 py-3 px-4 rounded-xl bg-emerald-500 text-[#0D1311] font-bold text-sm hover:bg-emerald-400 transition flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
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
    <div className="rounded-2xl bg-indigo-950/60 border border-indigo-400/50 p-4 space-y-3 shadow-lg">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="w-4 h-4 text-[#D4AF37]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#F3D678]">
            Incoming Trade Offer from {proposer?.name}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl bg-[#0D1311]/80 p-3 border border-white/10">
          <div className="text-[10px] uppercase text-emerald-400 font-bold mb-1">You Receive</div>
          {trade.offerCash > 0 && (
            <div className="font-currency font-bold text-[#F5F7F6]">
              + {formatCurrency(trade.offerCash)} Cash
            </div>
          )}
          {trade.offerProperties.map((pid) => {
            const d = PROPERTY_BY_ID[pid];
            const m = gameState.properties[pid]?.mortgaged;
            return (
              <div key={pid} className="text-[#E5ECE9] flex items-center gap-1.5 mt-0.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: d?.colorHex }}
                />
                <span className="truncate">{d?.name}</span>
                {m && <span className="text-[10px] text-rose-400 font-bold">(M)</span>}
              </div>
            );
          })}
          {trade.offerJailCards.map((cid) => (
            <div key={cid} className="text-amber-300 mt-0.5">
              🎟️ {gameState.jailCards[cid]?.label}
            </div>
          ))}
          {trade.offerCash === 0 &&
            trade.offerProperties.length === 0 &&
            trade.offerJailCards.length === 0 && (
              <div className="text-[#98ABA4] italic">Nothing</div>
            )}
        </div>

        <div className="rounded-xl bg-[#0D1311]/80 p-3 border border-white/10">
          <div className="text-[10px] uppercase text-rose-400 font-bold mb-1">You Give</div>
          {trade.requestCash > 0 && (
            <div className="font-currency font-bold text-[#F5F7F6]">
              - {formatCurrency(trade.requestCash)} Cash
            </div>
          )}
          {trade.requestProperties.map((pid) => {
            const d = PROPERTY_BY_ID[pid];
            const m = gameState.properties[pid]?.mortgaged;
            return (
              <div key={pid} className="text-[#E5ECE9] flex items-center gap-1.5 mt-0.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: d?.colorHex }}
                />
                <span className="truncate">{d?.name}</span>
                {m && <span className="text-[10px] text-rose-400 font-bold">(M)</span>}
              </div>
            );
          })}
          {trade.requestJailCards.map((cid) => (
            <div key={cid} className="text-amber-300 mt-0.5">
              🎟️ {gameState.jailCards[cid]?.label}
            </div>
          ))}
          {trade.requestCash === 0 &&
            trade.requestProperties.length === 0 &&
            trade.requestJailCards.length === 0 && (
              <div className="text-[#98ABA4] italic">Nothing</div>
            )}
        </div>
      </div>

      {trade.note && <p className="text-xs italic text-[#C9D6D1]">"{trade.note}"</p>}

      {receivingMortgaged && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-2.5 text-xs space-y-1.5">
          <div className="text-amber-300 font-semibold">
            ⚠️ Includes Mortgaged Property ({receiver?.name} fee: {formatCurrency(mortFee)})
          </div>
          <select
            value={mortMode}
            onChange={(e) => setMortMode(e.target.value as MortgageTransferMode)}
            className="w-full rounded-lg bg-[#0D1311] border border-amber-500/30 px-2.5 py-1.5 text-xs text-[#F5F7F6]"
          >
            <option value="pay_10_percent">Pay 10% transfer fee now &amp; keep mortgaged</option>
            <option value="unmortgage_now">Pay 110% now &amp; unmortgage immediately</option>
            <option value="waive_fee">Waive fee ($0 house rule)</option>
          </select>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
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
          className="py-2.5 px-3 rounded-xl bg-emerald-500 text-[#0D1311] font-bold text-xs hover:bg-emerald-400 transition"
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
          className="py-2.5 px-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold text-xs hover:bg-rose-500/25 transition"
        >
          Decline
        </button>
      </div>
    </div>
  );
};
