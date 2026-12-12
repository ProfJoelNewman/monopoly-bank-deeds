import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronUp,
  Home,
  Lock,
  Unlock,
  X,
} from 'lucide-react';
import { PROPERTIES_BY_GROUP, PROPERTY_BY_ID } from '../data/properties';
import {
  calculateRent,
  canBuildOnProperty,
  canMortgageProperty,
  canSellBuildingOnProperty,
  canUnmortgageProperty,
  formatCurrency,
  groupHasAnyBuildings,
  ownsFullColorGroup,
} from '../engine/monopolyEngine';
import type { GameAction, GameState } from '../types/monopoly';

interface DeedCardProps {
  propertyId: string;
  gameState: GameState;
  viewerPlayerId?: string | null;
  allowManage?: boolean;
  allowRequestPurchase?: boolean;
  compact?: boolean;
  onDispatch?: (action: GameAction) => void;
}

type ConfirmModalKind =
  | null
  | 'mortgage'
  | 'sell_building'
  | 'liquidate_full_hotel'
  | 'liquidate_group_and_mortgage';

export const DeedCard: React.FC<DeedCardProps> = ({
  propertyId,
  gameState,
  viewerPlayerId,
  allowManage = false,
  allowRequestPurchase = false,
  compact = false,
  onDispatch,
}) => {
  const [expanded, setExpanded] = useState(!compact);
  const [confirmKind, setConfirmKind] = useState<ConfirmModalKind>(null);

  const def = PROPERTY_BY_ID[propertyId];
  const ps = gameState.properties[propertyId];
  if (!def || !ps) return null;

  const owner = ps.ownerId ? gameState.players.find((p) => p.id === ps.ownerId) : null;
  const activeActorId = viewerPlayerId ?? ps.ownerId ?? '';
  const hasMonopoly = ps.ownerId ? ownsFullColorGroup(gameState, ps.ownerId, def.group) : false;
  const currentRent = calculateRent(gameState, propertyId, { diceRoll: 7 });

  const buildCheck =
    allowManage && activeActorId
      ? canBuildOnProperty(gameState, activeActorId, propertyId)
      : { allowed: false, cost: def.houseCost };
  const sellCheck =
    allowManage && activeActorId
      ? canSellBuildingOnProperty(gameState, activeActorId, propertyId, false)
      : { allowed: false, refund: Math.floor(def.houseCost / 2) };
  const mortCheck =
    allowManage && activeActorId
      ? canMortgageProperty(gameState, activeActorId, propertyId)
      : { allowed: false, payout: def.mortgageValue };
  const unmortCheck =
    allowManage && activeActorId
      ? canUnmortgageProperty(gameState, activeActorId, propertyId)
      : { allowed: false, cost: def.unmortgageCost };

  const hasGroupBuildings =
    def.kind === 'street' && groupHasAnyBuildings(gameState, def.group);

  // Compute group building totals in case player taps Mortgage while buildings stand on this color set
  const groupBuildingStats = (() => {
    if (def.kind !== 'street') return { levels: 0, paid: 0, refund: 0, loss: 0 };
    let levels = 0;
    for (const gDef of PROPERTIES_BY_GROUP[def.group]) {
      const gps = gameState.properties[gDef.id];
      if (gps && gps.ownerId === activeActorId && gps.buildings > 0) {
        levels += gps.buildings;
      }
    }
    const paid = levels * def.houseCost;
    const refund = levels * Math.floor(def.houseCost / 2);
    return { levels, paid, refund, loss: paid - refund };
  })();

  const activeRentDisplay =
    def.kind === 'utility'
      ? hasMonopoly
        ? '10× Dice Roll'
        : '4× Dice Roll'
      : formatCurrency(currentRent.amount);

  return (
    <>
      <div
        className={`rounded-2xl border-2 transition-all overflow-hidden shadow-xl ${
          ps.mortgaged
            ? 'bg-[#F5E8E8] text-[#111827] border-rose-500 shadow-rose-950/40'
            : 'bg-[#FCF9F0] text-[#0F172A] border-[#1E293B] hover:border-[#FFD15C] hover:shadow-2xl'
        }`}
      >
        {/* Authentic Monopoly Color Header Band */}
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          style={{ backgroundColor: def.colorHex, color: def.textOnColor }}
          className="w-full px-4 py-3 flex items-center justify-between text-left border-b-2 border-black/25"
        >
          <div className="min-w-0 pr-2">
            <div className="text-xs uppercase tracking-widest font-extrabold opacity-90">
              TITLE DEED • {def.groupLabel} {hasMonopoly && !ps.mortgaged ? '★ FULL SET' : ''}
            </div>
            <div className="font-extrabold text-base sm:text-lg leading-tight truncate mt-0.5">
              {def.name}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Building Pips */}
            {ps.buildings === 5 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-700 text-white border-2 border-white text-xs font-extrabold shadow">
                <Building2 className="w-3.5 h-3.5" /> HOTEL
              </span>
            )}
            {ps.buildings >= 1 && ps.buildings <= 4 && (
              <span className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-full bg-emerald-800 text-white border-2 border-white text-xs font-extrabold shadow">
                {Array.from({ length: ps.buildings }).map((_, idx) => (
                  <Home key={idx} className="w-3.5 h-3.5 fill-emerald-300 text-emerald-950" />
                ))}
                <span className="ml-1 font-currency">{ps.buildings}H</span>
              </span>
            )}
            {ps.mortgaged && (
              <span className="px-2.5 py-1 rounded-full bg-rose-700 text-white border-2 border-white text-xs font-extrabold tracking-wider shadow">
                MORTGAGED
              </span>
            )}
            {expanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </div>
        </button>

        {/* Crisp Summary Strip Always Visible */}
        <div className="px-4 py-2.5 bg-[#F2EDE0] border-b border-black/15 flex items-center justify-between text-sm">
          <div className="text-[#334155] font-medium">
            {owner ? (
              <span>
                Owner: <strong className="text-[#0F172A] font-extrabold">{owner.name}</strong>
              </span>
            ) : (
              <span>
                Price:{' '}
                <strong className="font-currency text-[#0F172A] font-extrabold">
                  {formatCurrency(def.price)}
                </strong>
              </span>
            )}
          </div>
          <div className="font-currency font-extrabold text-sm sm:text-base">
            {ps.mortgaged ? (
              <span className="text-rose-700">Rent $0 (Mortgaged)</span>
            ) : def.kind === 'utility' ? (
              <span className="text-indigo-800">
                {hasMonopoly ? '10× Dice' : ps.ownerId ? '4× Dice' : '4× / 10× Dice'}
              </span>
            ) : (
              <span className="text-emerald-800">
                Rent: {formatCurrency(ps.ownerId ? currentRent.amount : def.rents[0])}
              </span>
            )}
          </div>
        </div>

        {/* Expanded Classic Ivory Title Deed Body */}
        {expanded && (
          <div className="p-4 space-y-3.5 text-sm">
            {def.kind === 'street' && (
              <div className="space-y-1 font-currency">
                <RentRow
                  label="Base Rent"
                  amount={def.rents[0]}
                  active={Boolean(ps.ownerId && !ps.mortgaged && ps.buildings === 0 && !hasMonopoly)}
                />
                <RentRow
                  label="With Color Set (2×)"
                  amount={def.rents[0] * 2}
                  active={Boolean(ps.ownerId && !ps.mortgaged && ps.buildings === 0 && hasMonopoly)}
                />
                <RentRow label="With 1 House" amount={def.rents[1]} active={ps.buildings === 1} />
                <RentRow label="With 2 Houses" amount={def.rents[2]} active={ps.buildings === 2} />
                <RentRow label="With 3 Houses" amount={def.rents[3]} active={ps.buildings === 3} />
                <RentRow label="With 4 Houses" amount={def.rents[4]} active={ps.buildings === 4} />
                <RentRow label="With HOTEL" amount={def.rents[5]} active={ps.buildings === 5} />
              </div>
            )}

            {def.kind === 'railroad' && (
              <div className="space-y-1 font-currency">
                <RentRow label="1 Railroad Owned" amount={25} active={currentRent.amount === 25} />
                <RentRow label="2 Railroads Owned" amount={50} active={currentRent.amount === 50} />
                <RentRow label="3 Railroads Owned" amount={100} active={currentRent.amount === 100} />
                <RentRow label="4 Railroads Owned" amount={200} active={currentRent.amount === 200} />
              </div>
            )}

            {def.kind === 'utility' && (
              <div className="space-y-1.5 text-[#1E293B] font-medium">
                <div className="flex justify-between py-0.5">
                  <span>1 Utility Owned</span>
                  <span className="font-currency font-extrabold text-[#0F172A]">4 × Dice Roll</span>
                </div>
                <div className="flex justify-between py-0.5">
                  <span>Both Utilities Owned</span>
                  <span className="font-currency font-extrabold text-[#0F172A]">
                    10 × Dice Roll
                  </span>
                </div>
              </div>
            )}

            <div className="pt-2.5 border-t border-black/15 grid grid-cols-3 gap-2 text-xs sm:text-sm text-[#475569]">
              <div>
                <span className="block font-semibold">List Price</span>
                <strong className="font-currency text-[#0F172A] font-extrabold">
                  {formatCurrency(def.price)}
                </strong>
              </div>
              <div>
                <span className="block font-semibold">Mortgage</span>
                <strong className="font-currency text-[#0F172A] font-extrabold">
                  {formatCurrency(def.mortgageValue)}
                </strong>
              </div>
              <div>
                <span className="block font-semibold">
                  {def.houseCost > 0 ? 'Build Cost' : 'Unmortgage'}
                </span>
                <strong className="font-currency text-[#0F172A] font-extrabold">
                  {formatCurrency(def.houseCost > 0 ? def.houseCost : def.unmortgageCost)}
                </strong>
              </div>
            </div>

            {/* Request Property Purchase Button on Unowned Deeds for Players */}
            {allowRequestPurchase && onDispatch && viewerPlayerId && ps.ownerId === null && (
              <div className="pt-2.5 border-t border-black/15">
                {(gameState.propertyPurchaseRequests ?? []).some(
                  (r) => r.playerId === viewerPlayerId && r.propertyId === def.id,
                ) ? (
                  <div className="w-full py-2.5 px-3 rounded-xl bg-amber-100 border-2 border-amber-500 text-amber-950 font-extrabold text-xs sm:text-sm text-center">
                    ⏳ Waiting for Banker Verification…
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onDispatch({
                        type: 'REQUEST_PROPERTY_PURCHASE',
                        playerId: viewerPlayerId,
                        propertyId: def.id,
                      })
                    }
                    className="w-full py-2.5 px-3 rounded-xl bg-[#0F172A] text-[#FFD15C] hover:bg-[#1E293B] font-extrabold text-xs sm:text-sm transition shadow"
                  >
                    Request to Purchase ({formatCurrency(def.price)}) — Banker Approves
                  </button>
                )}
              </div>
            )}

            {/* Direct Property Management Buttons (With "Are You Sure?" Loss & Buyback Popup!) */}
            {allowManage && onDispatch && ps.ownerId === activeActorId && (
              <div className="pt-2.5 border-t border-black/15 space-y-2">
                {def.kind === 'street' && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!buildCheck.allowed}
                      title={buildCheck.reason}
                      onClick={() =>
                        onDispatch({
                          type: 'BUILD_PROPERTY',
                          playerId: activeActorId,
                          propertyId: def.id,
                        })
                      }
                      className="py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm transition shadow-sm disabled:opacity-35 disabled:cursor-not-allowed bg-emerald-700 text-white hover:bg-emerald-600"
                    >
                      {ps.buildings === 4
                        ? `+ Hotel (${formatCurrency(def.houseCost)})`
                        : `+ House (${formatCurrency(def.houseCost)})`}
                    </button>

                    {sellCheck.requiresFullHotelLiquidation ? (
                      <button
                        type="button"
                        onClick={() => setConfirmKind('liquidate_full_hotel')}
                        className="py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm bg-amber-600 text-white hover:bg-amber-500 transition shadow-sm"
                      >
                        Liquidate Hotel (+{formatCurrency(Math.floor(def.houseCost / 2) * 5)})
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!sellCheck.allowed}
                        title={sellCheck.reason}
                        onClick={() => setConfirmKind('sell_building')}
                        className="py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm transition shadow-sm disabled:opacity-35 disabled:cursor-not-allowed bg-amber-600 text-white hover:bg-amber-500"
                      >
                        - Sell (+{formatCurrency(Math.floor(def.houseCost / 2))})
                      </button>
                    )}
                  </div>
                )}

                {!ps.mortgaged ? (
                  <button
                    type="button"
                    disabled={!mortCheck.allowed && !hasGroupBuildings}
                    title={mortCheck.reason}
                    onClick={() =>
                      setConfirmKind(
                        hasGroupBuildings ? 'liquidate_group_and_mortgage' : 'mortgage',
                      )
                    }
                    className="w-full py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm transition flex items-center justify-center gap-1.5 disabled:opacity-35 disabled:cursor-not-allowed bg-slate-800 text-white hover:bg-rose-700"
                  >
                    <Lock className="w-4 h-4" />
                    Mortgage Deed (+{formatCurrency(def.mortgageValue)})
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!unmortCheck.allowed}
                    title={unmortCheck.reason}
                    onClick={() =>
                      onDispatch({
                        type: 'UNMORTGAGE_PROPERTY',
                        playerId: activeActorId,
                        propertyId: def.id,
                      })
                    }
                    className="w-full py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm transition flex items-center justify-center gap-1.5 disabled:opacity-35 disabled:cursor-not-allowed bg-amber-500 text-[#0F172A] hover:bg-amber-400 border-2 border-amber-700"
                  >
                    <Unlock className="w-4 h-4" />
                    Unmortgage ({formatCurrency(def.unmortgageCost)} incl. 10%)
                  </button>
                )}

                {!buildCheck.allowed &&
                  buildCheck.reason &&
                  def.kind === 'street' &&
                  ps.buildings < 5 && (
                    <p className="text-xs text-[#475569] font-medium italic">{buildCheck.reason}</p>
                  )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* "ARE YOU SURE?" MORTGAGE & BUILDING SALE LOSS / BUYBACK POPUP MODAL   */}
      {/* ===================================================================== */}
      {confirmKind !== null && onDispatch && (
        <LiquidationConfirmPopup
          kind={confirmKind}
          propertyId={def.id}
          currentBuildings={ps.buildings}
          activeRentDisplay={activeRentDisplay}
          hasMonopoly={hasMonopoly}
          groupBuildingStats={groupBuildingStats}
          onConfirm={() => {
            if (confirmKind === 'mortgage') {
              onDispatch({
                type: 'MORTGAGE_PROPERTY',
                playerId: activeActorId,
                propertyId: def.id,
              });
            } else if (confirmKind === 'sell_building') {
              onDispatch({
                type: 'SELL_BUILDING',
                playerId: activeActorId,
                propertyId: def.id,
              });
            } else if (confirmKind === 'liquidate_full_hotel') {
              onDispatch({
                type: 'SELL_BUILDING',
                playerId: activeActorId,
                propertyId: def.id,
                liquidateFullHotel: true,
              });
            } else if (confirmKind === 'liquidate_group_and_mortgage') {
              onDispatch({
                type: 'LIQUIDATE_GROUP_AND_MORTGAGE',
                playerId: activeActorId,
                propertyId: def.id,
              });
            }
            setConfirmKind(null);
          }}
          onCancel={() => setConfirmKind(null)}
        />
      )}
    </>
  );
};

interface LiquidationConfirmPopupProps {
  kind: Exclude<ConfirmModalKind, null>;
  propertyId: string;
  currentBuildings: 0 | 1 | 2 | 3 | 4 | 5;
  activeRentDisplay: string;
  hasMonopoly: boolean;
  groupBuildingStats: { levels: number; paid: number; refund: number; loss: number };
  onConfirm: () => void;
  onCancel: () => void;
}

const LiquidationConfirmPopup: React.FC<LiquidationConfirmPopupProps> = ({
  kind,
  propertyId,
  currentBuildings,
  activeRentDisplay,
  hasMonopoly,
  groupBuildingStats,
  onConfirm,
  onCancel,
}) => {
  const def = PROPERTY_BY_ID[propertyId]!;
  const halfHouse = Math.floor(def.houseCost / 2);

  // Compute exact financial breakdown for each scenario
  let heading = '';
  let subheading = '';
  let cashNow = 0;
  let cashNowNote = '';
  let lossAmount = 0;
  let lossBreakdown = '';
  let rentImpact = '';
  let buybackCost = 0;
  let buybackBreakdown = '';
  let confirmLabel = '';

  if (kind === 'mortgage') {
    heading = `Are you sure you want to mortgage ${def.name}?`;
    subheading = 'Review the interest loss, lost rent, and buyback cost before mortgaging.';
    cashNow = def.mortgageValue;
    cashNowNote = `50% of ${formatCurrency(def.price)} purchase price`;
    lossAmount = def.transferInterestFee;
    lossBreakdown = `10% Bank interest penalty (${formatCurrency(def.transferInterestFee)}) incurred to unmortgage, plus -${formatCurrency(def.price - def.mortgageValue)} off active deed value`;
    rentImpact = `Rent drops from ${activeRentDisplay} → $0 while mortgaged`;
    buybackCost = def.unmortgageCost;
    buybackBreakdown = `${formatCurrency(def.mortgageValue)} mortgage principal + ${formatCurrency(def.transferInterestFee)} (10% interest fee) to get ${def.name} back`;
    confirmLabel = `Yes, Mortgage for +${formatCurrency(cashNow)}`;
  } else if (kind === 'sell_building' || kind === 'liquidate_full_hotel') {
    const levels = kind === 'liquidate_full_hotel' ? 5 : 1;
    const itemLabel =
      kind === 'liquidate_full_hotel'
        ? 'Full Hotel (all 5 levels)'
        : currentBuildings === 5
          ? 'Hotel (downgrade to 4 Houses)'
          : '1 House';
    const nextLevel = Math.max(0, currentBuildings - levels);
    const nextRent =
      nextLevel === 0
        ? hasMonopoly
          ? def.rents[0] * 2
          : def.rents[0]
        : def.rents[nextLevel];

    heading = `Are you sure you want to sell ${itemLabel} on ${def.name}?`;
    subheading = 'Buildings sell back to the Bank at half price (50% permanent loss).';
    cashNow = halfHouse * levels;
    cashNowNote = `50% refund of ${formatCurrency(def.houseCost * levels)} original build cost`;
    lossAmount = def.houseCost * levels - cashNow;
    lossBreakdown = `You permanently lose 50% (${formatCurrency(lossAmount)}) of what you paid to build ${levels === 5 ? 'this Hotel' : 'this building'}`;
    rentImpact = `Rent drops from ${activeRentDisplay} → ${formatCurrency(nextRent)}`;
    buybackCost = def.houseCost * levels;
    buybackBreakdown = `Full build cost (${formatCurrency(buybackCost)}) required to buy and build ${levels === 5 ? '4 Houses + Hotel' : 'this building'} back later`;
    confirmLabel = `Yes, Sell for +${formatCurrency(cashNow)}`;
  } else {
    // liquidate_group_and_mortgage
    heading = `Are you sure? Sell ${def.groupLabel} buildings & mortgage ${def.name}?`;
    subheading = `Official Rule: All ${groupBuildingStats.levels} building(s) on your ${def.groupLabel} color set must be sold at 50% before mortgaging ${def.name}.`;
    cashNow = groupBuildingStats.refund + def.mortgageValue;
    cashNowNote = `${formatCurrency(groupBuildingStats.refund)} from buildings + ${formatCurrency(def.mortgageValue)} mortgage`;
    lossAmount = groupBuildingStats.loss + def.transferInterestFee;
    lossBreakdown = `${formatCurrency(groupBuildingStats.loss)} permanent 50% loss on sold buildings + ${formatCurrency(def.transferInterestFee)} (10% mortgage interest penalty)`;
    rentImpact = `${def.name} rent drops from ${activeRentDisplay} → $0 while mortgaged`;
    buybackCost = def.unmortgageCost + groupBuildingStats.paid;
    buybackBreakdown = `${formatCurrency(def.unmortgageCost)} to unmortgage ${def.name} + ${formatCurrency(groupBuildingStats.paid)} to rebuild all ${groupBuildingStats.levels} ${def.groupLabel} building(s)`;
    confirmLabel = `Yes, Sell & Mortgage (+${formatCurrency(cashNow)})`;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Are you sure confirmation"
    >
      <div className="w-full max-w-lg vault-card-gold rounded-3xl overflow-hidden my-auto border-2 border-rose-400">
        {/* Property Color Header */}
        <div
          style={{ backgroundColor: def.colorHex, color: def.textOnColor }}
          className="px-5 py-3.5 flex items-center justify-between border-b-2 border-black/30"
        >
          <div className="font-extrabold text-sm uppercase tracking-wider">
            {def.groupLabel} • {def.name}
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-lg bg-black/20 hover:bg-black/35"
            aria-label="Close confirmation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 text-white">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/20 border-2 border-amber-400 text-amber-300 shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-display text-lg sm:text-xl font-extrabold leading-snug">
                {heading}
              </h3>
              <p className="text-xs sm:text-sm text-[#D7EBE2] mt-1">{subheading}</p>
            </div>
          </div>

          {/* 3 Crystal-Clear Financial Impact Cards */}
          <div className="space-y-3">
            {/* 1. Cash Received Today */}
            <div className="rounded-2xl bg-[#0B1712] border-2 border-emerald-400/50 p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-wider font-extrabold text-emerald-300">
                  Cash You Receive Now
                </div>
                <div className="text-xs text-[#D7EBE2] mt-0.5">{cashNowNote}</div>
              </div>
              <div className="font-currency text-2xl font-extrabold text-[#4ADE80] shrink-0">
                +{formatCurrency(cashNow)}
              </div>
            </div>

            {/* 2. Loss Incurred */}
            <div className="rounded-2xl bg-rose-950/60 border-2 border-rose-400/75 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs uppercase tracking-wider font-extrabold text-rose-300">
                  Loss Incurred
                </div>
                <div className="font-currency text-2xl font-extrabold text-rose-300 shrink-0">
                  -{formatCurrency(lossAmount)}
                </div>
              </div>
              <p className="text-xs sm:text-sm text-rose-100 font-medium">{lossBreakdown}</p>
              <p className="text-xs font-extrabold text-amber-300">{rentImpact}</p>
            </div>

            {/* 3. Amount Required to Get It Back */}
            <div className="rounded-2xl bg-[#0B1712] border-2 border-[#FFD15C]/75 p-3.5 space-y-1">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs uppercase tracking-wider font-extrabold text-[#FFD15C]">
                  Cost to Get It Back
                </div>
                <div className="font-currency text-2xl font-extrabold text-[#FFD15C] shrink-0">
                  {formatCurrency(buybackCost)}
                </div>
              </div>
              <p className="text-xs sm:text-sm text-[#E2F2EB] font-medium">{buybackBreakdown}</p>
            </div>
          </div>

          {/* Confirm vs Cancel Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="py-3.5 px-4 rounded-2xl bg-[#1A342A] border-2 border-white/25 text-white font-extrabold text-sm sm:text-base hover:border-[#FFD15C] transition"
            >
              Cancel — Keep It
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="py-3.5 px-4 rounded-2xl bg-rose-600 text-white font-extrabold text-sm sm:text-base hover:bg-rose-500 shadow-lg transition"
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const RentRow: React.FC<{ label: string; amount: number; active: boolean }> = ({
  label,
  amount,
  active,
}) => (
  <div
    className={`flex items-center justify-between px-2.5 py-1 rounded-lg ${
      active
        ? 'bg-[#FDE68A] text-[#78350F] font-extrabold border-2 border-[#D97706] shadow-xs'
        : 'text-[#1E293B] font-medium'
    }`}
  >
    <span className="font-sans">{label}</span>
    <span className="font-extrabold">{formatCurrency(amount)}</span>
  </div>
);
