import React, { useState } from 'react';
import { Building2, ChevronDown, ChevronUp, Home, Lock, Unlock } from 'lucide-react';
import { PROPERTY_BY_ID } from '../data/properties';
import {
  calculateRent,
  canBuildOnProperty,
  canMortgageProperty,
  canSellBuildingOnProperty,
  canUnmortgageProperty,
  formatCurrency,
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

  return (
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
                <span className="font-currency font-extrabold text-[#0F172A]">10 × Dice Roll</span>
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

          {/* Direct Property Management Buttons (High-Contrast Tactile Buttons) */}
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
                      onClick={() =>
                        onDispatch({
                          type: 'SELL_BUILDING',
                          playerId: activeActorId,
                          propertyId: def.id,
                          liquidateFullHotel: true,
                        })
                      }
                      className="py-2.5 px-3 rounded-xl font-extrabold text-xs sm:text-sm bg-amber-600 text-white hover:bg-amber-500 transition shadow-sm"
                    >
                      Liquidate Hotel (+{formatCurrency(Math.floor(def.houseCost / 2) * 5)})
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!sellCheck.allowed}
                      title={sellCheck.reason}
                      onClick={() =>
                        onDispatch({
                          type: 'SELL_BUILDING',
                          playerId: activeActorId,
                          propertyId: def.id,
                        })
                      }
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
                  disabled={!mortCheck.allowed}
                  title={mortCheck.reason}
                  onClick={() =>
                    onDispatch({
                      type: 'MORTGAGE_PROPERTY',
                      playerId: activeActorId,
                      propertyId: def.id,
                    })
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

              {!buildCheck.allowed && buildCheck.reason && def.kind === 'street' && ps.buildings < 5 && (
                <p className="text-xs text-[#475569] font-medium italic">{buildCheck.reason}</p>
              )}
            </div>
          )}
        </div>
      )}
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
