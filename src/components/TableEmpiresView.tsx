import React, { useMemo, useState } from 'react';
import { Building2, Crown, HandCoins, Home, Layers, Users } from 'lucide-react';
import {
  GROUP_META,
  GROUP_ORDER,
  MONOPOLY_PROPERTIES,
  PLAYER_TOKENS,
  PROPERTIES_BY_GROUP,
} from '../data/properties';
import {
  calculatePlayerNetWorth,
  calculateRent,
  formatCurrency,
  getPlayerBuildingCounts,
  getPlayerProperties,
  ownsFullColorGroup,
} from '../engine/monopolyEngine';
import type { GameAction, GameState, PropertyGroup } from '../types/monopoly';
import { DeedCard } from './DeedCard';

interface TableEmpiresViewProps {
  gameState: GameState;
  viewerPlayerId?: string | null;
  focusedPlayerId?: string | null;
  onQuickPayRent?: (propertyId: string) => void;
  onDispatch?: (action: GameAction) => void;
}

export const TableEmpiresView: React.FC<TableEmpiresViewProps> = ({
  gameState,
  viewerPlayerId = null,
  focusedPlayerId = null,
  onQuickPayRent,
  onDispatch,
}) => {
  const [viewMode, setViewMode] = useState<'by_player' | 'by_color'>('by_player');
  const [playerFilter, setPlayerFilter] = useState<string>(focusedPlayerId ?? 'all');
  const [boardFilter, setBoardFilter] = useState<'all' | 'owned' | 'buildings' | 'unowned'>('all');
  const [inspectedPropId, setInspectedPropId] = useState<string | null>(null);

  const stats = useMemo(() => {
    let ownedCount = 0;
    let totalHouses = 0;
    let totalHotels = 0;
    for (const d of MONOPOLY_PROPERTIES) {
      const ps = gameState.properties[d.id];
      if (!ps) continue;
      if (ps.ownerId !== null) ownedCount += 1;
      if (ps.buildings === 5) totalHotels += 1;
      else if (ps.buildings >= 1) totalHouses += ps.buildings;
    }
    return { ownedCount, totalHouses, totalHotels };
  }, [gameState.properties]);

  const visiblePlayers = useMemo(() => {
    if (playerFilter === 'all') return gameState.players;
    const found = gameState.players.filter((p) => p.id === playerFilter);
    return found.length > 0 ? found : gameState.players;
  }, [gameState.players, playerFilter]);

  const viewer = viewerPlayerId
    ? gameState.players.find((p) => p.id === viewerPlayerId) ?? null
    : null;

  return (
    <div className="space-y-4">
      {/* Top Board Summary Strip */}
      <div className="vault-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="font-display text-lg sm:text-xl font-extrabold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-[#FFD15C]" />
              <span>Players, Cash &amp; Property Empires</span>
            </h3>
            <p className="text-xs sm:text-sm text-[#D7EBE2] mt-0.5">
              Live money balances, owned Title Deeds, and houses &amp; hotels across the table
            </p>
          </div>
        </div>

        {/* At-a-glance Board Counters */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl bg-[#0B1712] border border-white/15 py-2.5 px-2">
            <div className="text-xs font-bold text-[#D7EBE2]">Deeds Owned</div>
            <div className="font-currency text-lg sm:text-xl font-extrabold text-[#FFD15C]">
              {stats.ownedCount}/28
            </div>
          </div>
          <div className="rounded-2xl bg-[#0B1712] border border-emerald-400/35 py-2.5 px-2">
            <div className="text-xs font-bold text-emerald-300">Houses Built</div>
            <div className="font-currency text-lg sm:text-xl font-extrabold text-emerald-300">
              🏠 {stats.totalHouses}
            </div>
          </div>
          <div className="rounded-2xl bg-[#0B1712] border border-rose-400/35 py-2.5 px-2">
            <div className="text-xs font-bold text-rose-300">Hotels Built</div>
            <div className="font-currency text-lg sm:text-xl font-extrabold text-rose-300">
              🏨 {stats.totalHotels}
            </div>
          </div>
        </div>

        {/* Two-Way View Switcher: By Player vs. By Color Group */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#0B1712] p-1.5 border-2 border-white/15">
          <button
            type="button"
            onClick={() => setViewMode('by_player')}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition ${
              viewMode === 'by_player'
                ? 'bg-[#FFD15C] text-[#0B1712] shadow'
                : 'text-[#D7EBE2] hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            By Player &amp; Cash
          </button>
          <button
            type="button"
            onClick={() => setViewMode('by_color')}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition ${
              viewMode === 'by_color'
                ? 'bg-[#FFD15C] text-[#0B1712] shadow'
                : 'text-[#D7EBE2] hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            By Color Group (28)
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* VIEW MODE 1: BY PLAYER — EVERYONE'S CASH, PROPERTIES & HOUSES/HOTELS  */}
      {/* ===================================================================== */}
      {viewMode === 'by_player' && (
        <div className="space-y-4">
          {/* Quick Player Filter Pills */}
          {gameState.players.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setPlayerFilter('all')}
                className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold border-2 transition ${
                  playerFilter === 'all'
                    ? 'bg-[#FFD15C] text-[#0B1712] border-[#FFD15C]'
                    : 'bg-[#0B1712] text-[#D7EBE2] border-white/20'
                }`}
              >
                All Players ({gameState.players.length})
              </button>
              {gameState.players.map((p) => {
                const tok = PLAYER_TOKENS.find((t) => t.id === p.token);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPlayerFilter(p.id)}
                    className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold border-2 transition ${
                      playerFilter === p.id
                        ? 'bg-[#FFD15C] text-[#0B1712] border-[#FFD15C]'
                        : 'bg-[#0B1712] text-[#D7EBE2] border-white/20'
                    }`}
                  >
                    {tok?.emoji} {p.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Player Empire Cards */}
          {visiblePlayers.map((p) => {
            const tok = PLAYER_TOKENS.find((t) => t.id === p.token);
            const pDeeds = getPlayerProperties(gameState, p.id);
            const { houses, hotels } = getPlayerBuildingCounts(gameState, p.id);
            const worth = calculatePlayerNetWorth(gameState, p.id);
            const jailCards = Object.values(gameState.jailCards).filter((c) => c.ownerId === p.id);

            // Count completed color monopolies (excluding railroads/utilities or including streets)
            const streetGroups: PropertyGroup[] = [
              'brown',
              'light_blue',
              'pink',
              'orange',
              'red',
              'yellow',
              'green',
              'dark_blue',
            ];
            const completedSets = streetGroups.filter((g) =>
              ownsFullColorGroup(gameState, p.id, g),
            );

            return (
              <div
                key={p.id}
                style={{ borderLeftColor: p.accentColor, borderLeftWidth: '6px' }}
                className={`vault-card rounded-3xl p-4 sm:p-5 space-y-4 ${
                  p.isBankrupt ? 'opacity-60' : ''
                }`}
              >
                {/* Player Header: Name + Exact Cash + Net Worth */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-3xl shrink-0">{tok?.emoji}</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-extrabold text-lg sm:text-xl text-white truncate">
                          {p.name}
                        </h4>
                        {p.id === viewerPlayerId && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-400/25 border border-emerald-400 text-emerald-200 text-xs font-extrabold">
                            YOU
                          </span>
                        )}
                        {p.isBankrupt && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-500/30 border border-rose-400 text-rose-200 text-xs font-extrabold">
                            BANKRUPT
                          </span>
                        )}
                      </div>
                      <div className="text-xs sm:text-sm text-[#D7EBE2] font-currency font-semibold mt-0.5">
                        Total Net Worth: {formatCurrency(worth)}
                      </div>
                    </div>
                  </div>

                  {/* Cash Balance Readout */}
                  <div className="text-right shrink-0">
                    <div className="text-[11px] uppercase tracking-wider font-extrabold text-[#D7EBE2]">
                      Cash
                    </div>
                    <div className="font-currency text-2xl sm:text-3xl font-extrabold text-[#4ADE80]">
                      {formatCurrency(p.cash)}
                    </div>
                  </div>
                </div>

                {/* Building & Portfolio Badges */}
                <div className="flex flex-wrap gap-2 text-xs sm:text-sm font-extrabold">
                  <span className="px-3 py-1 rounded-xl bg-[#0B1712] border border-white/15 text-white">
                    📜 {pDeeds.length} {pDeeds.length === 1 ? 'Property' : 'Properties'}
                  </span>
                  <span
                    className={`px-3 py-1 rounded-xl border ${
                      houses > 0
                        ? 'bg-emerald-950 border-emerald-400 text-emerald-300'
                        : 'bg-[#0B1712] border-white/10 text-[#B8D4C8]'
                    }`}
                  >
                    🏠 {houses} {houses === 1 ? 'House' : 'Houses'}
                  </span>
                  <span
                    className={`px-3 py-1 rounded-xl border ${
                      hotels > 0
                        ? 'bg-rose-950 border-rose-400 text-rose-200'
                        : 'bg-[#0B1712] border-white/10 text-[#B8D4C8]'
                    }`}
                  >
                    🏨 {hotels} {hotels === 1 ? 'Hotel' : 'Hotels'}
                  </span>
                  {completedSets.length > 0 && (
                    <span className="px-3 py-1 rounded-xl bg-amber-500/20 border border-[#FFD15C] text-[#FFE08A] inline-flex items-center gap-1">
                      <Crown className="w-3.5 h-3.5" />
                      {completedSets.length} Full Color {completedSets.length === 1 ? 'Set' : 'Sets'}
                    </span>
                  )}
                  {jailCards.length > 0 && (
                    <span className="px-3 py-1 rounded-xl bg-[#0B1712] border border-[#FFD15C]/50 text-[#FFE08A]">
                      🎟️ {jailCards.length} Jail Free
                    </span>
                  )}
                </div>

                {/* Owned Properties List with Explicit Houses / Hotels */}
                {pDeeds.length === 0 ? (
                  <div className="rounded-2xl bg-[#0B1712]/70 border border-white/10 px-4 py-3 text-sm text-[#B8D4C8] italic">
                    No properties owned yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {GROUP_ORDER.map((group) => {
                      const groupDeeds = PROPERTIES_BY_GROUP[group].filter(
                        (d) => gameState.properties[d.id]?.ownerId === p.id,
                      );
                      if (groupDeeds.length === 0) return null;
                      const meta = GROUP_META[group];
                      const fullSet = ownsFullColorGroup(gameState, p.id, group);

                      return (
                        <div
                          key={group}
                          className="rounded-2xl bg-[#0B1712] border border-white/15 overflow-hidden"
                        >
                          {/* Group Mini-Header */}
                          <div className="px-3.5 py-1.5 bg-white/[0.04] border-b border-white/10 flex items-center justify-between text-xs font-extrabold">
                            <span className="flex items-center gap-2 text-white uppercase tracking-wider">
                              <span
                                className="w-3.5 h-3.5 rounded-sm border border-white/40"
                                style={{ backgroundColor: meta.colorHex }}
                              />
                              {meta.label} ({groupDeeds.length}/{meta.count})
                            </span>
                            {fullSet && group !== 'railroad' && group !== 'utility' && (
                              <span className="text-[#FFD15C]">★ FULL MONOPOLY</span>
                            )}
                          </div>

                          {/* Each Property Row */}
                          <div className="divide-y divide-white/10">
                            {groupDeeds.map((def) => {
                              const ps = gameState.properties[def.id]!;
                              const rentInfo = calculateRent(gameState, def.id, { diceRoll: 7 });
                              const isExpanded = inspectedPropId === def.id;

                              return (
                                <div key={def.id} className="p-3 space-y-2.5">
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setInspectedPropId(isExpanded ? null : def.id)
                                      }
                                      className="text-left min-w-0 flex-1"
                                    >
                                      <div className="font-extrabold text-sm sm:text-base text-white hover:text-[#FFD15C] transition">
                                        {def.name}
                                      </div>
                                      <div className="text-xs font-currency text-[#D7EBE2]">
                                        {ps.mortgaged
                                          ? 'Rent $0 (Mortgaged)'
                                          : def.kind === 'utility'
                                            ? fullSet
                                              ? 'Rent: 10× Dice Roll'
                                              : 'Rent: 4× Dice Roll'
                                            : `Current Rent: ${formatCurrency(rentInfo.amount)}`}
                                      </div>
                                    </button>

                                    {/* Visual Houses / Hotel / Mortgaged Badge */}
                                    <div className="flex items-center gap-2 shrink-0">
                                      <BuildingBadge
                                        buildings={ps.buildings}
                                        mortgaged={ps.mortgaged}
                                        isStreet={def.kind === 'street'}
                                      />

                                      {viewer &&
                                        !viewer.isBankrupt &&
                                        p.id !== viewer.id &&
                                        !ps.mortgaged &&
                                        onQuickPayRent && (
                                          <button
                                            type="button"
                                            onClick={() => onQuickPayRent(def.id)}
                                            className="px-2.5 py-1.5 rounded-xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-xs inline-flex items-center gap-1 hover:bg-[#FFE08A] shadow"
                                            title={`Pay rent on ${def.name}`}
                                          >
                                            <HandCoins className="w-3.5 h-3.5" />
                                            Pay Rent
                                          </button>
                                        )}
                                    </div>
                                  </div>

                                  {isExpanded && (
                                    <DeedCard
                                      propertyId={def.id}
                                      gameState={gameState}
                                      viewerPlayerId={viewerPlayerId}
                                      allowManage={viewerPlayerId === p.id}
                                      onDispatch={onDispatch}
                                    />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW MODE 2: BY COLOR GROUP — ALL 28 BOARD SPACES OWNERSHIP & HOUSES  */}
      {/* ===================================================================== */}
      {viewMode === 'by_color' && (
        <div className="space-y-4">
          {/* Filter Pills */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {[
              { id: 'all', label: 'All 28 Deeds' },
              { id: 'owned', label: `Owned (${stats.ownedCount})` },
              {
                id: 'buildings',
                label: `With Houses/Hotels`,
              },
              { id: 'unowned', label: `Unowned (${28 - stats.ownedCount})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() =>
                  setBoardFilter(f.id as 'all' | 'owned' | 'buildings' | 'unowned')
                }
                className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold border-2 transition ${
                  boardFilter === f.id
                    ? 'bg-[#FFD15C] text-[#0B1712] border-[#FFD15C]'
                    : 'bg-[#0B1712] text-[#D7EBE2] border-white/20'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {GROUP_ORDER.map((group) => {
            const props = PROPERTIES_BY_GROUP[group].filter((d) => {
              const ps = gameState.properties[d.id];
              if (!ps) return false;
              if (boardFilter === 'owned') return ps.ownerId !== null;
              if (boardFilter === 'unowned') return ps.ownerId === null;
              if (boardFilter === 'buildings') return ps.buildings > 0;
              return true;
            });
            if (props.length === 0) return null;

            const meta = GROUP_META[group];
            return (
              <div
                key={group}
                className="vault-card rounded-3xl overflow-hidden"
              >
                <div
                  style={{ backgroundColor: meta.colorHex, color: meta.textOnColor }}
                  className="px-4 py-2.5 font-extrabold text-sm sm:text-base flex items-center justify-between border-b-2 border-black/25"
                >
                  <span>{meta.label}</span>
                  <span className="text-xs uppercase tracking-wider opacity-90">
                    {PROPERTIES_BY_GROUP[group].filter((d) => gameState.properties[d.id]?.ownerId).length}
                    /{meta.count} Owned
                  </span>
                </div>

                <div className="divide-y divide-white/10">
                  {props.map((def) => {
                    const ps = gameState.properties[def.id]!;
                    const owner = ps.ownerId
                      ? gameState.players.find((p) => p.id === ps.ownerId)
                      : null;
                    const ownerTok = PLAYER_TOKENS.find((t) => t.id === owner?.token);
                    const rentInfo = calculateRent(gameState, def.id, { diceRoll: 7 });
                    const isExpanded = inspectedPropId === def.id;

                    return (
                      <div key={def.id} className="p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setInspectedPropId(isExpanded ? null : def.id)}
                            className="text-left min-w-0 flex-1"
                          >
                            <div className="font-extrabold text-base text-white hover:text-[#FFD15C]">
                              {def.name}{' '}
                              <span className="text-xs font-normal text-[#B8D4C8]">
                                (#{def.boardPosition})
                              </span>
                            </div>
                            <div className="text-xs sm:text-sm mt-0.5 flex items-center gap-2 flex-wrap">
                              {owner ? (
                                <span className="font-bold text-[#FFE08A]">
                                  {ownerTok?.emoji} {owner.name} (Cash: {formatCurrency(owner.cash)})
                                </span>
                              ) : (
                                <span className="text-[#D7EBE2]">
                                  🏦 Unowned • List{' '}
                                  <strong className="font-currency text-[#FFD15C]">
                                    {formatCurrency(def.price)}
                                  </strong>
                                </span>
                              )}
                              {owner && !ps.mortgaged && (
                                <span className="font-currency text-emerald-300 font-bold">
                                  •{' '}
                                  {def.kind === 'utility'
                                    ? '4×/10× Dice'
                                    : `Rent ${formatCurrency(rentInfo.amount)}`}
                                </span>
                              )}
                            </div>
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            {owner ? (
                              <BuildingBadge
                                buildings={ps.buildings}
                                mortgaged={ps.mortgaged}
                                isStreet={def.kind === 'street'}
                              />
                            ) : (
                              viewer &&
                              !viewer.isBankrupt &&
                              onDispatch && (
                                <button
                                  type="button"
                                  disabled={(gameState.propertyPurchaseRequests ?? []).some(
                                    (r) =>
                                      r.playerId === viewer.id && r.propertyId === def.id,
                                  )}
                                  onClick={() =>
                                    onDispatch({
                                      type: 'REQUEST_PROPERTY_PURCHASE',
                                      playerId: viewer.id,
                                      propertyId: def.id,
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-xs hover:bg-[#FFE08A] disabled:opacity-45 shadow"
                                >
                                  {(gameState.propertyPurchaseRequests ?? []).some(
                                    (r) =>
                                      r.playerId === viewer.id && r.propertyId === def.id,
                                  )
                                    ? '⏳ Requested'
                                    : `Request Buy (${formatCurrency(def.price)})`}
                                </button>
                              )
                            )}
                          </div>
                        </div>

                        {isExpanded && (
                          <DeedCard
                            propertyId={def.id}
                            gameState={gameState}
                            viewerPlayerId={viewerPlayerId}
                            allowManage={viewerPlayerId !== null && ps.ownerId === viewerPlayerId}
                            allowRequestPurchase={Boolean(viewer && !viewer.isBankrupt)}
                            onDispatch={onDispatch}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const BuildingBadge: React.FC<{
  buildings: 0 | 1 | 2 | 3 | 4 | 5;
  mortgaged: boolean;
  isStreet: boolean;
}> = ({ buildings, mortgaged, isStreet }) => {
  if (mortgaged) {
    return (
      <span className="px-2.5 py-1 rounded-lg bg-rose-950 border border-rose-400 text-rose-200 text-xs font-extrabold">
        MORTGAGED
      </span>
    );
  }
  if (buildings === 5) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-700 border border-rose-300 text-white text-xs font-extrabold shadow">
        <Building2 className="w-3.5 h-3.5" /> 1 HOTEL
      </span>
    );
  }
  if (buildings >= 1 && buildings <= 4) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-800 border border-emerald-300 text-white text-xs font-extrabold shadow">
        {Array.from({ length: buildings }).map((_, i) => (
          <Home key={i} className="w-3.5 h-3.5 fill-emerald-300 text-emerald-950" />
        ))}
        <span className="font-currency">
          {buildings} {buildings === 1 ? 'House' : 'Houses'}
        </span>
      </span>
    );
  }
  if (!isStreet) {
    return (
      <span className="px-2.5 py-1 rounded-lg bg-white/10 text-[#D7EBE2] text-xs font-bold">
        Active
      </span>
    );
  }
  return (
    <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[#B8D4C8] text-xs font-semibold">
      0 Houses
    </span>
  );
};
