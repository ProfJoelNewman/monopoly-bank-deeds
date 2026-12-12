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
  compact?: boolean;
  onDispatch?: (action: GameAction) => void;
}

export const DeedCard: React.FC<DeedCardProps> = ({
  propertyId,
  gameState,
  viewerPlayerId,
  allowManage = false,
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
      className={`rounded-xl border transition overflow-hidden ${
        ps.mortgaged
          ? 'bg-[#141D1A]/75 border-rose-500/40'
          : 'bg-[#141D1A] border-white/10 hover:border-[#D4AF37]/40'
      }`}
    >
      {/* Deed Color Band Header */}
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        style={{ backgroundColor: def.colorHex, color: def.textOnColor }}
        className="w-full px-3.5 py-2.5 flex items-center justify-between text-left"
      >
        <div className="min-w-0 pr-2">
          <div className="text-[10px] uppercase tracking-wider font-bold opacity-80">
            {def.groupLabel} {hasMonopoly && !ps.mortgaged ? '• FULL SET' : ''}
          </div>
          <div className="font-bold text-sm truncate">{def.name}</div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Building Pips */}
          {ps.buildings === 5 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-950/85 text-[#F3D678] border border-[#D4AF37] text-[11px] font-bold">
              <Building2 className="w-3 h-3" /> HOTEL
            </span>
          )}
          {ps.buildings >= 1 && ps.buildings <= 4 && (
            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-950/85 text-emerald-300 border border-emerald-400/50 text-[11px] font-bold">
              {Array.from({ length: ps.buildings }).map((_, idx) => (
                <Home key={idx} className="w-3 h-3 fill-emerald-400 text-emerald-950" />
              ))}
              <span className="ml-0.5 font-currency">{ps.buildings}H</span>
            </span>
          )}
          {ps.mortgaged && (
            <span className="px-2 py-0.5 rounded-full bg-rose-950 text-rose-200 border border-rose-400/60 text-[10px] font-extrabold tracking-wider">
              MORTGAGED
            </span>
          )}
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {/* Summary Bar Always Visible */}
      <div className="px-3.5 py-2 bg-[#0D1311]/60 border-b border-white/5 flex items-center justify-between text-xs">
        <div className="text-[#98ABA4]">
          {owner ? (
            <span>
              Owner: <strong className="text-[#F5F7F6]">{owner.name}</strong>
            </span>
          ) : (
            <span>
              List Price:{' '}
              <strong className="font-currency text-[#D4AF37]">{formatCurrency(def.price)}</strong>
            </span>
          )}
        </div>
        <div className="font-currency font-semibold">
          {ps.mortgaged ? (
            <span className="text-rose-400">Rent $0 (Mortgaged)</span>
          ) : def.kind === 'utility' ? (
            <span className="text-[#D4AF37]">
              {hasMonopoly ? '10× Dice' : ps.ownerId ? '4× Dice' : '4× / 10× Dice'}
            </span>
          ) : (
            <span className="text-emerald-400">
              Rent: {formatCurrency(ps.ownerId ? currentRent.amount : def.rents[0])}
            </span>
          )}
        </div>
      </div>

      {/* Expanded Official Rent Schedule & Controls */}
      {expanded && (
        <div className="p-3.5 space-y-3 text-xs">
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
            <div className="space-y-1 text-[#C9D6D1]">
              <div className="flex justify-between py-0.5">
                <span>1 Utility Owned</span>
                <span className="font-currency font-semibold text-[#D4AF37]">4 × Dice Roll</span>
              </div>
              <div className="flex justify-between py-0.5">
                <span>Both Utilities Owned</span>
                <span className="font-currency font-semibold text-[#D4AF37]">10 × Dice Roll</span>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-white/10 grid grid-cols-3 gap-2 text-[11px] text-[#98ABA4]">
            <div>
              <span className="block">Price</span>
              <strong className="font-currency text-[#F5F7F6]">{formatCurrency(def.price)}</strong>
            </div>
            <div>
              <span className="block">Mortgage</span>
              <strong className="font-currency text-[#F5F7F6]">
                {formatCurrency(def.mortgageValue)}
              </strong>
            </div>
            <div>
              <span className="block">{def.houseCost > 0 ? 'Build Cost' : 'Unmortgage'}</span>
              <strong className="font-currency text-[#F5F7F6]">
                {formatCurrency(def.houseCost > 0 ? def.houseCost : def.unmortgageCost)}
              </strong>
            </div>
          </div>

          {/* Direct Property Management Buttons (Build / Sell / Mortgage / Unmortgage) */}
          {allowManage && onDispatch && ps.ownerId === activeActorId && (
            <div className="pt-2 border-t border-white/10 space-y-2">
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
                    className="py-2 px-2.5 rounded-lg font-semibold text-xs border transition disabled:opacity-40 disabled:cursor-not-allowed bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25"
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
                      className="py-2 px-2.5 rounded-lg font-semibold text-xs border bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25 transition"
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
                      className="py-2 px-2.5 rounded-lg font-semibold text-xs border transition disabled:opacity-40 disabled:cursor-not-allowed bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25"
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
                  className="w-full py-2 px-3 rounded-lg font-semibold text-xs border transition flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed bg-rose-500/10 border-rose-500/30 text-rose-300 hover:bg-rose-500/20"
                >
                  <Lock className="w-3.5 h-3.5" />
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
                  className="w-full py-2 px-3 rounded-lg font-semibold text-xs border transition flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed bg-[#D4AF37]/15 border-[#D4AF37]/40 text-[#F3D678] hover:bg-[#D4AF37]/25"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Unmortgage ({formatCurrency(def.unmortgageCost)} incl. 10%)
                </button>
              )}

              {(!buildCheck.allowed && buildCheck.reason && def.kind === 'street' && ps.buildings < 5) && (
                <p className="text-[11px] text-[#98ABA4] italic">{buildCheck.reason}</p>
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
    className={`flex items-center justify-between px-2 py-0.5 rounded ${
      active
        ? 'bg-[#D4AF37]/20 text-[#F3D678] font-bold border border-[#D4AF37]/40'
        : 'text-[#C9D6D1]'
    }`}
  >
    <span className="font-sans">{label}</span>
    <span>{formatCurrency(amount)}</span>
  </div>
);
