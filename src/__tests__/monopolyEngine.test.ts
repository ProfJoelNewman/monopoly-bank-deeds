import { describe, expect, it } from 'vitest';
import { MONOPOLY_PROPERTIES, PROPERTIES_BY_GROUP, PROPERTY_BY_ID } from '../data/properties';
import {
  MAX_BANK_HOTELS,
  MAX_BANK_HOUSES,
  applyGameAction,
  calculatePlayerLiquidationValue,
  calculatePlayerNetWorth,
  calculateRent,
  canSellBuildingOnProperty,
  createInitialGameState,
} from '../engine/monopolyEngine';
import type { GameAction, GameState } from '../types/monopoly';

function setupFourPlayerGame(): {
  state: GameState;
  p1: string;
  p2: string;
  p3: string;
  p4: string;
} {
  let state = createInitialGameState('TEST1');
  for (const [name, isProxy] of [
    ['Joel', false],
    ['Danielle', false],
    ['Kyle', false],
    ['Isaac', true],
  ] as const) {
    const res = applyGameAction(state, { type: 'ADD_PLAYER', name, isProxy });
    expect(res.ok).toBe(true);
    state = res.state;
  }
  const startRes = applyGameAction(state, { type: 'START_GAME' });
  expect(startRes.ok).toBe(true);
  state = startRes.state;
  return {
    state,
    p1: state.players[0].id,
    p2: state.players[1].id,
    p3: state.players[2].id,
    p4: state.players[3].id,
  };
}

function mustApply(state: GameState, action: GameAction): GameState {
  const res = applyGameAction(state, action);
  if (!res.ok) {
    throw new Error(`Expected action ${action.type} to succeed, got error: ${res.error}`);
  }
  return res.state;
}

describe('Canonical 28-Property Monopoly Dataset', () => {
  it('contains all 28 standard US Monopoly properties with exact group counts and math', () => {
    expect(MONOPOLY_PROPERTIES).toHaveLength(28);
    expect(PROPERTIES_BY_GROUP.brown).toHaveLength(2);
    expect(PROPERTIES_BY_GROUP.light_blue).toHaveLength(3);
    expect(PROPERTIES_BY_GROUP.pink).toHaveLength(3);
    expect(PROPERTIES_BY_GROUP.orange).toHaveLength(3);
    expect(PROPERTIES_BY_GROUP.red).toHaveLength(3);
    expect(PROPERTIES_BY_GROUP.yellow).toHaveLength(3);
    expect(PROPERTIES_BY_GROUP.green).toHaveLength(3);
    expect(PROPERTIES_BY_GROUP.dark_blue).toHaveLength(2);
    expect(PROPERTIES_BY_GROUP.railroad).toHaveLength(4);
    expect(PROPERTIES_BY_GROUP.utility).toHaveLength(2);

    // Check critical official rounding values
    expect(PROPERTY_BY_ID.park_place.mortgageValue).toBe(175);
    expect(PROPERTY_BY_ID.park_place.transferInterestFee).toBe(18); // ceil(17.5)
    expect(PROPERTY_BY_ID.park_place.unmortgageCost).toBe(193);

    expect(PROPERTY_BY_ID.boardwalk.price).toBe(400);
    expect(PROPERTY_BY_ID.boardwalk.rents[5]).toBe(2000); // Hotel = $2,000

    expect(PROPERTY_BY_ID.electric_company.mortgageValue).toBe(75);
    expect(PROPERTY_BY_ID.electric_company.unmortgageCost).toBe(83); // 75 + ceil(7.5)
  });
});

describe('Setup, House Rules, Bank Payouts, Taxes & Free Parking Routing', () => {
  it('initializes players with starting cash, supports proxy players, and updates lobby rules', () => {
    let state = createInitialGameState('FAM99');
    state = mustApply(state, {
      type: 'UPDATE_RULES',
      rules: { startingCash: 2000, freeParkingSeed: 100, landOnGoDouble: true },
    });
    state = mustApply(state, { type: 'ADD_PLAYER', name: 'Alice' });
    state = mustApply(state, { type: 'ADD_PLAYER', name: 'Kid Proxy', isProxy: true });

    expect(state.players[0].cash).toBe(2000);
    expect(state.players[1].isProxy).toBe(true);
    expect(state.freeParkingPot).toBe(100);

    // Duplicate player name rejected
    const dup = applyGameAction(state, { type: 'ADD_PLAYER', name: 'alice' });
    expect(dup.ok).toBe(false);
  });

  it('handles Pass GO (+$200), Exact Land on GO (+$400), Chest/Chance payouts, and Banker adjustments', () => {
    let { state, p1 } = setupFourPlayerGame();
    state = mustApply(state, { type: 'PASS_GO', playerId: p1 });
    expect(state.players[0].cash).toBe(1700);

    // Enable double on GO
    state = mustApply(state, { type: 'UPDATE_RULES', rules: { landOnGoDouble: true } });
    state = mustApply(state, { type: 'PASS_GO', playerId: p1, landedExact: true });
    expect(state.players[0].cash).toBe(2100);

    // Community Chest payout
    state = mustApply(state, {
      type: 'BANK_PAY_PLAYER',
      playerId: p1,
      amount: 150,
      reason: 'Building and loan matures',
    });
    expect(state.players[0].cash).toBe(2250);

    // Banker negative adjustment rejected if exceeding cash
    const overDebit = applyGameAction(state, {
      type: 'BANK_ADJUST_CASH',
      playerId: p1,
      delta: -3000,
      reason: 'Too large',
    });
    expect(overDebit.ok).toBe(false);
    expect(overDebit.shortfall).toBe(750);
    expect(state.players[0].cash).toBe(2250);
  });

  it('routes taxes, fines, 10% Income Tax, and Street Repairs to Free Parking vs Bank and claims pot', () => {
    let { state, p1, p2 } = setupFourPlayerGame();

    // Free Parking mode defaults to 'jackpot'
    state = mustApply(state, {
      type: 'PLAYER_PAY_BANK_OR_FP',
      playerId: p1,
      amount: 200,
      reason: 'Income Tax',
    });
    state = mustApply(state, {
      type: 'PLAYER_PAY_BANK_OR_FP',
      playerId: p2,
      amount: 50,
      reason: 'Jail Bail',
    });
    expect(state.players[0].cash).toBe(1300);
    expect(state.players[1].cash).toBe(1450);
    expect(state.freeParkingPot).toBe(250);

    // Classic rule mode routes to Bank instead of Free Parking
    state = mustApply(state, { type: 'UPDATE_RULES', rules: { freeParkingMode: 'classic' } });
    state = mustApply(state, {
      type: 'PLAYER_PAY_BANK_OR_FP',
      playerId: p1,
      amount: 100,
      reason: 'Luxury Tax',
    });
    expect(state.players[0].cash).toBe(1200);
    expect(state.freeParkingPot).toBe(250); // unchanged!

    // Claim Free Parking pot awards $250 and resets pot to $0
    state = mustApply(state, { type: 'CLAIM_FREE_PARKING', playerId: p2 });
    expect(state.players[1].cash).toBe(1700);
    expect(state.freeParkingPot).toBe(0);

    // 10% Income Tax calculation includes cash + properties + buildings
    state = mustApply(state, {
      type: 'ISSUE_OR_BUY_PROPERTY',
      playerId: p1,
      propertyId: 'mediterranean_ave', // $60 -> cash 1140 + deed 60 = 1200 net worth
    });
    expect(calculatePlayerNetWorth(state, p1)).toBe(1200);
    state = mustApply(state, {
      type: 'PLAYER_PAY_BANK_OR_FP',
      playerId: p1,
      amount: 0,
      taxType: 'income_tax_10pct',
      reason: '10% Income Tax',
    });
    expect(state.players[0].cash).toBe(1140 - 120); // 1020
  });

  it('calculates Street Repairs accurately from live houses & hotels and handles Chairman/Birthday multi-player cards', () => {
    let { state, p1, p2, p3, p4 } = setupFourPlayerGame();
    // Give p1 Dark Blue monopoly with 1 Hotel on Boardwalk and 4 Houses on Park Place
    state = mustApply(state, {
      type: 'BANK_PAY_PLAYER',
      playerId: p1,
      amount: 3000,
      reason: 'Test funds',
    });
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'park_place' });
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'boardwalk' });

    for (let i = 0; i < 4; i++) {
      state = mustApply(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: 'park_place' });
      state = mustApply(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: 'boardwalk' });
    }
    // Upgrade Boardwalk to Hotel -> p1 now owns 4 Houses (Park Place) + 1 Hotel (Boardwalk)
    state = mustApply(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: 'boardwalk' });

    const cashBeforeRepairs = state.players[0].cash;
    // Community Chest Street Repairs: $40/house (4*40=160) + $115/hotel (1*115=115) = $275
    state = mustApply(state, {
      type: 'PAY_STREET_REPAIRS',
      playerId: p1,
      perHouse: 40,
      perHotel: 115,
      cardLabel: 'Community Chest Street Repairs',
    });
    expect(state.players[0].cash).toBe(cashBeforeRepairs - 275);
    expect(state.freeParkingPot).toBe(275);

    // Chance: Chairman of the Board — p1 pays $50 to each of the 3 other players ($150 total)
    const p1BeforeChair = state.players[0].cash;
    state = mustApply(state, {
      type: 'MULTI_PLAYER_CARD',
      playerId: p1,
      direction: 'pay_each',
      amountPerPlayer: 50,
      reason: 'Elected Chairman of the Board',
    });
    expect(state.players[0].cash).toBe(p1BeforeChair - 150);
    expect(state.players.find((p) => p.id === p2)!.cash).toBe(1550);
    expect(state.players.find((p) => p.id === p3)!.cash).toBe(1550);
    expect(state.players.find((p) => p.id === p4)!.cash).toBe(1550);

    // Community Chest: It's Your Birthday — p2 collects $10 from each of the 3 other players (+$30)
    state = mustApply(state, {
      type: 'MULTI_PLAYER_CARD',
      playerId: p2,
      direction: 'collect_from_each',
      amountPerPlayer: 10,
      reason: 'It is your birthday',
    });
    expect(state.players.find((p) => p.id === p2)!.cash).toBe(1580);
  });
});

describe('Smart Rent Engine (Streets, 2x Monopoly, Houses/Hotels, Railroads, Utilities, Mortgaged)', () => {
  it('computes exact rent across every property type and multiplier condition', () => {
    let { state, p1, p2 } = setupFourPlayerGame();

    // 1. Street Base vs 2x Color Set vs Mortgaged sibling
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'mediterranean_ave' });
    expect(calculateRent(state, 'mediterranean_ave').amount).toBe(2);

    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'baltic_ave' });
    // Now owns full Brown set -> 2x base rent ($4 and $8)
    expect(calculateRent(state, 'mediterranean_ave').amount).toBe(4);
    expect(calculateRent(state, 'baltic_ave').amount).toBe(8);

    // Mortgage Mediterranean -> Mediterranean rent becomes $0, Baltic STILL gets 2x ($8) per official rules!
    state = mustApply(state, { type: 'MORTGAGE_PROPERTY', playerId: p1, propertyId: 'mediterranean_ave' });
    expect(calculateRent(state, 'mediterranean_ave').amount).toBe(0);
    expect(calculateRent(state, 'mediterranean_ave').isMortgaged).toBe(true);
    expect(calculateRent(state, 'baltic_ave').amount).toBe(8);

    // Unmortgage Mediterranean ($33) and build 1 House on Baltic -> Baltic rent = $20
    state = mustApply(state, { type: 'UNMORTGAGE_PROPERTY', playerId: p1, propertyId: 'mediterranean_ave' });
    state = mustApply(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: 'baltic_ave' });
    expect(calculateRent(state, 'baltic_ave').amount).toBe(20);

    // Pay rent atomically from p2 to p1
    const p1Cash = state.players[0].cash;
    const p2Cash = state.players[1].cash;
    state = mustApply(state, { type: 'PAY_RENT', tenantId: p2, propertyId: 'baltic_ave' });
    expect(state.players[0].cash).toBe(p1Cash + 20);
    expect(state.players[1].cash).toBe(p2Cash - 20);

    // 2. Railroads (1..4 owned + 2x Chance card)
    const rrs = ['reading_rr', 'pennsylvania_rr', 'bo_rr', 'short_line'];
    const expectedRr = [25, 50, 100, 200];
    for (let i = 0; i < rrs.length; i++) {
      state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: rrs[i] });
      expect(calculateRent(state, 'reading_rr').amount).toBe(expectedRr[i]);
      expect(calculateRent(state, 'reading_rr', { chanceMultiplier: true }).amount).toBe(
        expectedRr[i] * 2,
      );
    }

    // 3. Utilities (1 owned = 4x, 2 owned = 10x, Chance override = 10x)
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'electric_company' });
    expect(calculateRent(state, 'electric_company', { diceRoll: 7 }).amount).toBe(28);
    expect(
      calculateRent(state, 'electric_company', { diceRoll: 7, chanceMultiplier: true }).amount,
    ).toBe(70);

    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'water_works' });
    expect(calculateRent(state, 'electric_company', { diceRoll: 11 }).amount).toBe(110);

    // Invalid dice roll rejected on PAY_RENT
    const badDice = applyGameAction(state, {
      type: 'PAY_RENT',
      tenantId: p2,
      propertyId: 'electric_company',
      diceRoll: 1,
    });
    expect(badDice.ok).toBe(false);
  });
});

describe('Building Inventory (32 Houses / 12 Hotels), Even-Building, Housing Shortage & Mortgages', () => {
  it('enforces even-building, mortgage-blocks-building, building-blocks-mortgaging, and 32/12 supply limits', () => {
    let { state, p1 } = setupFourPlayerGame();
    state = mustApply(state, { type: 'BANK_PAY_PLAYER', playerId: p1, amount: 5000, reason: 'Capital' });

    // Buy Oriental & Vermont (missing Connecticut) -> cannot build yet
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'oriental_ave' });
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'vermont_ave' });
    expect(
      applyGameAction(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: 'oriental_ave' }).ok,
    ).toBe(false);

    // Complete Light Blue set
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'connecticut_ave' });

    // Mortgage Connecticut -> blocks building on Oriental!
    state = mustApply(state, { type: 'MORTGAGE_PROPERTY', playerId: p1, propertyId: 'connecticut_ave' });
    expect(
      applyGameAction(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: 'oriental_ave' }).ok,
    ).toBe(false);
    state = mustApply(state, { type: 'UNMORTGAGE_PROPERTY', playerId: p1, propertyId: 'connecticut_ave' });

    // Build 1 house on Oriental -> Even-Building prevents building 2nd house on Oriental before Vermont & Connecticut!
    state = mustApply(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: 'oriental_ave' });
    expect(state.bankHouses).toBe(MAX_BANK_HOUSES - 1);
    const unevenBuild = applyGameAction(state, {
      type: 'BUILD_PROPERTY',
      playerId: p1,
      propertyId: 'oriental_ave',
    });
    expect(unevenBuild.ok).toBe(false);

    // Building on Oriental also blocks mortgaging Vermont until all Light Blue buildings are sold!
    const blockedMort = applyGameAction(state, {
      type: 'MORTGAGE_PROPERTY',
      playerId: p1,
      propertyId: 'vermont_ave',
    });
    expect(blockedMort.ok).toBe(false);

    // Build up all 3 Light Blue properties to 4 Houses (12 houses total -> bankHouses = 20)
    state = mustApply(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: 'vermont_ave' });
    state = mustApply(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: 'connecticut_ave' });
    for (let level = 2; level <= 4; level++) {
      for (const pid of ['oriental_ave', 'vermont_ave', 'connecticut_ave']) {
        state = mustApply(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: pid });
      }
    }
    expect(state.bankHouses).toBe(20);
    expect(state.bankHotels).toBe(MAX_BANK_HOTELS);

    // Upgrade Oriental to Hotel -> consumes 1 Hotel (11 left) and returns 4 Houses to Bank (24 left)!
    state = mustApply(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: 'oriental_ave' });
    expect(state.properties.oriental_ave.buildings).toBe(5);
    expect(state.bankHotels).toBe(11);
    expect(state.bankHouses).toBe(24);

    // Simulate extreme housing shortage (only 2 houses left in Bank) -> normal Hotel downgrade blocked, Full Liquidation allowed!
    const scarceState: GameState = { ...state, bankHouses: 2 };
    const checkDowngrade = canSellBuildingOnProperty(scarceState, p1, 'oriental_ave', false);
    expect(checkDowngrade.allowed).toBe(false);
    expect(checkDowngrade.requiresFullHotelLiquidation).toBe(true);

    const liquidated = mustApply(scarceState, {
      type: 'SELL_BUILDING',
      playerId: p1,
      propertyId: 'oriental_ave',
      liquidateFullHotel: true,
    });
    expect(liquidated.properties.oriental_ave.buildings).toBe(0);
    expect(liquidated.bankHotels).toBe(12);
    expect(liquidated.bankHouses).toBe(2);
  });
});

describe('Live Auctions, Multi-Asset Trades, Bankruptcy & Multi-Step Undo', () => {
  it('runs a live property auction and awards to highest bidder while blocking over-cash bids', () => {
    let { state, p1, p2 } = setupFourPlayerGame();
    state = mustApply(state, { type: 'START_AUCTION', propertyId: 'boardwalk', startingBid: 50 });
    state = mustApply(state, { type: 'PLACE_AUCTION_BID', playerId: p1, bidAmount: 120 });
    state = mustApply(state, { type: 'PLACE_AUCTION_BID', playerId: p2, bidAmount: 275 });

    // Cannot bid more than player's cash ($1,500)
    expect(
      applyGameAction(state, { type: 'PLACE_AUCTION_BID', playerId: p1, bidAmount: 1600 }).ok,
    ).toBe(false);

    state = mustApply(state, { type: 'COMPLETE_AUCTION' });
    expect(state.activeAuction).toBeNull();
    expect(state.properties.boardwalk.ownerId).toBe(p2);
    expect(state.players.find((p) => p.id === p2)!.cash).toBe(1500 - 275);
  });

  it('executes multi-asset P2P trades (cash + multiple deeds + GOOJF + 10% mortgaged transfer fee)', () => {
    let { state, p1, p2 } = setupFourPlayerGame();
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'park_place' }); // -350 -> 1150
    state = mustApply(state, { type: 'MORTGAGE_PROPERTY', playerId: p1, propertyId: 'park_place' }); // +175 -> 1325 (mortgaged! 10% fee = $18)
    state = mustApply(state, { type: 'ASSIGN_JAIL_CARD', cardId: 'chance_goojf', playerId: p1 });

    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p2, propertyId: 'reading_rr' }); // -200 -> 1300
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p2, propertyId: 'bo_rr' }); // -200 -> 1100

    // Propose trade: p1 gives Park Place (mortgaged) + Chance GOOJF + $100 for p2's Reading RR + B&O RR
    const propRes = applyGameAction(state, {
      type: 'PROPOSE_TRADE',
      fromPlayerId: p1,
      toPlayerId: p2,
      offerCash: 100,
      offerProperties: ['park_place'],
      offerJailCards: ['chance_goojf'],
      requestCash: 0,
      requestProperties: ['reading_rr', 'bo_rr'],
      requestJailCards: [],
    });
    expect(propRes.ok).toBe(true);
    state = propRes.state;
    const tradeId = state.trades[0].id;

    // Accept trade with official 10% mortgage fee ($18 on Park Place paid by p2)
    state = mustApply(state, {
      type: 'RESPOND_TRADE',
      tradeId,
      accept: true,
      receiverMortgageMode: 'pay_10_percent',
    });

    expect(state.properties.park_place.ownerId).toBe(p2);
    expect(state.properties.park_place.mortgaged).toBe(true);
    expect(state.jailCards.chance_goojf.ownerId).toBe(p2);
    expect(state.properties.reading_rr.ownerId).toBe(p1);
    expect(state.properties.bo_rr.ownerId).toBe(p1);

    expect(state.players.find((p) => p.id === p1)!.cash).toBe(1325 - 100); // 1225
    expect(state.players.find((p) => p.id === p2)!.cash).toBe(1100 + 100 - 18); // 1182
  });

  it('handles Bankruptcy to Player (liquidating buildings at 50%), Bankruptcy to Bank, Victory, and Undo restoration', () => {
    let { state, p1, p2, p3, p4 } = setupFourPlayerGame();

    // p1 buys Brown set & builds 1 house on each ($60+$60+$50+$50 = $220 spent -> $1,280 cash)
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'mediterranean_ave' });
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'baltic_ave' });
    state = mustApply(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: 'mediterranean_ave' });
    state = mustApply(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: 'baltic_ave' });
    expect(state.bankHouses).toBe(30);
    // Liquidation value of p1: 1280 cash + (25+25 houses) + (30+30 mortgages) = 1390
    expect(calculatePlayerLiquidationValue(state, p1)).toBe(1390);

    // p1 declares bankruptcy to p2 -> 2 houses sold to Bank at 50% ($50) + $1,280 cash = $1,330 transferred to p2, 32 houses back in Bank!
    state = mustApply(state, {
      type: 'DECLARE_BANKRUPTCY',
      playerId: p1,
      creditor: p2,
    });
    expect(state.players.find((p) => p.id === p1)!.isBankrupt).toBe(true);
    expect(state.players.find((p) => p.id === p1)!.cash).toBe(0);
    expect(state.bankHouses).toBe(32);
    expect(state.properties.mediterranean_ave.ownerId).toBe(p2);
    expect(state.properties.baltic_ave.buildings).toBe(0);
    expect(state.players.find((p) => p.id === p2)!.cash).toBe(1500 + 1330);

    // p3 buys Reading RR & mortgages it, then goes bankrupt to the Bank -> deed returns to Bank UNMORTGAGED!
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p3, propertyId: 'reading_rr' });
    state = mustApply(state, { type: 'MORTGAGE_PROPERTY', playerId: p3, propertyId: 'reading_rr' });
    state = mustApply(state, { type: 'DECLARE_BANKRUPTCY', playerId: p3, creditor: 'bank' });
    expect(state.properties.reading_rr.ownerId).toBeNull();
    expect(state.properties.reading_rr.mortgaged).toBe(false);

    // p4 goes bankrupt to Bank -> p2 is sole survivor -> game finishes with p2 as winner!
    state = mustApply(state, { type: 'DECLARE_BANKRUPTCY', playerId: p4, creditor: 'bank' });
    expect(state.status).toBe('finished');
    expect(state.winnerId).toBe(p2);

    // UNDO last bankruptcy -> game reverts cleanly from 'finished' back to 'active' with p4 alive!
    state = mustApply(state, { type: 'UNDO_LAST' });
    expect(state.status).toBe('active');
    expect(state.winnerId).toBeNull();
    expect(state.players.find((p) => p.id === p4)!.isBankrupt).toBe(false);
    expect(state.players.find((p) => p.id === p4)!.cash).toBe(1500);
  });
});

describe('Deep Edge Cases & 350-Step Accounting Invariant Stress Simulation', () => {
  it('blocks trading any property whose color group currently has houses or hotels', () => {
    let { state, p1, p2 } = setupFourPlayerGame();
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'mediterranean_ave' });
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'baltic_ave' });
    state = mustApply(state, { type: 'BUILD_PROPERTY', playerId: p1, propertyId: 'baltic_ave' });

    // Even though Mediterranean itself has 0 houses, Baltic (same Brown group) has 1 house -> trade MUST be blocked!
    const badTrade = applyGameAction(state, {
      type: 'PROPOSE_TRADE',
      fromPlayerId: p1,
      toPlayerId: p2,
      offerCash: 0,
      offerProperties: ['mediterranean_ave'],
      requestCash: 100,
      requestProperties: [],
    });
    expect(badTrade.ok).toBe(false);
    expect(badTrade.error).toMatch(/Sell all buildings/i);
  });

  it('preserves proposerMortgageMode across pending trade proposal -> acceptance and supports immediate unmortgage', () => {
    let { state, p1, p2 } = setupFourPlayerGame();
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p1, propertyId: 'reading_rr' }); // -200 -> 1300
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p2, propertyId: 'electric_company' }); // -150 -> 1350
    state = mustApply(state, { type: 'MORTGAGE_PROPERTY', playerId: p2, propertyId: 'electric_company' }); // +75 -> 1425 (unmortgage = $83)

    // p1 proposes swap and asks to unmortgage Electric Company immediately upon acceptance
    const propRes = applyGameAction(state, {
      type: 'PROPOSE_TRADE',
      fromPlayerId: p1,
      toPlayerId: p2,
      offerCash: 0,
      offerProperties: ['reading_rr'],
      requestCash: 0,
      requestProperties: ['electric_company'],
      fromMortgageMode: 'unmortgage_now',
    });
    expect(propRes.ok).toBe(true);
    state = propRes.state;

    state = mustApply(state, {
      type: 'RESPOND_TRADE',
      tradeId: state.trades[0].id,
      accept: true,
    });
    expect(state.properties.electric_company.ownerId).toBe(p1);
    expect(state.properties.electric_company.mortgaged).toBe(false);
    expect(state.players.find((p) => p.id === p1)!.cash).toBe(1300 - 83);
  });

  it('supports Free Parking Banker-approval queue, seeding, Rent Requests, and GOOJF usage', () => {
    let { state, p1, p2 } = setupFourPlayerGame();
    state = mustApply(state, {
      type: 'UPDATE_RULES',
      rules: { requireBankerApprovalForFreeParking: true },
    });
    state = mustApply(state, { type: 'BANK_SEED_FREE_PARKING', amount: 500, mode: 'set' });
    expect(state.freeParkingPot).toBe(500);

    // Player requests Free Parking -> queued instead of auto-paid
    const reqFp = applyGameAction(state, { type: 'REQUEST_FREE_PARKING', playerId: p1 });
    expect(reqFp.ok).toBe(true);
    state = reqFp.state;
    expect(state.freeParkingRequests).toHaveLength(1);
    expect(state.players[0].cash).toBe(1500);

    // Banker approves claim
    state = mustApply(state, {
      type: 'CLAIM_FREE_PARKING',
      playerId: p1,
      approvedByBanker: true,
    });
    expect(state.players[0].cash).toBe(2000);
    expect(state.freeParkingPot).toBe(0);
    expect(state.freeParkingRequests).toHaveLength(0);

    // Landlord sends Rent Request -> Tenant fulfills
    state = mustApply(state, { type: 'ISSUE_OR_BUY_PROPERTY', playerId: p2, propertyId: 'boardwalk' });
    state = mustApply(state, {
      type: 'REQUEST_RENT',
      landlordId: p2,
      tenantId: p1,
      propertyId: 'boardwalk',
    });
    expect(state.rentRequests).toHaveLength(1);
    expect(state.rentRequests[0].amount).toBe(50);

    state = mustApply(state, {
      type: 'PAY_RENT',
      tenantId: p1,
      propertyId: 'boardwalk',
      rentRequestId: state.rentRequests[0].id,
    });
    expect(state.rentRequests).toHaveLength(0);
    expect(state.players[0].cash).toBe(1950);

    // GOOJF assign & use
    state = mustApply(state, { type: 'ASSIGN_JAIL_CARD', cardId: 'chest_goojf', playerId: p1 });
    expect(state.jailCards.chest_goojf.ownerId).toBe(p1);
    state = mustApply(state, { type: 'USE_JAIL_CARD', cardId: 'chest_goojf', playerId: p1 });
    expect(state.jailCards.chest_goojf.ownerId).toBeNull();
  });

  it('maintains strict non-negative cash, 32-house / 12-hotel conservation, and ownership invariants across 350 operations', () => {
    let { state } = setupFourPlayerGame();
    let seed = 424242;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const assertInvariants = (s: GameState) => {
      for (const p of s.players) {
        expect(p.cash).toBeGreaterThanOrEqual(0);
        expect(Number.isInteger(p.cash)).toBe(true);
      }
      expect(s.freeParkingPot).toBeGreaterThanOrEqual(0);

      let boardHouses = 0;
      let boardHotels = 0;
      for (const ps of Object.values(s.properties)) {
        if (ps.ownerId !== null) {
          const owner = s.players.find((p) => p.id === ps.ownerId);
          expect(owner).toBeDefined();
          expect(owner!.isBankrupt).toBe(false);
        } else {
          expect(ps.mortgaged).toBe(false);
          expect(ps.buildings).toBe(0);
        }
        if (ps.mortgaged) {
          expect(ps.buildings).toBe(0);
        }
        if (ps.buildings === 5) boardHotels += 1;
        else if (ps.buildings >= 1) boardHouses += ps.buildings;
      }

      expect(s.bankHouses + boardHouses).toBe(MAX_BANK_HOUSES);
      expect(s.bankHotels + boardHotels).toBe(MAX_BANK_HOTELS);
    };

    for (let step = 0; step < 350; step++) {
      const active = state.players.filter((p) => !p.isBankrupt);
      if (active.length < 2) break;
      const actor = active[Math.floor(rand() * active.length)];
      const other = active.find((p) => p.id !== actor.id)!;
      const prop = MONOPOLY_PROPERTIES[Math.floor(rand() * MONOPOLY_PROPERTIES.length)];
      const roll = rand();

      let action: GameAction;
      if (roll < 0.18) {
        action = { type: 'ISSUE_OR_BUY_PROPERTY', playerId: actor.id, propertyId: prop.id };
      } else if (roll < 0.30) {
        action = { type: 'PASS_GO', playerId: actor.id };
      } else if (roll < 0.44) {
        action = {
          type: 'PAY_RENT',
          tenantId: actor.id,
          propertyId: prop.id,
          diceRoll: 2 + Math.floor(rand() * 11),
          chanceMultiplier: rand() < 0.25,
        };
      } else if (roll < 0.56) {
        action = { type: 'BUILD_PROPERTY', playerId: actor.id, propertyId: prop.id };
      } else if (roll < 0.64) {
        action = { type: 'SELL_BUILDING', playerId: actor.id, propertyId: prop.id };
      } else if (roll < 0.72) {
        action = { type: 'MORTGAGE_PROPERTY', playerId: actor.id, propertyId: prop.id };
      } else if (roll < 0.79) {
        action = { type: 'UNMORTGAGE_PROPERTY', playerId: actor.id, propertyId: prop.id };
      } else if (roll < 0.87) {
        action = {
          type: 'PLAYER_PAY_BANK_OR_FP',
          playerId: actor.id,
          amount: 50,
          reason: 'Card fine',
        };
      } else if (roll < 0.93) {
        action = {
          type: 'TRANSFER_CASH',
          fromPlayerId: actor.id,
          toPlayerId: other.id,
          amount: 45,
        };
      } else if (roll < 0.97) {
        action = { type: 'CLAIM_FREE_PARKING', playerId: actor.id };
      } else {
        action = { type: 'UNDO_LAST' };
      }

      const res = applyGameAction(state, action);
      if (res.ok) {
        state = res.state;
      }
      assertInvariants(state);
    }
  });
});

describe('Banker Verification Workflows: Pass GO Requests, Banker-Only Mode & Property Purchase Requests', () => {
  it('requires Banker approval for player Pass GO requests and blocks requests in Banker-Only mode', () => {
    let { state, p1 } = setupFourPlayerGame();

    // Player requests Pass GO -> cash stays $1,500 until Banker approves!
    const reqRes = applyGameAction(state, { type: 'REQUEST_PASS_GO', playerId: p1 });
    expect(reqRes.ok).toBe(true);
    state = reqRes.state;
    expect(state.players[0].cash).toBe(1500);
    expect(state.payoutRequests).toHaveLength(1);

    // Banker approves request -> cash becomes $1,700 and queue empties
    state = mustApply(state, {
      type: 'APPROVE_BANK_PAYOUT',
      requestId: state.payoutRequests[0].id,
    });
    expect(state.players[0].cash).toBe(1700);
    expect(state.payoutRequests).toHaveLength(0);

    // Switch to Banker-Only mode -> player Pass GO requests rejected, Banker PASS_GO works
    state = mustApply(state, {
      type: 'UPDATE_RULES',
      rules: { passGoPlayerMode: 'banker_only' },
    });
    const blockedReq = applyGameAction(state, { type: 'REQUEST_PASS_GO', playerId: p1 });
    expect(blockedReq.ok).toBe(false);

    state = mustApply(state, { type: 'PASS_GO', playerId: p1 });
    expect(state.players[0].cash).toBe(1900);
  });

  it('queues player Property Purchase requests for Banker board-spot verification before transferring deed', () => {
    let { state, p1, p2 } = setupFourPlayerGame();

    // p1 requests to purchase Park Place ($350) -> not owned yet, cash still $1,500
    state = mustApply(state, {
      type: 'REQUEST_PROPERTY_PURCHASE',
      playerId: p1,
      propertyId: 'park_place',
    });
    expect(state.properties.park_place.ownerId).toBeNull();
    expect(state.players[0].cash).toBe(1500);
    expect(state.propertyPurchaseRequests).toHaveLength(1);

    // p2 also requests Park Place before Banker decides -> both queued, approval of p1 clears all Park Place requests
    state = mustApply(state, {
      type: 'REQUEST_PROPERTY_PURCHASE',
      playerId: p2,
      propertyId: 'park_place',
    });
    expect(state.propertyPurchaseRequests).toHaveLength(2);

    state = mustApply(state, {
      type: 'APPROVE_PROPERTY_PURCHASE',
      requestId: state.propertyPurchaseRequests[0].id,
    });
    expect(state.properties.park_place.ownerId).toBe(p1);
    expect(state.players[0].cash).toBe(1150);
    expect(state.propertyPurchaseRequests).toHaveLength(0);
  });
});
