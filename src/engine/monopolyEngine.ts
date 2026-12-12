import {
  MONOPOLY_PROPERTIES,
  PLAYER_TOKENS,
  PROPERTIES_BY_GROUP,
  PROPERTY_BY_ID,
} from '../data/properties';
import type {
  GameAction,
  GameSnapshotCore,
  GameState,
  HouseRules,
  JailCardId,
  JailCardState,
  LedgerCategory,
  LedgerEntry,
  MortgageTransferMode,
  Player,
  PlayerTokenId,
  PropertyGroup,
  PropertyState,
  TradeOffer,
} from '../types/monopoly';

export const MAX_BANK_HOUSES = 32;
export const MAX_BANK_HOTELS = 12;
export const MAX_UNDO_HISTORY = 35;

export const DEFAULT_HOUSE_RULES: HouseRules = {
  startingCash: 1500,
  passGoAmount: 200,
  landOnGoDouble: false,
  passGoPlayerMode: 'request_approval',
  freeParkingMode: 'jackpot',
  freeParkingSeed: 0,
  evenBuilding: true,
  enforceBuildingSupply: true,
  requireBankerApprovalForFreeParking: true,
};

export interface EngineResult {
  ok: boolean;
  state: GameState;
  error?: string;
  shortfall?: number;
  notice?: string;
}

export function generateId(prefix = 'id', len = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < len; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let code = '';
  for (let i = 0; i < len; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return prefix ? `${prefix}_${code}` : code;
}

export function generateRoomCode(): string {
  return generateId('', 5);
}

export function formatCurrency(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}$${Math.abs(Math.round(amount)).toLocaleString('en-US')}`;
}

export function createInitialProperties(): Record<string, PropertyState> {
  const map: Record<string, PropertyState> = {};
  for (const def of MONOPOLY_PROPERTIES) {
    map[def.id] = {
      propertyId: def.id,
      ownerId: null,
      mortgaged: false,
      buildings: 0,
    };
  }
  return map;
}

export function createInitialJailCards(): Record<JailCardId, JailCardState> {
  return {
    chance_goojf: {
      id: 'chance_goojf',
      label: 'Chance: Get Out of Jail Free',
      ownerId: null,
    },
    chest_goojf: {
      id: 'chest_goojf',
      label: 'Community Chest: Get Out of Jail Free',
      ownerId: null,
    },
  };
}

export function createInitialGameState(
  roomCode = generateRoomCode(),
  customRules?: Partial<HouseRules>,
): GameState {
  const rules: HouseRules = { ...DEFAULT_HOUSE_RULES, ...customRules };
  const now = Date.now();
  return {
    roomCode: roomCode.toUpperCase(),
    createdAt: now,
    updatedAt: now,
    version: 1,
    status: 'lobby',
    winnerId: null,
    players: [],
    properties: createInitialProperties(),
    jailCards: createInitialJailCards(),
    freeParkingPot: rules.freeParkingMode === 'jackpot' ? Math.max(0, rules.freeParkingSeed) : 0,
    bankHouses: MAX_BANK_HOUSES,
    bankHotels: MAX_BANK_HOTELS,
    rules,
    trades: [],
    rentRequests: [],
    freeParkingRequests: [],
    payoutRequests: [],
    propertyPurchaseRequests: [],
    activeAuction: null,
    ledger: [
      {
        id: generateId('ldg'),
        timestamp: now,
        category: 'setup',
        summary: `Bank Vault opened for Room ${roomCode.toUpperCase()} (${formatCurrency(rules.startingCash)} starting cash)`,
      },
    ],
    undoStack: [],
  };
}

function cloneSnapshot(state: GameState): GameSnapshotCore {
  return structuredClone({
    players: state.players,
    properties: state.properties,
    jailCards: state.jailCards,
    freeParkingPot: state.freeParkingPot,
    bankHouses: state.bankHouses,
    bankHotels: state.bankHotels,
    rules: state.rules,
    trades: state.trades,
    rentRequests: state.rentRequests,
    freeParkingRequests: state.freeParkingRequests ?? [],
    payoutRequests: state.payoutRequests ?? [],
    propertyPurchaseRequests: state.propertyPurchaseRequests ?? [],
    activeAuction: state.activeAuction,
  });
}

function pushUndoAndLedger(
  prevState: GameState,
  nextCore: GameSnapshotCore,
  entry: Omit<LedgerEntry, 'id' | 'timestamp'>,
  statusOverride?: GameState['status'],
): GameState {
  const now = Date.now();
  const undoEntry = {
    id: generateId('undo'),
    label: entry.summary,
    timestamp: now,
    snapshot: cloneSnapshot(prevState),
  };

  const activePlayers = nextCore.players.filter((p) => !p.isBankrupt);
  let status = statusOverride ?? prevState.status;
  let winnerId = prevState.winnerId;

  if (nextCore.players.length >= 2 && activePlayers.length === 1 && status === 'active') {
    status = 'finished';
    winnerId = activePlayers[0].id;
  } else if (activePlayers.length > 1 && status === 'finished') {
    status = 'active';
    winnerId = null;
  }

  return {
    ...prevState,
    ...nextCore,
    status,
    winnerId,
    updatedAt: now,
    version: prevState.version + 1,
    ledger: [
      {
        id: generateId('ldg'),
        timestamp: now,
        ...entry,
      },
      ...prevState.ledger,
    ].slice(0, 250),
    undoStack: [undoEntry, ...prevState.undoStack].slice(0, MAX_UNDO_HISTORY),
  };
}

// ============================================================================
// Pure Monopoly Rule Queries & Calculators
// ============================================================================

export function ownsFullColorGroup(
  state: Pick<GameState, 'properties'>,
  playerId: string,
  group: PropertyGroup,
): boolean {
  const groupDefs = PROPERTIES_BY_GROUP[group];
  if (!groupDefs || groupDefs.length === 0) return false;
  return groupDefs.every((d) => state.properties[d.id]?.ownerId === playerId);
}

export function groupHasAnyBuildings(
  state: Pick<GameState, 'properties'>,
  group: PropertyGroup,
): boolean {
  return PROPERTIES_BY_GROUP[group].some((d) => (state.properties[d.id]?.buildings ?? 0) > 0);
}

export function groupHasAnyMortgaged(
  state: Pick<GameState, 'properties'>,
  group: PropertyGroup,
): boolean {
  return PROPERTIES_BY_GROUP[group].some((d) => Boolean(state.properties[d.id]?.mortgaged));
}

export function getPlayerProperties(
  state: Pick<GameState, 'properties'>,
  playerId: string,
): PropertyState[] {
  return MONOPOLY_PROPERTIES.map((d) => state.properties[d.id]).filter(
    (ps) => ps && ps.ownerId === playerId,
  );
}

export function getPlayerBuildingCounts(
  state: Pick<GameState, 'properties'>,
  playerId: string,
): { houses: number; hotels: number } {
  let houses = 0;
  let hotels = 0;
  for (const ps of getPlayerProperties(state, playerId)) {
    if (ps.buildings === 5) hotels += 1;
    else if (ps.buildings >= 1 && ps.buildings <= 4) houses += ps.buildings;
  }
  return { houses, hotels };
}

export function calculateStreetRepairsTotal(
  state: Pick<GameState, 'properties'>,
  playerId: string,
  perHouse: number,
  perHotel: number,
): { houses: number; hotels: number; total: number } {
  const { houses, hotels } = getPlayerBuildingCounts(state, playerId);
  return {
    houses,
    hotels,
    total: Math.max(0, Math.round(houses * perHouse + hotels * perHotel)),
  };
}

/**
 * Official Monopoly Total Net Worth (also used for classic 10% Income Tax):
 * Cash + Printed Price of unmortgaged deeds + Mortgage Value of mortgaged deeds + Building purchase cost.
 */
export function calculatePlayerNetWorth(
  state: Pick<GameState, 'players' | 'properties'>,
  playerId: string,
): number {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return 0;
  let total = player.cash;
  for (const ps of getPlayerProperties(state, playerId)) {
    const def = PROPERTY_BY_ID[ps.propertyId];
    if (!def) continue;
    total += ps.mortgaged ? def.mortgageValue : def.price;
    if (ps.buildings > 0 && def.houseCost > 0) {
      total += ps.buildings * def.houseCost;
    }
  }
  return total;
}

/**
 * Maximum immediate cash a player can raise without trading (Current Cash + 50% of buildings + Mortgage value of unmortgaged properties).
 */
export function calculatePlayerLiquidationValue(
  state: Pick<GameState, 'players' | 'properties'>,
  playerId: string,
): number {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return 0;
  let total = player.cash;
  for (const ps of getPlayerProperties(state, playerId)) {
    const def = PROPERTY_BY_ID[ps.propertyId];
    if (!def) continue;
    if (ps.buildings > 0 && def.houseCost > 0) {
      total += ps.buildings * Math.floor(def.houseCost / 2);
    }
    if (!ps.mortgaged) {
      total += def.mortgageValue;
    }
  }
  return total;
}

export interface RentCalculation {
  amount: number;
  breakdown: string;
  ownerId: string | null;
  isMortgaged: boolean;
  requiresDice: boolean;
}

export function calculateRent(
  state: Pick<GameState, 'properties'>,
  propertyId: string,
  opts?: { diceRoll?: number; chanceMultiplier?: boolean },
): RentCalculation {
  const def = PROPERTY_BY_ID[propertyId];
  const ps = state.properties[propertyId];
  if (!def || !ps || !ps.ownerId) {
    return {
      amount: 0,
      breakdown: 'Unowned property',
      ownerId: null,
      isMortgaged: false,
      requiresDice: false,
    };
  }

  if (ps.mortgaged) {
    return {
      amount: 0,
      breakdown: 'Mortgaged property — $0 rent owed',
      ownerId: ps.ownerId,
      isMortgaged: true,
      requiresDice: false,
    };
  }

  if (def.kind === 'street') {
    if (ps.buildings === 5) {
      return {
        amount: def.rents[5],
        breakdown: 'Hotel rent',
        ownerId: ps.ownerId,
        isMortgaged: false,
        requiresDice: false,
      };
    }
    if (ps.buildings >= 1 && ps.buildings <= 4) {
      return {
        amount: def.rents[ps.buildings],
        breakdown: `${ps.buildings} ${ps.buildings === 1 ? 'House' : 'Houses'} rent`,
        ownerId: ps.ownerId,
        isMortgaged: false,
        requiresDice: false,
      };
    }
    const hasMonopoly = ownsFullColorGroup(state, ps.ownerId, def.group);
    if (hasMonopoly) {
      return {
        amount: def.rents[0] * 2,
        breakdown: `Full ${def.groupLabel} Color Set (2× base rent)`,
        ownerId: ps.ownerId,
        isMortgaged: false,
        requiresDice: false,
      };
    }
    return {
      amount: def.rents[0],
      breakdown: 'Base unimproved rent',
      ownerId: ps.ownerId,
      isMortgaged: false,
      requiresDice: false,
    };
  }

  if (def.kind === 'railroad') {
    const ownedRailroads = PROPERTIES_BY_GROUP.railroad.filter(
      (r) => state.properties[r.id]?.ownerId === ps.ownerId,
    ).length;
    const count = Math.max(1, Math.min(4, ownedRailroads));
    const baseRent = def.rents[count - 1];
    const mult = opts?.chanceMultiplier ? 2 : 1;
    return {
      amount: baseRent * mult,
      breakdown: opts?.chanceMultiplier
        ? `${count} Railroad${count > 1 ? 's' : ''} owned × 2 (Chance Nearest RR)`
        : `${count} Railroad${count > 1 ? 's' : ''} owned`,
      ownerId: ps.ownerId,
      isMortgaged: false,
      requiresDice: false,
    };
  }

  // Utility
  const ownedUtilities = PROPERTIES_BY_GROUP.utility.filter(
    (u) => state.properties[u.id]?.ownerId === ps.ownerId,
  ).length;
  const multiplier = opts?.chanceMultiplier || ownedUtilities >= 2 ? 10 : 4;
  const dice = opts?.diceRoll ?? 0;
  if (!dice || dice < 2 || dice > 12) {
    return {
      amount: 0,
      breakdown: `Enter dice roll (2–12) × ${multiplier}`,
      ownerId: ps.ownerId,
      isMortgaged: false,
      requiresDice: true,
    };
  }
  return {
    amount: dice * multiplier,
    breakdown: opts?.chanceMultiplier
      ? `Dice ${dice} × 10 (Chance Nearest Utility)`
      : `Dice ${dice} × ${multiplier} (${ownedUtilities} ${ownedUtilities === 1 ? 'Utility' : 'Utilities'} owned)`,
    ownerId: ps.ownerId,
    isMortgaged: false,
    requiresDice: true,
  };
}

export function canBuildOnProperty(
  state: GameState,
  playerId: string,
  propertyId: string,
): { allowed: boolean; reason?: string; cost: number } {
  const def = PROPERTY_BY_ID[propertyId];
  const ps = state.properties[propertyId];
  const player = state.players.find((p) => p.id === playerId);
  if (!def || !ps || !player) return { allowed: false, reason: 'Invalid property or player', cost: 0 };
  if (player.isBankrupt) return { allowed: false, reason: 'Player is bankrupt', cost: 0 };
  if (def.kind !== 'street') return { allowed: false, reason: 'Cannot build on Railroads or Utilities', cost: 0 };
  if (ps.ownerId !== playerId) return { allowed: false, reason: 'You do not own this property', cost: def.houseCost };
  if (!ownsFullColorGroup(state, playerId, def.group)) {
    return { allowed: false, reason: `Must own all ${def.groupLabel} properties first`, cost: def.houseCost };
  }
  if (groupHasAnyMortgaged(state, def.group)) {
    return {
      allowed: false,
      reason: `Unmortgage all ${def.groupLabel} properties before building`,
      cost: def.houseCost,
    };
  }
  if (ps.buildings >= 5) {
    return { allowed: false, reason: 'Maximum 1 Hotel reached', cost: def.houseCost };
  }

  if (state.rules.evenBuilding) {
    const groupLevels = PROPERTIES_BY_GROUP[def.group].map(
      (d) => state.properties[d.id]?.buildings ?? 0,
    );
    const minLevel = Math.min(...groupLevels);
    if (ps.buildings > minLevel) {
      return {
        allowed: false,
        reason: `Even-Building Rule: build on your less-developed ${def.groupLabel} lot first`,
        cost: def.houseCost,
      };
    }
  }

  if (state.rules.enforceBuildingSupply) {
    if (ps.buildings === 4) {
      if (state.bankHotels < 1) {
        return { allowed: false, reason: 'Bank Hotel shortage (0 of 12 hotels available)', cost: def.houseCost };
      }
    } else {
      if (state.bankHouses < 1) {
        return { allowed: false, reason: 'Bank House shortage (0 of 32 houses available)', cost: def.houseCost };
      }
    }
  }

  if (player.cash < def.houseCost) {
    return {
      allowed: false,
      reason: `Insufficient cash (${formatCurrency(def.houseCost)} required)`,
      cost: def.houseCost,
    };
  }

  return { allowed: true, cost: def.houseCost };
}

export function canSellBuildingOnProperty(
  state: GameState,
  playerId: string,
  propertyId: string,
  liquidateFullHotel = false,
): { allowed: boolean; reason?: string; refund: number; requiresFullHotelLiquidation?: boolean } {
  const def = PROPERTY_BY_ID[propertyId];
  const ps = state.properties[propertyId];
  if (!def || !ps) return { allowed: false, reason: 'Invalid property', refund: 0 };
  if (def.kind !== 'street') return { allowed: false, reason: 'No buildings on this property', refund: 0 };
  if (ps.ownerId !== playerId) return { allowed: false, reason: 'You do not own this property', refund: 0 };
  if (ps.buildings <= 0) return { allowed: false, reason: 'No buildings to sell', refund: 0 };

  const halfHouse = Math.floor(def.houseCost / 2);

  if (ps.buildings === 5 && liquidateFullHotel) {
    return { allowed: true, refund: halfHouse * 5 };
  }

  if (state.rules.evenBuilding) {
    const groupLevels = PROPERTIES_BY_GROUP[def.group].map(
      (d) => state.properties[d.id]?.buildings ?? 0,
    );
    const maxLevel = Math.max(...groupLevels);
    if (ps.buildings < maxLevel) {
      return {
        allowed: false,
        reason: `Even-Building Rule: sell from your most-developed ${def.groupLabel} lot first`,
        refund: halfHouse,
      };
    }
  }

  if (ps.buildings === 5 && state.rules.enforceBuildingSupply && state.bankHouses < 4) {
    return {
      allowed: false,
      reason: `Bank only has ${state.bankHouses} house(s) left (4 required to downgrade Hotel). Liquidate full hotel instead.`,
      refund: halfHouse,
      requiresFullHotelLiquidation: true,
    };
  }

  return { allowed: true, refund: halfHouse };
}

export function canMortgageProperty(
  state: GameState,
  playerId: string,
  propertyId: string,
): { allowed: boolean; reason?: string; payout: number } {
  const def = PROPERTY_BY_ID[propertyId];
  const ps = state.properties[propertyId];
  if (!def || !ps) return { allowed: false, reason: 'Invalid property', payout: 0 };
  if (ps.ownerId !== playerId) return { allowed: false, reason: 'Not owned by player', payout: 0 };
  if (ps.mortgaged) return { allowed: false, reason: 'Property is already mortgaged', payout: 0 };
  if (def.kind === 'street' && groupHasAnyBuildings(state, def.group)) {
    return {
      allowed: false,
      reason: `Sell all buildings on ${def.groupLabel} properties before mortgaging`,
      payout: def.mortgageValue,
    };
  }
  return { allowed: true, payout: def.mortgageValue };
}

export function canUnmortgageProperty(
  state: GameState,
  playerId: string,
  propertyId: string,
): { allowed: boolean; reason?: string; cost: number } {
  const def = PROPERTY_BY_ID[propertyId];
  const ps = state.properties[propertyId];
  const player = state.players.find((p) => p.id === playerId);
  if (!def || !ps || !player) return { allowed: false, reason: 'Invalid property or player', cost: 0 };
  if (ps.ownerId !== playerId) return { allowed: false, reason: 'Not owned by player', cost: def.unmortgageCost };
  if (!ps.mortgaged) return { allowed: false, reason: 'Property is not mortgaged', cost: def.unmortgageCost };
  if (player.cash < def.unmortgageCost) {
    return {
      allowed: false,
      reason: `Insufficient cash (${formatCurrency(def.unmortgageCost)} required to unmortgage)`,
      cost: def.unmortgageCost,
    };
  }
  return { allowed: true, cost: def.unmortgageCost };
}

export function computeMortgageTransferCost(
  state: Pick<GameState, 'properties'>,
  propertyIds: string[],
  mode: MortgageTransferMode,
): number {
  let fee = 0;
  for (const pid of propertyIds) {
    const ps = state.properties[pid];
    const def = PROPERTY_BY_ID[pid];
    if (!ps || !def || !ps.mortgaged) continue;
    if (mode === 'pay_10_percent') fee += def.transferInterestFee;
    else if (mode === 'unmortgage_now') fee += def.unmortgageCost;
  }
  return fee;
}

// ============================================================================
// Main Authoritative Game Action Reducer
// ============================================================================

export function applyGameAction(state: GameState, action: GameAction): EngineResult {
  const fail = (error: string, shortfall?: number): EngineResult => ({
    ok: false,
    state,
    error,
    shortfall,
  });

  switch (action.type) {
    case 'START_GAME': {
      if (state.players.length < 2) {
        return fail('Add at least 2 players to start a Monopoly game.');
      }
      const core = cloneSnapshot(state);
      const next = pushUndoAndLedger(
        state,
        core,
        {
          category: 'setup',
          summary: `Game started with ${state.players.length} players!`,
        },
        'active',
      );
      return { ok: true, state: next };
    }

    case 'UPDATE_RULES': {
      const core = cloneSnapshot(state);
      const nextRules: HouseRules = {
        ...core.rules,
        ...action.rules,
      };
      if (nextRules.startingCash < 100) nextRules.startingCash = 100;
      if (nextRules.passGoAmount < 0) nextRules.passGoAmount = 0;
      if (nextRules.freeParkingSeed < 0) nextRules.freeParkingSeed = 0;
      core.rules = nextRules;

      // If still in lobby, adjust players' starting cash & Free Parking seed to match updated rules
      if (state.status === 'lobby') {
        for (const p of core.players) {
          p.cash = nextRules.startingCash;
        }
        core.freeParkingPot =
          nextRules.freeParkingMode === 'jackpot' ? nextRules.freeParkingSeed : 0;
      }

      const next = pushUndoAndLedger(state, core, {
        category: 'setup',
        summary: `Updated House Rules (${nextRules.freeParkingMode === 'jackpot' ? 'Free Parking Jackpot ON' : 'Classic Free Parking $0'}, Even Building ${nextRules.evenBuilding ? 'ON' : 'OFF'})`,
      });
      return { ok: true, state: next };
    }

    case 'ADD_PLAYER': {
      const trimmed = action.name.trim();
      if (!trimmed) return fail('Enter a player name.');
      if (state.players.length >= 8) return fail('Maximum 8 Monopoly players supported.');
      if (state.players.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
        return fail(`Player "${trimmed}" is already at the table.`);
      }

      const usedTokens = new Set(state.players.map((p) => p.token));
      const chosenToken: PlayerTokenId =
        action.token && !usedTokens.has(action.token)
          ? action.token
          : (PLAYER_TOKENS.find((t) => !usedTokens.has(t.id))?.id ?? 'top_hat');
      const tokenMeta = PLAYER_TOKENS.find((t) => t.id === chosenToken) ?? PLAYER_TOKENS[0];

      const newPlayer: Player = {
        id: action.playerId ?? generateId('p', 6),
        name: trimmed,
        token: chosenToken,
        accentColor: tokenMeta.accentColor,
        cash: state.rules.startingCash,
        isProxy: Boolean(action.isProxy),
        isBankrupt: false,
        bankruptTo: null,
        seatToken: action.seatToken ?? generateId('seat', 12),
        connected: !action.isProxy && Boolean(action.seatToken),
        lastSeenAt: Date.now(),
      };

      const core = cloneSnapshot(state);
      core.players.push(newPlayer);

      const next = pushUndoAndLedger(state, core, {
        category: 'setup',
        summary: `${tokenMeta.emoji} ${newPlayer.name} joined with ${formatCurrency(newPlayer.cash)}${newPlayer.isProxy ? ' (Banker-Managed Proxy)' : ''}`,
        amount: newPlayer.cash,
        fromLabel: 'Bank',
        toLabel: newPlayer.name,
      });
      return { ok: true, state: next };
    }

    case 'CLAIM_SEAT': {
      const idx = state.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1) return fail('Player seat not found.');
      const target = state.players[idx];
      if (!action.seatToken) return fail('Missing seat token.');

      const nextPlayers = state.players.map((p, i) =>
        i === idx
          ? {
              ...p,
              seatToken: action.forceRebind || p.isProxy || !p.connected ? action.seatToken : p.seatToken,
              isProxy: false,
              connected: true,
              lastSeenAt: Date.now(),
            }
          : p,
      );

      return {
        ok: true,
        state: {
          ...state,
          players: nextPlayers,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
        notice: `${target.name} connected`,
      };
    }

    case 'SET_PLAYER_CONNECTION': {
      const idx = state.players.findIndex((p) => p.id === action.playerId);
      if (idx === -1) return { ok: true, state };
      const nextPlayers = state.players.map((p, i) =>
        i === idx ? { ...p, connected: action.connected, lastSeenAt: Date.now() } : p,
      );
      return {
        ok: true,
        state: {
          ...state,
          players: nextPlayers,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
      };
    }

    case 'REMOVE_PLAYER': {
      const player = state.players.find((p) => p.id === action.playerId);
      if (!player) return fail('Player not found.');
      const core = cloneSnapshot(state);
      // Return any owned properties & buildings cleanly to Bank
      for (const ps of Object.values(core.properties)) {
        if (ps.ownerId === player.id) {
          if (ps.buildings === 5) {
            core.bankHotels = Math.min(MAX_BANK_HOTELS, core.bankHotels + 1);
          } else if (ps.buildings > 0) {
            core.bankHouses = Math.min(MAX_BANK_HOUSES, core.bankHouses + ps.buildings);
          }
          ps.ownerId = null;
          ps.mortgaged = false;
          ps.buildings = 0;
        }
      }
      for (const jc of Object.values(core.jailCards)) {
        if (jc.ownerId === player.id) jc.ownerId = null;
      }
      core.players = core.players.filter((p) => p.id !== player.id);
      core.trades = core.trades.filter(
        (t) => t.fromPlayerId !== player.id && t.toPlayerId !== player.id,
      );
      core.rentRequests = core.rentRequests.filter(
        (r) => r.landlordId !== player.id && r.tenantId !== player.id,
      );

      const next = pushUndoAndLedger(state, core, {
        category: 'setup',
        summary: `Removed ${player.name} from game and returned assets to Bank`,
      });
      return { ok: true, state: next };
    }

    case 'PASS_GO': {
      const core = cloneSnapshot(state);
      const player = core.players.find((p) => p.id === action.playerId);
      if (!player || player.isBankrupt) return fail('Invalid or bankrupt player.');
      const isDouble = Boolean(action.landedExact && core.rules.landOnGoDouble);
      const payout = isDouble ? core.rules.passGoAmount * 2 : core.rules.passGoAmount;
      player.cash += payout;
      // Clear any matching pending Pass GO request for this player
      core.payoutRequests = core.payoutRequests.filter(
        (r) => !(r.playerId === player.id && (r.kind === 'pass_go' || r.kind === 'land_go')),
      );

      const next = pushUndoAndLedger(state, core, {
        category: 'go',
        summary: `${player.name} collected ${formatCurrency(payout)} for ${isDouble ? 'Landing directly on GO (2×)' : 'Passing GO'}`,
        amount: payout,
        fromLabel: 'Bank',
        toLabel: player.name,
      });
      return { ok: true, state: next };
    }

    case 'REQUEST_PASS_GO': {
      if (state.rules.passGoPlayerMode === 'banker_only') {
        return fail('Pass GO is set to Banker-Only — ask the Banker to send your Pass GO salary.');
      }
      const player = state.players.find((p) => p.id === action.playerId);
      if (!player || player.isBankrupt) return fail('Invalid or bankrupt player.');
      const isDouble = Boolean(action.landedExact && state.rules.landOnGoDouble);
      const kind = isDouble ? 'land_go' : 'pass_go';
      const amount = isDouble ? state.rules.passGoAmount * 2 : state.rules.passGoAmount;
      const existing = (state.payoutRequests ?? []).some(
        (r) => r.playerId === player.id && r.kind === kind,
      );
      if (existing) {
        return {
          ok: true,
          state,
          notice: `Pass GO (${formatCurrency(amount)}) request is already waiting for Banker approval.`,
        };
      }
      const core = cloneSnapshot(state);
      core.payoutRequests.push({
        id: generateId('gpr'),
        createdAt: Date.now(),
        playerId: player.id,
        kind,
        amount,
        reason: isDouble ? 'Landed directly on GO (2×)' : 'Passed GO',
      });
      return {
        ok: true,
        state: {
          ...state,
          ...core,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
        notice: `Requested ${formatCurrency(amount)} (${isDouble ? 'Land on GO' : 'Pass GO'}) — waiting for Banker approval!`,
      };
    }

    case 'REQUEST_BANK_PAYOUT': {
      if (state.rules.passGoPlayerMode === 'banker_only') {
        return fail('Bank payouts are set to Banker-Only — ask the Banker to credit you.');
      }
      const amount = Math.round(action.amount);
      if (!Number.isFinite(amount) || amount <= 0) return fail('Amount must be greater than $0.');
      const player = state.players.find((p) => p.id === action.playerId);
      if (!player || player.isBankrupt) return fail('Invalid or bankrupt player.');

      const core = cloneSnapshot(state);
      const reason = action.reason.trim() || 'Chance / Community Chest payout';
      core.payoutRequests.push({
        id: generateId('bpr'),
        createdAt: Date.now(),
        playerId: player.id,
        kind: 'bank_card',
        amount,
        reason,
      });
      return {
        ok: true,
        state: {
          ...state,
          ...core,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
        notice: `Requested ${formatCurrency(amount)} (${reason}) — waiting for Banker approval!`,
      };
    }

    case 'APPROVE_BANK_PAYOUT': {
      const req = (state.payoutRequests ?? []).find((r) => r.id === action.requestId);
      if (!req) return fail('Payout request no longer pending.');
      const core = cloneSnapshot(state);
      const player = core.players.find((p) => p.id === req.playerId);
      core.payoutRequests = core.payoutRequests.filter((r) => r.id !== req.id);
      if (!player || player.isBankrupt) {
        return fail('Player is no longer active.');
      }
      player.cash += req.amount;
      const isGo = req.kind === 'pass_go' || req.kind === 'land_go';
      const next = pushUndoAndLedger(state, core, {
        category: isGo ? 'go' : 'bank_payout',
        summary: isGo
          ? `${player.name} collected ${formatCurrency(req.amount)} for ${req.reason} (Banker approved)`
          : `Bank paid ${player.name} ${formatCurrency(req.amount)} (${req.reason} — Banker approved)`,
        amount: req.amount,
        fromLabel: 'Bank',
        toLabel: player.name,
      });
      return { ok: true, state: next };
    }

    case 'DISMISS_BANK_PAYOUT': {
      const core = cloneSnapshot(state);
      core.payoutRequests = core.payoutRequests.filter((r) => r.id !== action.requestId);
      return {
        ok: true,
        state: {
          ...state,
          ...core,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
        notice: 'Request dismissed.',
      };
    }

    case 'BANK_PAY_PLAYER': {
      const amount = Math.round(action.amount);
      if (!Number.isFinite(amount) || amount <= 0) return fail('Amount must be greater than $0.');
      const core = cloneSnapshot(state);
      const player = core.players.find((p) => p.id === action.playerId);
      if (!player || player.isBankrupt) return fail('Invalid or bankrupt player.');
      player.cash += amount;

      const reason = action.reason.trim() || 'Bank payout';
      const next = pushUndoAndLedger(state, core, {
        category: action.category ?? 'bank_payout',
        summary: `Bank paid ${player.name} ${formatCurrency(amount)} (${reason})`,
        amount,
        fromLabel: 'Bank',
        toLabel: player.name,
      });
      return { ok: true, state: next };
    }

    case 'BANK_ADJUST_CASH': {
      const delta = Math.round(action.delta);
      if (!Number.isFinite(delta) || delta === 0) return fail('Adjustment amount cannot be $0.');
      const core = cloneSnapshot(state);
      const player = core.players.find((p) => p.id === action.playerId);
      if (!player) return fail('Player not found.');
      if (player.cash + delta < 0) {
        return fail(
          `${player.name} only has ${formatCurrency(player.cash)} — balance cannot go negative.`,
          Math.abs(player.cash + delta),
        );
      }
      player.cash += delta;
      const reason = action.reason.trim() || 'Banker adjustment';
      const next = pushUndoAndLedger(state, core, {
        category: 'adjustment',
        summary:
          delta > 0
            ? `Banker credited ${player.name} +${formatCurrency(delta)} (${reason})`
            : `Banker debited ${player.name} -${formatCurrency(Math.abs(delta))} (${reason})`,
        amount: Math.abs(delta),
        fromLabel: delta > 0 ? 'Bank' : player.name,
        toLabel: delta > 0 ? player.name : 'Bank',
      });
      return { ok: true, state: next };
    }

    case 'PLAYER_PAY_BANK_OR_FP': {
      const core = cloneSnapshot(state);
      const player = core.players.find((p) => p.id === action.playerId);
      if (!player || player.isBankrupt) return fail('Invalid or bankrupt player.');

      let computedAmount = Math.round(action.amount);
      if (action.taxType === 'income_tax_10pct') {
        computedAmount = Math.max(1, Math.round(calculatePlayerNetWorth(state, player.id) * 0.1));
      }

      if (!Number.isFinite(computedAmount) || computedAmount <= 0) {
        return fail('Payment amount must be greater than $0.');
      }
      if (player.cash < computedAmount) {
        return fail(
          `${player.name} needs ${formatCurrency(computedAmount)} but only has ${formatCurrency(player.cash)} cash. Sell buildings, mortgage deeds, or declare bankruptcy.`,
          computedAmount - player.cash,
        );
      }

      const routeToFp =
        action.destination === 'free_parking' ||
        (action.destination !== 'bank' && core.rules.freeParkingMode === 'jackpot');

      player.cash -= computedAmount;
      if (routeToFp) {
        core.freeParkingPot += computedAmount;
      }

      const destLabel = routeToFp ? 'Free Parking Pot' : 'Bank';
      const reason = action.reason.trim() || 'Tax / Fine';
      const next = pushUndoAndLedger(state, core, {
        category: routeToFp ? 'free_parking' : 'tax_fine',
        summary: `${player.name} paid ${formatCurrency(computedAmount)} to ${destLabel} (${reason})`,
        amount: computedAmount,
        fromLabel: player.name,
        toLabel: destLabel,
      });
      return { ok: true, state: next };
    }

    case 'PAY_STREET_REPAIRS': {
      const core = cloneSnapshot(state);
      const player = core.players.find((p) => p.id === action.playerId);
      if (!player || player.isBankrupt) return fail('Invalid or bankrupt player.');
      if (action.perHouse < 0 || action.perHotel < 0) return fail('Repair rates cannot be negative.');

      const { houses, hotels, total } = calculateStreetRepairsTotal(
        core,
        player.id,
        action.perHouse,
        action.perHotel,
      );

      const label =
        action.cardLabel?.trim() ||
        `Street Repairs (${formatCurrency(action.perHouse)}/house, ${formatCurrency(action.perHotel)}/hotel)`;

      if (total === 0) {
        const next = pushUndoAndLedger(state, core, {
          category: 'tax_fine',
          summary: `${player.name} drew ${label} — $0 owed (0 houses, 0 hotels)`,
          amount: 0,
          fromLabel: player.name,
          toLabel: 'Bank',
        });
        return { ok: true, state: next };
      }

      if (player.cash < total) {
        return fail(
          `${player.name} owes ${formatCurrency(total)} for ${houses} house(s) & ${hotels} hotel(s), but only has ${formatCurrency(player.cash)}.`,
          total - player.cash,
        );
      }

      const routeToFp =
        action.destination === 'free_parking' ||
        (action.destination !== 'bank' && core.rules.freeParkingMode === 'jackpot');

      player.cash -= total;
      if (routeToFp) core.freeParkingPot += total;
      const destLabel = routeToFp ? 'Free Parking Pot' : 'Bank';

      const next = pushUndoAndLedger(state, core, {
        category: routeToFp ? 'free_parking' : 'tax_fine',
        summary: `${player.name} paid ${formatCurrency(total)} to ${destLabel} for ${label} (${houses}H, ${hotels}Htl)`,
        amount: total,
        fromLabel: player.name,
        toLabel: destLabel,
      });
      return { ok: true, state: next };
    }

    case 'MULTI_PLAYER_CARD': {
      const perPlayer = Math.round(action.amountPerPlayer);
      if (!Number.isFinite(perPlayer) || perPlayer <= 0) {
        return fail('Amount per player must be greater than $0.');
      }
      const core = cloneSnapshot(state);
      const actor = core.players.find((p) => p.id === action.playerId);
      if (!actor || actor.isBankrupt) return fail('Invalid or bankrupt player.');

      const others = core.players.filter((p) => p.id !== actor.id && !p.isBankrupt);
      if (others.length === 0) return fail('No other active players in game.');

      if (action.direction === 'pay_each') {
        const totalOut = perPlayer * others.length;
        if (actor.cash < totalOut) {
          return fail(
            `${actor.name} needs ${formatCurrency(totalOut)} (${formatCurrency(perPlayer)} × ${others.length} players) but only has ${formatCurrency(actor.cash)}.`,
            totalOut - actor.cash,
          );
        }
        actor.cash -= totalOut;
        for (const o of others) o.cash += perPlayer;

        const next = pushUndoAndLedger(state, core, {
          category: 'p2p_cash',
          summary: `${actor.name} paid ${formatCurrency(perPlayer)} to each player (${formatCurrency(totalOut)} total — ${action.reason})`,
          amount: totalOut,
          fromLabel: actor.name,
          toLabel: 'All Players',
        });
        return { ok: true, state: next };
      } else {
        // collect_from_each (e.g. It's Your Birthday $10 from every player)
        const shortPlayer = others.find((o) => o.cash < perPlayer);
        if (shortPlayer) {
          return fail(
            `${shortPlayer.name} only has ${formatCurrency(shortPlayer.cash)} and cannot pay ${formatCurrency(perPlayer)} yet — have them raise cash first.`,
            perPlayer - shortPlayer.cash,
          );
        }
        const totalIn = perPlayer * others.length;
        for (const o of others) o.cash -= perPlayer;
        actor.cash += totalIn;

        const next = pushUndoAndLedger(state, core, {
          category: 'p2p_cash',
          summary: `${actor.name} collected ${formatCurrency(perPlayer)} from each player (${formatCurrency(totalIn)} total — ${action.reason})`,
          amount: totalIn,
          fromLabel: 'All Players',
          toLabel: actor.name,
        });
        return { ok: true, state: next };
      }
    }

    case 'REQUEST_FREE_PARKING': {
      if (state.freeParkingPot <= 0) return fail('Free Parking Pot is currently $0.');
      const player = state.players.find((p) => p.id === action.playerId);
      if (!player || player.isBankrupt) return fail('Invalid player.');
      if (!state.rules.requireBankerApprovalForFreeParking) {
        return applyGameAction(state, {
          type: 'CLAIM_FREE_PARKING',
          playerId: action.playerId,
          approvedByBanker: true,
        });
      }
      if (state.freeParkingRequests.some((r) => r.playerId === player.id)) {
        return { ok: true, state, notice: 'Free Parking claim already sent to Banker.' };
      }
      const core = cloneSnapshot(state);
      core.freeParkingRequests.push({
        id: generateId('fpr'),
        createdAt: Date.now(),
        playerId: player.id,
      });
      return {
        ok: true,
        state: {
          ...state,
          ...core,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
        notice: 'Free Parking claim sent to Banker for approval!',
      };
    }

    case 'DISMISS_FREE_PARKING_REQUEST': {
      const core = cloneSnapshot(state);
      core.freeParkingRequests = core.freeParkingRequests.filter((r) => r.id !== action.requestId);
      return {
        ok: true,
        state: {
          ...state,
          ...core,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
      };
    }

    case 'CLAIM_FREE_PARKING': {
      const core = cloneSnapshot(state);
      const player = core.players.find((p) => p.id === action.playerId);
      if (!player || player.isBankrupt) return fail('Invalid or bankrupt player.');
      if (core.freeParkingPot <= 0) return fail('Free Parking Pot is currently $0.');

      const potWon = core.freeParkingPot;
      player.cash += potWon;
      core.freeParkingPot =
        core.rules.freeParkingMode === 'jackpot' ? Math.max(0, core.rules.freeParkingSeed) : 0;
      core.freeParkingRequests = [];

      const next = pushUndoAndLedger(state, core, {
        category: 'free_parking',
        summary: `🅿️ ${player.name} claimed the Free Parking Vault of ${formatCurrency(potWon)}!`,
        amount: potWon,
        fromLabel: 'Free Parking',
        toLabel: player.name,
      });
      return { ok: true, state: next };
    }

    case 'BANK_SEED_FREE_PARKING': {
      const amt = Math.round(action.amount);
      if (!Number.isFinite(amt) || amt < 0) return fail('Free Parking amount cannot be negative.');
      const core = cloneSnapshot(state);
      core.freeParkingPot = action.mode === 'add' ? core.freeParkingPot + amt : amt;
      const next = pushUndoAndLedger(state, core, {
        category: 'free_parking',
        summary:
          action.mode === 'add'
            ? `Bank seeded +${formatCurrency(amt)} into Free Parking Vault (now ${formatCurrency(core.freeParkingPot)})`
            : `Bank set Free Parking Vault to ${formatCurrency(core.freeParkingPot)}`,
        amount: amt,
        fromLabel: 'Bank',
        toLabel: 'Free Parking',
      });
      return { ok: true, state: next };
    }

    case 'ISSUE_OR_BUY_PROPERTY': {
      const def = PROPERTY_BY_ID[action.propertyId];
      const core = cloneSnapshot(state);
      const ps = core.properties[action.propertyId];
      const player = core.players.find((p) => p.id === action.playerId);
      if (!def || !ps) return fail('Property not found.');
      if (!player || player.isBankrupt) return fail('Invalid or bankrupt player.');
      if (ps.ownerId !== null) {
        const currentOwner = core.players.find((p) => p.id === ps.ownerId)?.name ?? 'another player';
        return fail(`${def.name} is already owned by ${currentOwner}.`);
      }

      const price =
        action.priceOverride !== undefined ? Math.round(action.priceOverride) : def.price;
      if (!Number.isFinite(price) || price < 0) return fail('Purchase price cannot be negative.');
      if (player.cash < price) {
        return fail(
          `${player.name} needs ${formatCurrency(price)} to acquire ${def.name} but only has ${formatCurrency(player.cash)}.`,
          price - player.cash,
        );
      }

      player.cash -= price;
      ps.ownerId = player.id;
      ps.mortgaged = false;
      ps.buildings = 0;

      if (core.activeAuction?.propertyId === def.id) {
        core.activeAuction = null;
      }
      core.propertyPurchaseRequests = core.propertyPurchaseRequests.filter(
        (r) => r.propertyId !== def.id,
      );

      const isAuction = Boolean(action.isAuction);
      const summary = isAuction
        ? `🔨 ${player.name} won ${def.name} at auction for ${formatCurrency(price)}!`
        : price === 0
          ? `Bank granted ${def.name} title deed to ${player.name} ($0)`
          : `${player.name} purchased ${def.name} for ${formatCurrency(price)}`;

      const next = pushUndoAndLedger(state, core, {
        category: isAuction ? 'auction' : 'property_buy',
        summary,
        amount: price,
        fromLabel: player.name,
        toLabel: 'Bank',
        propertyIds: [def.id],
      });
      return { ok: true, state: next };
    }

    case 'REQUEST_PROPERTY_PURCHASE': {
      const def = PROPERTY_BY_ID[action.propertyId];
      const ps = state.properties[action.propertyId];
      const player = state.players.find((p) => p.id === action.playerId);
      if (!def || !ps) return fail('Property not found.');
      if (!player || player.isBankrupt) return fail('Invalid or bankrupt player.');
      if (ps.ownerId !== null) {
        const currentOwner = state.players.find((p) => p.id === ps.ownerId)?.name ?? 'another player';
        return fail(`${def.name} is already owned by ${currentOwner}.`);
      }
      if (player.cash < def.price) {
        return fail(
          `${player.name} needs ${formatCurrency(def.price)} to buy ${def.name} but only has ${formatCurrency(player.cash)}.`,
          def.price - player.cash,
        );
      }
      const alreadyPending = (state.propertyPurchaseRequests ?? []).some(
        (r) => r.playerId === player.id && r.propertyId === def.id,
      );
      if (alreadyPending) {
        return {
          ok: true,
          state,
          notice: `Purchase request for ${def.name} is already waiting for Banker verification.`,
        };
      }
      const core = cloneSnapshot(state);
      core.propertyPurchaseRequests.push({
        id: generateId('ppr'),
        createdAt: Date.now(),
        playerId: player.id,
        propertyId: def.id,
        price: def.price,
      });
      return {
        ok: true,
        state: {
          ...state,
          ...core,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
        notice: `Requested to buy ${def.name} (${formatCurrency(def.price)}) — waiting for Banker verification!`,
      };
    }

    case 'APPROVE_PROPERTY_PURCHASE': {
      const req = (state.propertyPurchaseRequests ?? []).find((r) => r.id === action.requestId);
      if (!req) return fail('Property purchase request no longer pending.');
      const def = PROPERTY_BY_ID[req.propertyId];
      const core = cloneSnapshot(state);
      const ps = core.properties[req.propertyId];
      const player = core.players.find((p) => p.id === req.playerId);
      if (!def || !ps || !player || player.isBankrupt) {
        return fail('Invalid property or player.');
      }
      if (ps.ownerId !== null) {
        core.propertyPurchaseRequests = core.propertyPurchaseRequests.filter(
          (r) => r.propertyId !== req.propertyId,
        );
        return fail(`${def.name} is already owned.`);
      }
      if (player.cash < req.price) {
        return fail(
          `${player.name} only has ${formatCurrency(player.cash)} (${formatCurrency(req.price)} required).`,
          req.price - player.cash,
        );
      }

      player.cash -= req.price;
      ps.ownerId = player.id;
      ps.mortgaged = false;
      ps.buildings = 0;
      core.propertyPurchaseRequests = core.propertyPurchaseRequests.filter(
        (r) => r.propertyId !== req.propertyId,
      );
      if (core.activeAuction?.propertyId === def.id) {
        core.activeAuction = null;
      }

      const next = pushUndoAndLedger(state, core, {
        category: 'property_buy',
        summary: `${player.name} purchased ${def.name} for ${formatCurrency(req.price)} (Banker verified)`,
        amount: req.price,
        fromLabel: player.name,
        toLabel: 'Bank',
        propertyIds: [def.id],
      });
      return { ok: true, state: next };
    }

    case 'DISMISS_PROPERTY_PURCHASE': {
      const core = cloneSnapshot(state);
      core.propertyPurchaseRequests = core.propertyPurchaseRequests.filter(
        (r) => r.id !== action.requestId,
      );
      return {
        ok: true,
        state: {
          ...state,
          ...core,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
        notice: 'Property purchase request dismissed.',
      };
    }

    case 'BANK_REASSIGN_PROPERTY': {
      const def = PROPERTY_BY_ID[action.propertyId];
      const core = cloneSnapshot(state);
      const ps = core.properties[action.propertyId];
      if (!def || !ps) return fail('Property not found.');
      if (action.newOwnerId !== null) {
        const newOwner = core.players.find((p) => p.id === action.newOwnerId);
        if (!newOwner || newOwner.isBankrupt) return fail('Target player is invalid or bankrupt.');
        ps.ownerId = newOwner.id;
        const next = pushUndoAndLedger(state, core, {
          category: 'adjustment',
          summary: `Banker assigned ${def.name} deed to ${newOwner.name}`,
          propertyIds: [def.id],
        });
        return { ok: true, state: next };
      } else {
        if (ps.buildings === 5) {
          core.bankHotels = Math.min(MAX_BANK_HOTELS, core.bankHotels + 1);
        } else if (ps.buildings > 0) {
          core.bankHouses = Math.min(MAX_BANK_HOUSES, core.bankHouses + ps.buildings);
        }
        ps.ownerId = null;
        ps.mortgaged = false;
        ps.buildings = 0;
        const next = pushUndoAndLedger(state, core, {
          category: 'adjustment',
          summary: `Banker returned ${def.name} deed to the Bank`,
          propertyIds: [def.id],
        });
        return { ok: true, state: next };
      }
    }

    case 'START_AUCTION': {
      const def = PROPERTY_BY_ID[action.propertyId];
      const ps = state.properties[action.propertyId];
      if (!def || !ps) return fail('Property not found.');
      if (ps.ownerId !== null) return fail('Only unowned Bank properties can be auctioned.');
      const core = cloneSnapshot(state);
      core.activeAuction = {
        id: generateId('auc'),
        propertyId: def.id,
        highBid: Math.max(0, Math.round(action.startingBid ?? 0)),
        highBidderId: null,
        startedAt: Date.now(),
        status: 'open',
      };
      return {
        ok: true,
        state: {
          ...state,
          ...core,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
      };
    }

    case 'PLACE_AUCTION_BID': {
      const auction = state.activeAuction;
      if (!auction || auction.status !== 'open') return fail('No active auction open.');
      const bidder = state.players.find((p) => p.id === action.playerId);
      if (!bidder || bidder.isBankrupt) return fail('Invalid or bankrupt bidder.');
      const bid = Math.round(action.bidAmount);
      if (!Number.isFinite(bid) || bid <= auction.highBid) {
        return fail(`Bid must exceed current high bid of ${formatCurrency(auction.highBid)}.`);
      }
      if (bidder.cash < bid) {
        return fail(
          `${bidder.name} only has ${formatCurrency(bidder.cash)} and cannot bid ${formatCurrency(bid)}.`,
          bid - bidder.cash,
        );
      }
      const core = cloneSnapshot(state);
      core.activeAuction = {
        ...auction,
        highBid: bid,
        highBidderId: bidder.id,
      };
      return {
        ok: true,
        state: {
          ...state,
          ...core,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
      };
    }

    case 'COMPLETE_AUCTION': {
      const auction = state.activeAuction;
      if (!auction) return fail('No active auction.');
      if (!auction.highBidderId || auction.highBid <= 0) {
        return fail('No bids have been placed yet.');
      }
      return applyGameAction(state, {
        type: 'ISSUE_OR_BUY_PROPERTY',
        playerId: auction.highBidderId,
        propertyId: auction.propertyId,
        priceOverride: auction.highBid,
        isAuction: true,
      });
    }

    case 'CANCEL_AUCTION': {
      const core = cloneSnapshot(state);
      core.activeAuction = null;
      return {
        ok: true,
        state: {
          ...state,
          ...core,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
      };
    }

    case 'PAY_RENT': {
      const def = PROPERTY_BY_ID[action.propertyId];
      const core = cloneSnapshot(state);
      const ps = core.properties[action.propertyId];
      const tenant = core.players.find((p) => p.id === action.tenantId);
      if (!def || !ps || !tenant || tenant.isBankrupt) return fail('Invalid tenant or property.');
      if (!ps.ownerId) return fail(`${def.name} is unowned — no rent is owed.`);
      if (ps.ownerId === tenant.id) return fail('You own this property — no rent owed to yourself.');

      const landlord = core.players.find((p) => p.id === ps.ownerId);
      if (!landlord || landlord.isBankrupt) return fail('Property owner is invalid or bankrupt.');

      const calc = calculateRent(core, def.id, {
        diceRoll: action.diceRoll,
        chanceMultiplier: action.chanceMultiplier,
      });

      if (calc.isMortgaged) {
        if (action.rentRequestId) {
          core.rentRequests = core.rentRequests.filter((r) => r.id !== action.rentRequestId);
        }
        const next = pushUndoAndLedger(state, core, {
          category: 'rent',
          summary: `${tenant.name} landed on ${def.name} (Mortgaged) — $0 rent owed to ${landlord.name}`,
          amount: 0,
          fromLabel: tenant.name,
          toLabel: landlord.name,
          propertyIds: [def.id],
        });
        return { ok: true, state: next };
      }

      if (calc.requiresDice && (!action.diceRoll || action.diceRoll < 2 || action.diceRoll > 12)) {
        return fail('Enter a valid 2-dice roll (2–12) to calculate Utility rent.');
      }

      if (tenant.cash < calc.amount) {
        return fail(
          `${tenant.name} owes ${formatCurrency(calc.amount)} rent to ${landlord.name} for ${def.name}, but only has ${formatCurrency(tenant.cash)}.`,
          calc.amount - tenant.cash,
        );
      }

      tenant.cash -= calc.amount;
      landlord.cash += calc.amount;
      if (action.rentRequestId) {
        core.rentRequests = core.rentRequests.filter((r) => r.id !== action.rentRequestId);
      } else {
        core.rentRequests = core.rentRequests.filter(
          (r) => !(r.tenantId === tenant.id && r.propertyId === def.id),
        );
      }

      const next = pushUndoAndLedger(state, core, {
        category: 'rent',
        summary: `${tenant.name} paid ${formatCurrency(calc.amount)} rent to ${landlord.name} for ${def.name} (${calc.breakdown})`,
        amount: calc.amount,
        fromLabel: tenant.name,
        toLabel: landlord.name,
        propertyIds: [def.id],
      });
      return { ok: true, state: next };
    }

    case 'REQUEST_RENT': {
      const def = PROPERTY_BY_ID[action.propertyId];
      const ps = state.properties[action.propertyId];
      const landlord = state.players.find((p) => p.id === action.landlordId);
      const tenant = state.players.find((p) => p.id === action.tenantId);
      if (!def || !ps || !landlord || !tenant) return fail('Invalid rent request parameters.');
      if (ps.ownerId !== landlord.id) return fail(`You do not own ${def.name}.`);
      if (landlord.id === tenant.id) return fail('Cannot request rent from yourself.');
      if (ps.mortgaged) return fail(`${def.name} is mortgaged — $0 rent can be collected.`);

      const calc = calculateRent(state, def.id, {
        diceRoll: action.diceRoll,
        chanceMultiplier: action.chanceMultiplier,
      });
      if (calc.requiresDice && (!action.diceRoll || action.diceRoll < 2 || action.diceRoll > 12)) {
        return fail('Enter the dice roll (2–12) for Utility rent request.');
      }

      const core = cloneSnapshot(state);
      core.rentRequests.unshift({
        id: generateId('rr'),
        createdAt: Date.now(),
        landlordId: landlord.id,
        tenantId: tenant.id,
        propertyId: def.id,
        diceRoll: action.diceRoll,
        chanceMultiplier: action.chanceMultiplier,
        amount: calc.amount,
        note: action.note?.trim() || calc.breakdown,
      });

      return {
        ok: true,
        state: {
          ...state,
          ...core,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
        notice: `Rent bill (${formatCurrency(calc.amount)}) sent to ${tenant.name}`,
      };
    }

    case 'DISMISS_RENT_REQUEST': {
      const core = cloneSnapshot(state);
      core.rentRequests = core.rentRequests.filter((r) => r.id !== action.requestId);
      return {
        ok: true,
        state: {
          ...state,
          ...core,
          updatedAt: Date.now(),
          version: state.version + 1,
        },
      };
    }

    case 'TRANSFER_CASH': {
      const amount = Math.round(action.amount);
      if (!Number.isFinite(amount) || amount <= 0) return fail('Transfer amount must exceed $0.');
      if (action.fromPlayerId === action.toPlayerId) return fail('Cannot send cash to yourself.');

      const core = cloneSnapshot(state);
      const sender = core.players.find((p) => p.id === action.fromPlayerId);
      const receiver = core.players.find((p) => p.id === action.toPlayerId);
      if (!sender || !receiver || sender.isBankrupt || receiver.isBankrupt) {
        return fail('Invalid or bankrupt player.');
      }
      if (sender.cash < amount) {
        return fail(
          `${sender.name} only has ${formatCurrency(sender.cash)} and cannot send ${formatCurrency(amount)}.`,
          amount - sender.cash,
        );
      }

      sender.cash -= amount;
      receiver.cash += amount;
      const memo = action.note?.trim();

      const next = pushUndoAndLedger(state, core, {
        category: 'p2p_cash',
        summary: `${sender.name} sent ${formatCurrency(amount)} to ${receiver.name}${memo ? ` (${memo})` : ''}`,
        amount,
        fromLabel: sender.name,
        toLabel: receiver.name,
      });
      return { ok: true, state: next };
    }

    case 'BUILD_PROPERTY': {
      const check = canBuildOnProperty(state, action.playerId, action.propertyId);
      if (!check.allowed) {
        const player = state.players.find((p) => p.id === action.playerId);
        const shortfall =
          player && player.cash < check.cost ? check.cost - player.cash : undefined;
        return fail(check.reason ?? 'Cannot build on property.', shortfall);
      }

      const def = PROPERTY_BY_ID[action.propertyId]!;
      const core = cloneSnapshot(state);
      const player = core.players.find((p) => p.id === action.playerId)!;
      const ps = core.properties[action.propertyId]!;

      player.cash -= def.houseCost;
      if (ps.buildings === 4) {
        // Upgrade 4 Houses -> 1 Hotel (returns 4 houses to Bank inventory!)
        ps.buildings = 5;
        if (core.rules.enforceBuildingSupply) {
          core.bankHotels -= 1;
          core.bankHouses = Math.min(MAX_BANK_HOUSES, core.bankHouses + 4);
        }
      } else {
        ps.buildings = (ps.buildings + 1) as 1 | 2 | 3 | 4;
        if (core.rules.enforceBuildingSupply) {
          core.bankHouses -= 1;
        }
      }

      const builtLabel = ps.buildings === 5 ? 'a Hotel 🏨' : `House #${ps.buildings} 🏠`;
      const next = pushUndoAndLedger(state, core, {
        category: 'building',
        summary: `${player.name} built ${builtLabel} on ${def.name} for ${formatCurrency(def.houseCost)}`,
        amount: def.houseCost,
        fromLabel: player.name,
        toLabel: 'Bank',
        propertyIds: [def.id],
      });
      return { ok: true, state: next };
    }

    case 'SELL_BUILDING': {
      const check = canSellBuildingOnProperty(
        state,
        action.playerId,
        action.propertyId,
        Boolean(action.liquidateFullHotel),
      );
      if (!check.allowed) return fail(check.reason ?? 'Cannot sell building.');

      const def = PROPERTY_BY_ID[action.propertyId]!;
      const core = cloneSnapshot(state);
      const player = core.players.find((p) => p.id === action.playerId)!;
      const ps = core.properties[action.propertyId]!;

      if (ps.buildings === 5 && action.liquidateFullHotel) {
        ps.buildings = 0;
        player.cash += check.refund;
        if (core.rules.enforceBuildingSupply) {
          core.bankHotels = Math.min(MAX_BANK_HOTELS, core.bankHotels + 1);
        }
        const next = pushUndoAndLedger(state, core, {
          category: 'building',
          summary: `${player.name} liquidated full Hotel on ${def.name} for ${formatCurrency(check.refund)}`,
          amount: check.refund,
          fromLabel: 'Bank',
          toLabel: player.name,
          propertyIds: [def.id],
        });
        return { ok: true, state: next };
      }

      if (ps.buildings === 5) {
        // Hotel -> 4 Houses
        ps.buildings = 4;
        player.cash += check.refund;
        if (core.rules.enforceBuildingSupply) {
          core.bankHotels = Math.min(MAX_BANK_HOTELS, core.bankHotels + 1);
          core.bankHouses -= 4;
        }
      } else {
        ps.buildings = (ps.buildings - 1) as 0 | 1 | 2 | 3;
        player.cash += check.refund;
        if (core.rules.enforceBuildingSupply) {
          core.bankHouses = Math.min(MAX_BANK_HOUSES, core.bankHouses + 1);
        }
      }

      const next = pushUndoAndLedger(state, core, {
        category: 'building',
        summary: `${player.name} sold 1 building on ${def.name} back to Bank for ${formatCurrency(check.refund)}`,
        amount: check.refund,
        fromLabel: 'Bank',
        toLabel: player.name,
        propertyIds: [def.id],
      });
      return { ok: true, state: next };
    }

    case 'MORTGAGE_PROPERTY': {
      const check = canMortgageProperty(state, action.playerId, action.propertyId);
      if (!check.allowed) return fail(check.reason ?? 'Cannot mortgage property.');

      const def = PROPERTY_BY_ID[action.propertyId]!;
      const core = cloneSnapshot(state);
      const player = core.players.find((p) => p.id === action.playerId)!;
      const ps = core.properties[action.propertyId]!;

      ps.mortgaged = true;
      player.cash += check.payout;

      const next = pushUndoAndLedger(state, core, {
        category: 'mortgage',
        summary: `${player.name} mortgaged ${def.name} for ${formatCurrency(check.payout)}`,
        amount: check.payout,
        fromLabel: 'Bank',
        toLabel: player.name,
        propertyIds: [def.id],
      });
      return { ok: true, state: next };
    }

    case 'LIQUIDATE_GROUP_AND_MORTGAGE': {
      const def = PROPERTY_BY_ID[action.propertyId];
      const core = cloneSnapshot(state);
      const ps = core.properties[action.propertyId];
      const player = core.players.find((p) => p.id === action.playerId);
      if (!def || !ps || !player || player.isBankrupt) {
        return fail('Invalid property or player.');
      }
      if (ps.ownerId !== player.id) return fail('You do not own this property.');
      if (ps.mortgaged) return fail('Property is already mortgaged.');

      let buildingRefund = 0;
      let soldLevels = 0;
      if (def.kind === 'street') {
        for (const gDef of PROPERTIES_BY_GROUP[def.group]) {
          const gps = core.properties[gDef.id];
          if (gps && gps.ownerId === player.id && gps.buildings > 0) {
            soldLevels += gps.buildings;
            buildingRefund += gps.buildings * Math.floor(gDef.houseCost / 2);
            if (core.rules.enforceBuildingSupply) {
              if (gps.buildings === 5) {
                core.bankHotels = Math.min(MAX_BANK_HOTELS, core.bankHotels + 1);
              } else {
                core.bankHouses = Math.min(MAX_BANK_HOUSES, core.bankHouses + gps.buildings);
              }
            }
            gps.buildings = 0;
          }
        }
      }

      ps.mortgaged = true;
      const totalPayout = buildingRefund + def.mortgageValue;
      player.cash += totalPayout;

      const next = pushUndoAndLedger(state, core, {
        category: 'mortgage',
        summary:
          soldLevels > 0
            ? `${player.name} sold ${soldLevels} ${def.groupLabel} building(s) (+${formatCurrency(buildingRefund)}) and mortgaged ${def.name} (+${formatCurrency(def.mortgageValue)}) for ${formatCurrency(totalPayout)} total`
            : `${player.name} mortgaged ${def.name} for ${formatCurrency(def.mortgageValue)}`,
        amount: totalPayout,
        fromLabel: 'Bank',
        toLabel: player.name,
        propertyIds: [def.id],
      });
      return { ok: true, state: next };
    }

    case 'UNMORTGAGE_PROPERTY': {
      const check = canUnmortgageProperty(state, action.playerId, action.propertyId);
      if (!check.allowed) {
        const player = state.players.find((p) => p.id === action.playerId);
        const shortfall =
          player && player.cash < check.cost ? check.cost - player.cash : undefined;
        return fail(check.reason ?? 'Cannot unmortgage property.', shortfall);
      }

      const def = PROPERTY_BY_ID[action.propertyId]!;
      const core = cloneSnapshot(state);
      const player = core.players.find((p) => p.id === action.playerId)!;
      const ps = core.properties[action.propertyId]!;

      ps.mortgaged = false;
      player.cash -= check.cost;

      const next = pushUndoAndLedger(state, core, {
        category: 'mortgage',
        summary: `${player.name} unmortgaged ${def.name} for ${formatCurrency(check.cost)} (${formatCurrency(def.mortgageValue)} + 10%)`,
        amount: check.cost,
        fromLabel: player.name,
        toLabel: 'Bank',
        propertyIds: [def.id],
      });
      return { ok: true, state: next };
    }

    case 'ASSIGN_JAIL_CARD': {
      const core = cloneSnapshot(state);
      const card = core.jailCards[action.cardId];
      if (!card) return fail('Invalid Get Out of Jail Free card.');
      if (action.playerId !== null) {
        const player = core.players.find((p) => p.id === action.playerId);
        if (!player || player.isBankrupt) return fail('Invalid player.');
        card.ownerId = player.id;
        const next = pushUndoAndLedger(state, core, {
          category: 'bank_payout',
          summary: `${player.name} received "${card.label}"`,
          toLabel: player.name,
        });
        return { ok: true, state: next };
      } else {
        card.ownerId = null;
        const next = pushUndoAndLedger(state, core, {
          category: 'adjustment',
          summary: `"${card.label}" returned to deck`,
        });
        return { ok: true, state: next };
      }
    }

    case 'USE_JAIL_CARD': {
      const core = cloneSnapshot(state);
      const card = core.jailCards[action.cardId];
      const player = core.players.find((p) => p.id === action.playerId);
      if (!card || !player) return fail('Invalid card or player.');
      if (card.ownerId !== player.id) return fail('Player does not hold this card.');
      card.ownerId = null;
      const next = pushUndoAndLedger(state, core, {
        category: 'tax_fine',
        summary: `${player.name} used "${card.label}" and returned it to the deck`,
        fromLabel: player.name,
        toLabel: 'Deck',
      });
      return { ok: true, state: next };
    }

    case 'PROPOSE_TRADE': {
      if (action.fromPlayerId === action.toPlayerId) {
        return fail('Cannot trade with yourself.');
      }
      const fromP = state.players.find((p) => p.id === action.fromPlayerId);
      const toP = state.players.find((p) => p.id === action.toPlayerId);
      if (!fromP || !toP || fromP.isBankrupt || toP.isBankrupt) {
        return fail('Both trading players must be active.');
      }

      const offerCash = Math.max(0, Math.round(action.offerCash || 0));
      const requestCash = Math.max(0, Math.round(action.requestCash || 0));
      const offerProperties = Array.from(new Set(action.offerProperties || []));
      const requestProperties = Array.from(new Set(action.requestProperties || []));
      const offerJailCards = Array.from(new Set(action.offerJailCards || []));
      const requestJailCards = Array.from(new Set(action.requestJailCards || []));

      const totalItems =
        offerCash +
        requestCash +
        offerProperties.length +
        requestProperties.length +
        offerJailCards.length +
        requestJailCards.length;
      if (totalItems === 0) {
        return fail('Add cash, properties, or a Get Out of Jail Free card to the trade.');
      }

      const tradeErr = validateTradeAssets(
        state,
        fromP,
        toP,
        offerCash,
        offerProperties,
        offerJailCards,
        requestCash,
        requestProperties,
        requestJailCards,
      );
      if (tradeErr) return fail(tradeErr);

      const newTrade: TradeOffer = {
        id: generateId('trd'),
        createdAt: Date.now(),
        fromPlayerId: fromP.id,
        toPlayerId: toP.id,
        offerCash,
        offerProperties,
        offerJailCards,
        requestCash,
        requestProperties,
        requestJailCards,
        proposerMortgageMode: action.fromMortgageMode ?? 'pay_10_percent',
        note: action.note?.trim() || '',
        status: 'pending',
      };

      const core = cloneSnapshot(state);
      core.trades.unshift(newTrade);
      const stateWithTrade: GameState = {
        ...state,
        ...core,
        updatedAt: Date.now(),
        version: state.version + 1,
      };

      // If Banker executes directly OR trading with a Banker-managed Proxy player when executeImmediately is set
      if (action.executeImmediately) {
        return applyGameAction(stateWithTrade, {
          type: 'RESPOND_TRADE',
          tradeId: newTrade.id,
          accept: true,
          proposerMortgageMode: action.fromMortgageMode ?? 'pay_10_percent',
          receiverMortgageMode: action.toMortgageMode ?? 'pay_10_percent',
        });
      }

      return {
        ok: true,
        state: stateWithTrade,
        notice: `Trade proposal sent to ${toP.name}!`,
      };
    }

    case 'RESPOND_TRADE': {
      const trade = state.trades.find((t) => t.id === action.tradeId);
      if (!trade) return fail('Trade offer not found.');
      if (trade.status !== 'pending') return fail(`Trade is already ${trade.status}.`);

      if (!action.accept) {
        const core = cloneSnapshot(state);
        const t = core.trades.find((x) => x.id === trade.id)!;
        t.status = action.actorPlayerId === trade.fromPlayerId ? 'cancelled' : 'rejected';
        return {
          ok: true,
          state: {
            ...state,
            ...core,
            updatedAt: Date.now(),
            version: state.version + 1,
          },
          notice: `Trade ${t.status}`,
        };
      }

      const core = cloneSnapshot(state);
      const fromP = core.players.find((p) => p.id === trade.fromPlayerId);
      const toP = core.players.find((p) => p.id === trade.toPlayerId);
      if (!fromP || !toP || fromP.isBankrupt || toP.isBankrupt) {
        return fail('One of the trading players is no longer active.');
      }

      const tradeErr = validateTradeAssets(
        core,
        fromP,
        toP,
        trade.offerCash,
        trade.offerProperties,
        trade.offerJailCards,
        trade.requestCash,
        trade.requestProperties,
        trade.requestJailCards,
      );
      if (tradeErr) return fail(tradeErr);

      const receiverMode: MortgageTransferMode = action.receiverMortgageMode ?? 'pay_10_percent';
      const proposerMode: MortgageTransferMode =
        action.proposerMortgageMode ?? trade.proposerMortgageMode ?? 'pay_10_percent';

      const toBankFee = computeMortgageTransferCost(core, trade.offerProperties, receiverMode);
      const fromBankFee = computeMortgageTransferCost(core, trade.requestProperties, proposerMode);

      const nextFromCash = fromP.cash - trade.offerCash + trade.requestCash - fromBankFee;
      const nextToCash = toP.cash - trade.requestCash + trade.offerCash - toBankFee;

      if (nextFromCash < 0) {
        return fail(
          `${fromP.name} lacks cash to complete trade${fromBankFee > 0 ? ` (includes ${formatCurrency(fromBankFee)} mortgage fee)` : ''}.`,
          Math.abs(nextFromCash),
        );
      }
      if (nextToCash < 0) {
        return fail(
          `${toP.name} lacks cash to complete trade${toBankFee > 0 ? ` (includes ${formatCurrency(toBankFee)} mortgage fee)` : ''}.`,
          Math.abs(nextToCash),
        );
      }

      // Execute atomic swap
      fromP.cash = nextFromCash;
      toP.cash = nextToCash;

      for (const pid of trade.offerProperties) {
        core.properties[pid].ownerId = toP.id;
        if (core.properties[pid].mortgaged && receiverMode === 'unmortgage_now') {
          core.properties[pid].mortgaged = false;
        }
      }
      for (const pid of trade.requestProperties) {
        core.properties[pid].ownerId = fromP.id;
        if (core.properties[pid].mortgaged && proposerMode === 'unmortgage_now') {
          core.properties[pid].mortgaged = false;
        }
      }
      for (const cid of trade.offerJailCards) {
        core.jailCards[cid].ownerId = toP.id;
      }
      for (const cid of trade.requestJailCards) {
        core.jailCards[cid].ownerId = fromP.id;
      }

      const targetTrade = core.trades.find((x) => x.id === trade.id)!;
      targetTrade.status = 'accepted';

      // Cancel any other pending trades that overlap transferred deeds or jail cards
      const movedProps = new Set([...trade.offerProperties, ...trade.requestProperties]);
      const movedCards = new Set([...trade.offerJailCards, ...trade.requestJailCards]);
      for (const other of core.trades) {
        if (other.id !== trade.id && other.status === 'pending') {
          const overlaps =
            other.offerProperties.some((p) => movedProps.has(p)) ||
            other.requestProperties.some((p) => movedProps.has(p)) ||
            other.offerJailCards.some((c) => movedCards.has(c)) ||
            other.requestJailCards.some((c) => movedCards.has(c));
          if (overlaps) other.status = 'cancelled';
        }
      }

      const giveSummary = describeTradeBundle(
        trade.offerCash,
        trade.offerProperties,
        trade.offerJailCards,
      );
      const getSummary = describeTradeBundle(
        trade.requestCash,
        trade.requestProperties,
        trade.requestJailCards,
      );
      const feeNotes: string[] = [];
      if (toBankFee > 0) feeNotes.push(`${toP.name} paid ${formatCurrency(toBankFee)} mortgage fee`);
      if (fromBankFee > 0) feeNotes.push(`${fromP.name} paid ${formatCurrency(fromBankFee)} mortgage fee`);

      const next = pushUndoAndLedger(state, core, {
        category: 'trade',
        summary: `🤝 Trade completed: ${fromP.name} (${giveSummary}) ↔ ${toP.name} (${getSummary})${feeNotes.length ? ` [${feeNotes.join('; ')}]` : ''}`,
        fromLabel: fromP.name,
        toLabel: toP.name,
        propertyIds: [...trade.offerProperties, ...trade.requestProperties],
      });
      return { ok: true, state: next };
    }

    case 'DECLARE_BANKRUPTCY': {
      const core = cloneSnapshot(state);
      const player = core.players.find((p) => p.id === action.playerId);
      if (!player || player.isBankrupt) return fail('Invalid or already bankrupt player.');
      if (action.creditor === player.id) return fail('Cannot go bankrupt to yourself.');

      const ownedProps = getPlayerProperties(core, player.id);

      if (action.creditor === 'bank') {
        for (const ps of ownedProps) {
          if (ps.buildings === 5) {
            core.bankHotels = Math.min(MAX_BANK_HOTELS, core.bankHotels + 1);
          } else if (ps.buildings > 0) {
            core.bankHouses = Math.min(MAX_BANK_HOUSES, core.bankHouses + ps.buildings);
          }
          ps.ownerId = null;
          ps.mortgaged = false;
          ps.buildings = 0;
        }
        for (const jc of Object.values(core.jailCards)) {
          if (jc.ownerId === player.id) jc.ownerId = null;
        }
        player.cash = 0;
        player.isBankrupt = true;
        player.bankruptTo = 'bank';

        cleanupPlayerPendingItems(core, player.id);

        const next = pushUndoAndLedger(state, core, {
          category: 'bankruptcy',
          summary: `💥 ${player.name} declared Bankruptcy to the Bank! (${ownedProps.length} deed(s) returned unmortgaged to Bank for auction)`,
          fromLabel: player.name,
          toLabel: 'Bank',
          propertyIds: ownedProps.map((p) => p.propertyId),
        });
        return { ok: true, state: next };
      } else {
        const creditor = core.players.find((p) => p.id === action.creditor);
        if (!creditor || creditor.isBankrupt) return fail('Creditor player is invalid or bankrupt.');

        // Official rule: first sell all remaining buildings on debtor's color groups to Bank at 50%
        let buildingLiquidationCash = 0;
        for (const ps of ownedProps) {
          const def = PROPERTY_BY_ID[ps.propertyId];
          if (ps.buildings > 0 && def && def.houseCost > 0) {
            buildingLiquidationCash += ps.buildings * Math.floor(def.houseCost / 2);
            if (ps.buildings === 5) {
              core.bankHotels = Math.min(MAX_BANK_HOTELS, core.bankHotels + 1);
            } else {
              core.bankHouses = Math.min(MAX_BANK_HOUSES, core.bankHouses + ps.buildings);
            }
            ps.buildings = 0;
          }
        }

        const transferredCash = player.cash + buildingLiquidationCash;
        const mode: MortgageTransferMode = action.creditorMortgageMode ?? 'pay_10_percent';
        const mortgagedIds = ownedProps.filter((p) => p.mortgaged).map((p) => p.propertyId);
        const mortgageFee = computeMortgageTransferCost(core, mortgagedIds, mode);

        if (creditor.cash + transferredCash < mortgageFee) {
          return fail(
            `${creditor.name} lacks cash to pay ${formatCurrency(mortgageFee)} mortgage fee on inherited properties (choose Waive Fee or Keep Mortgaged after raising funds).`,
            mortgageFee - (creditor.cash + transferredCash),
          );
        }

        player.cash = 0;
        player.isBankrupt = true;
        player.bankruptTo = creditor.id;

        creditor.cash = creditor.cash + transferredCash - mortgageFee;

        for (const ps of ownedProps) {
          ps.ownerId = creditor.id;
          if (ps.mortgaged && mode === 'unmortgage_now') {
            ps.mortgaged = false;
          }
        }
        for (const jc of Object.values(core.jailCards)) {
          if (jc.ownerId === player.id) jc.ownerId = creditor.id;
        }

        cleanupPlayerPendingItems(core, player.id);

        const next = pushUndoAndLedger(state, core, {
          category: 'bankruptcy',
          summary: `💥 ${player.name} went Bankrupt to ${creditor.name}! Transferred ${formatCurrency(transferredCash)} cash & ${ownedProps.length} deed(s)${mortgageFee > 0 ? ` (${creditor.name} paid ${formatCurrency(mortgageFee)} mortgage fee)` : ''}`,
          amount: transferredCash,
          fromLabel: player.name,
          toLabel: creditor.name,
          propertyIds: ownedProps.map((p) => p.propertyId),
        });
        return { ok: true, state: next };
      }
    }

    case 'UNDO_LAST': {
      if (state.undoStack.length === 0) {
        return fail('Nothing left to undo.');
      }
      const [latestUndo, ...remainingUndo] = state.undoStack;
      const restored = structuredClone(latestUndo.snapshot);
      const activePlayers = restored.players.filter((p) => !p.isBankrupt);
      const nextStatus: GameState['status'] =
        state.status === 'finished' && activePlayers.length > 1
          ? 'active'
          : restored.players.length < 2
            ? 'lobby'
            : state.status;

      const now = Date.now();
      const undoLog: LedgerEntry = {
        id: generateId('ldg'),
        timestamp: now,
        category: 'undo',
        summary: `↩️ Banker Undid: "${latestUndo.label}"`,
      };

      return {
        ok: true,
        state: {
          ...state,
          ...restored,
          status: nextStatus,
          winnerId: nextStatus === 'finished' && activePlayers.length === 1 ? activePlayers[0].id : null,
          updatedAt: now,
          version: state.version + 1,
          ledger: [undoLog, ...state.ledger].slice(0, 250),
          undoStack: remainingUndo,
        },
      };
    }

    default:
      return fail('Unsupported action.');
  }
}

function validateTradeAssets(
  state: Pick<GameState, 'properties' | 'jailCards'>,
  fromP: Player,
  toP: Player,
  offerCash: number,
  offerProperties: string[],
  offerJailCards: JailCardId[],
  requestCash: number,
  requestProperties: string[],
  requestJailCards: JailCardId[],
): string | null {
  if (offerCash < 0 || requestCash < 0) return 'Cash amounts cannot be negative.';
  if (fromP.cash < offerCash) {
    return `${fromP.name} only has ${formatCurrency(fromP.cash)} and cannot offer ${formatCurrency(offerCash)}.`;
  }
  if (toP.cash < requestCash) {
    return `${toP.name} only has ${formatCurrency(toP.cash)} and cannot give ${formatCurrency(requestCash)}.`;
  }

  for (const pid of offerProperties) {
    const def = PROPERTY_BY_ID[pid];
    const ps = state.properties[pid];
    if (!def || !ps || ps.ownerId !== fromP.id) {
      return `${fromP.name} no longer owns ${def?.name ?? pid}.`;
    }
    if (def.kind === 'street' && groupHasAnyBuildings(state, def.group)) {
      return `Sell all buildings on the ${def.groupLabel} color group before trading ${def.name}.`;
    }
  }

  for (const pid of requestProperties) {
    const def = PROPERTY_BY_ID[pid];
    const ps = state.properties[pid];
    if (!def || !ps || ps.ownerId !== toP.id) {
      return `${toP.name} no longer owns ${def?.name ?? pid}.`;
    }
    if (def.kind === 'street' && groupHasAnyBuildings(state, def.group)) {
      return `All buildings on the ${def.groupLabel} color group must be sold before trading ${def.name}.`;
    }
  }

  for (const cid of offerJailCards) {
    if (state.jailCards[cid]?.ownerId !== fromP.id) {
      return `${fromP.name} does not own that Get Out of Jail Free card.`;
    }
  }
  for (const cid of requestJailCards) {
    if (state.jailCards[cid]?.ownerId !== toP.id) {
      return `${toP.name} does not own that Get Out of Jail Free card.`;
    }
  }

  return null;
}

function describeTradeBundle(
  cash: number,
  propertyIds: string[],
  jailCards: JailCardId[],
): string {
  const parts: string[] = [];
  if (cash > 0) parts.push(formatCurrency(cash));
  if (propertyIds.length > 0) {
    parts.push(propertyIds.map((id) => PROPERTY_BY_ID[id]?.shortName ?? id).join(', '));
  }
  if (jailCards.length > 0) {
    parts.push(`${jailCards.length} GOOJF card${jailCards.length > 1 ? 's' : ''}`);
  }
  return parts.length > 0 ? parts.join(' + ') : 'Nothing';
}

function cleanupPlayerPendingItems(core: GameSnapshotCore, playerId: string): void {
  for (const t of core.trades) {
    if ((t.fromPlayerId === playerId || t.toPlayerId === playerId) && t.status === 'pending') {
      t.status = 'cancelled';
    }
  }
  core.rentRequests = core.rentRequests.filter(
    (r) => r.landlordId !== playerId && r.tenantId !== playerId,
  );
  core.freeParkingRequests = core.freeParkingRequests.filter((r) => r.playerId !== playerId);
  core.payoutRequests = core.payoutRequests.filter((r) => r.playerId !== playerId);
  core.propertyPurchaseRequests = core.propertyPurchaseRequests.filter(
    (r) => r.playerId !== playerId,
  );
  if (core.activeAuction?.highBidderId === playerId) {
    core.activeAuction.highBidderId = null;
    core.activeAuction.highBid = 0;
  }
}

export function getLedgerCategoryBadge(cat: LedgerCategory): {
  label: string;
  colorClass: string;
} {
  switch (cat) {
    case 'go':
      return { label: 'PASS GO', colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' };
    case 'bank_payout':
      return { label: 'BANK PAY', colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' };
    case 'tax_fine':
      return { label: 'TAX / FINE', colorClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30' };
    case 'free_parking':
      return { label: 'FREE PARKING', colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
    case 'property_buy':
      return { label: 'DEED', colorClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30' };
    case 'auction':
      return { label: 'AUCTION', colorClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30' };
    case 'rent':
      return { label: 'RENT', colorClass: 'bg-amber-500/15 text-amber-200 border-amber-500/30' };
    case 'p2p_cash':
      return { label: 'TRANSFER', colorClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' };
    case 'building':
      return { label: 'BUILD', colorClass: 'bg-lime-500/15 text-lime-300 border-lime-500/30' };
    case 'mortgage':
      return { label: 'MORTGAGE', colorClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30' };
    case 'trade':
      return { label: 'TRADE', colorClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' };
    case 'bankruptcy':
      return { label: 'BANKRUPT', colorClass: 'bg-red-500/20 text-red-300 border-red-500/40' };
    case 'adjustment':
      return { label: 'AUDIT', colorClass: 'bg-slate-500/20 text-slate-300 border-slate-500/30' };
    case 'undo':
      return { label: 'UNDO', colorClass: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30' };
    default:
      return { label: 'SETUP', colorClass: 'bg-slate-500/15 text-slate-300 border-slate-500/30' };
  }
}
