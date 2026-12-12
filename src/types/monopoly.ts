export type PropertyGroup =
  | 'brown'
  | 'light_blue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'dark_blue'
  | 'railroad'
  | 'utility';

export type PropertyKind = 'street' | 'railroad' | 'utility';

export interface PropertyDef {
  id: string;
  boardPosition: number;
  name: string;
  shortName: string;
  kind: PropertyKind;
  group: PropertyGroup;
  groupLabel: string;
  colorHex: string;
  textOnColor: '#FFFFFF' | '#0D1311';
  price: number;
  mortgageValue: number;
  unmortgageCost: number;
  transferInterestFee: number; // 10% fee when receiving a mortgaged property
  houseCost: number; // 0 for railroad/utility
  /**
   * For 'street': [base, 1H, 2H, 3H, 4H, hotel]
   * For 'railroad': [1RR, 2RR, 3RR, 4RR]
   * For 'utility': [] (calculated dynamically via diceRoll * 4 or 10)
   */
  rents: number[];
}

export interface PropertyState {
  propertyId: string;
  ownerId: string | null; // null = unowned in Bank
  mortgaged: boolean;
  /**
   * 0 = unimproved
   * 1..4 = number of houses
   * 5 = 1 hotel
   */
  buildings: 0 | 1 | 2 | 3 | 4 | 5;
}

export type PlayerTokenId =
  | 'top_hat'
  | 'scottie_dog'
  | 'racecar'
  | 'thimble'
  | 'boot'
  | 'battleship'
  | 'wheelbarrow'
  | 'cat';

export interface Player {
  id: string;
  name: string;
  token: PlayerTokenId;
  accentColor: string;
  cash: number;
  isProxy: boolean; // Managed by Banker (e.g. kids without phones or Banker's own seat)
  isBankrupt: boolean;
  bankruptTo: string | 'bank' | null;
  seatToken: string; // Persistent device token so phone reconnects cleanly
  connected: boolean;
  lastSeenAt: number;
}

export type JailCardId = 'chance_goojf' | 'chest_goojf';

export interface JailCardState {
  id: JailCardId;
  label: string;
  ownerId: string | null; // null = in deck
}

export interface HouseRules {
  startingCash: number; // default 1500
  passGoAmount: number; // default 200
  landOnGoDouble: boolean; // optional $400 when landing directly on GO
  passGoPlayerMode: 'request_approval' | 'banker_only'; // players request Banker approval OR only Banker can send
  freeParkingMode: 'classic' | 'jackpot'; // classic = taxes/fines -> Bank; jackpot = taxes/fines -> Free Parking pot
  freeParkingSeed: number; // optional starting/reset seed from Bank (default 0)
  evenBuilding: boolean; // default true
  enforceBuildingSupply: boolean; // default true (32 houses, 12 hotels)
  requireBankerApprovalForFreeParking: boolean; // default true for player self-claims
}

export type MortgageTransferMode =
  | 'pay_10_percent' // Official choice B: pay 10% fee now, keep mortgaged
  | 'unmortgage_now' // Official choice A: pay mortgageValue + 10% now, becomes unmortgaged
  | 'waive_fee'; // Common family house rule: keep mortgaged with $0 fee now

export interface TradeOffer {
  id: string;
  createdAt: number;
  fromPlayerId: string;
  toPlayerId: string;
  offerCash: number;
  offerProperties: string[];
  offerJailCards: JailCardId[];
  requestCash: number;
  requestProperties: string[];
  requestJailCards: JailCardId[];
  proposerMortgageMode?: MortgageTransferMode;
  note: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
}

export interface RentRequest {
  id: string;
  createdAt: number;
  landlordId: string;
  tenantId: string;
  propertyId: string;
  diceRoll?: number;
  chanceMultiplier?: boolean;
  amount: number;
  note: string;
}

export interface FreeParkingClaimRequest {
  id: string;
  createdAt: number;
  playerId: string;
}

export interface BankPayoutRequest {
  id: string;
  createdAt: number;
  playerId: string;
  kind: 'pass_go' | 'land_go' | 'bank_card';
  amount: number;
  reason: string;
}

export interface PropertyPurchaseRequest {
  id: string;
  createdAt: number;
  playerId: string;
  propertyId: string;
  price: number;
}

export interface LiveAuction {
  id: string;
  propertyId: string;
  highBid: number;
  highBidderId: string | null;
  startedAt: number;
  status: 'open' | 'closed';
}

export type LedgerCategory =
  | 'setup'
  | 'go'
  | 'bank_payout'
  | 'tax_fine'
  | 'free_parking'
  | 'property_buy'
  | 'auction'
  | 'rent'
  | 'p2p_cash'
  | 'building'
  | 'mortgage'
  | 'trade'
  | 'bankruptcy'
  | 'adjustment'
  | 'undo';

export interface LedgerEntry {
  id: string;
  timestamp: number;
  category: LedgerCategory;
  summary: string;
  amount?: number;
  fromLabel?: string;
  toLabel?: string;
  actorName?: string;
  propertyIds?: string[];
}

export interface GameSnapshotCore {
  players: Player[];
  properties: Record<string, PropertyState>;
  jailCards: Record<JailCardId, JailCardState>;
  freeParkingPot: number;
  bankHouses: number;
  bankHotels: number;
  rules: HouseRules;
  trades: TradeOffer[];
  rentRequests: RentRequest[];
  freeParkingRequests: FreeParkingClaimRequest[];
  payoutRequests: BankPayoutRequest[];
  propertyPurchaseRequests: PropertyPurchaseRequest[];
  activeAuction: LiveAuction | null;
}

export interface UndoEntry {
  id: string;
  label: string;
  timestamp: number;
  snapshot: GameSnapshotCore;
}

export interface GameState extends GameSnapshotCore {
  roomCode: string;
  createdAt: number;
  updatedAt: number;
  version: number;
  status: 'lobby' | 'active' | 'finished';
  winnerId: string | null;
  ledger: LedgerEntry[];
  undoStack: UndoEntry[];
}

export type TaxOrFineType =
  | 'income_tax_flat'
  | 'income_tax_10pct'
  | 'luxury_tax'
  | 'luxury_tax_classic_75'
  | 'jail_bail'
  | 'card_fine'
  | 'street_repairs';

export type GameAction =
  | {
      type: 'START_GAME';
    }
  | {
      type: 'UPDATE_RULES';
      rules: Partial<HouseRules>;
    }
  | {
      type: 'ADD_PLAYER';
      name: string;
      token?: PlayerTokenId;
      isProxy?: boolean;
      seatToken?: string;
      playerId?: string;
    }
  | {
      type: 'CLAIM_SEAT';
      playerId: string;
      seatToken: string;
      forceRebind?: boolean;
    }
  | {
      type: 'SET_PLAYER_CONNECTION';
      playerId: string;
      connected: boolean;
    }
  | {
      type: 'REMOVE_PLAYER';
      playerId: string;
    }
  | {
      type: 'PASS_GO';
      playerId: string;
      landedExact?: boolean;
    }
  | {
      type: 'REQUEST_PASS_GO';
      playerId: string;
      landedExact?: boolean;
    }
  | {
      type: 'REQUEST_BANK_PAYOUT';
      playerId: string;
      amount: number;
      reason: string;
    }
  | {
      type: 'APPROVE_BANK_PAYOUT';
      requestId: string;
    }
  | {
      type: 'DISMISS_BANK_PAYOUT';
      requestId: string;
    }
  | {
      type: 'BANK_PAY_PLAYER';
      playerId: string;
      amount: number;
      reason: string;
      category?: 'bank_payout' | 'adjustment';
    }
  | {
      type: 'BANK_ADJUST_CASH';
      playerId: string;
      delta: number; // positive or negative
      reason: string;
    }
  | {
      type: 'PLAYER_PAY_BANK_OR_FP';
      playerId: string;
      amount: number;
      reason: string;
      taxType?: TaxOrFineType;
      destination?: 'auto' | 'bank' | 'free_parking';
    }
  | {
      type: 'PAY_STREET_REPAIRS';
      playerId: string;
      perHouse: number;
      perHotel: number;
      cardLabel?: string;
      destination?: 'auto' | 'bank' | 'free_parking';
    }
  | {
      type: 'MULTI_PLAYER_CARD';
      playerId: string;
      direction: 'pay_each' | 'collect_from_each';
      amountPerPlayer: number;
      reason: string;
    }
  | {
      type: 'REQUEST_FREE_PARKING';
      playerId: string;
    }
  | {
      type: 'DISMISS_FREE_PARKING_REQUEST';
      requestId: string;
    }
  | {
      type: 'CLAIM_FREE_PARKING';
      playerId: string;
      approvedByBanker?: boolean;
    }
  | {
      type: 'BANK_SEED_FREE_PARKING';
      amount: number;
      mode: 'add' | 'set';
    }
  | {
      type: 'ISSUE_OR_BUY_PROPERTY';
      playerId: string;
      propertyId: string;
      priceOverride?: number; // undefined = official list price; custom = auction/grant
      isAuction?: boolean;
    }
  | {
      type: 'REQUEST_PROPERTY_PURCHASE';
      playerId: string;
      propertyId: string;
    }
  | {
      type: 'APPROVE_PROPERTY_PURCHASE';
      requestId: string;
    }
  | {
      type: 'DISMISS_PROPERTY_PURCHASE';
      requestId: string;
    }
  | {
      type: 'BANK_REASSIGN_PROPERTY';
      propertyId: string;
      newOwnerId: string | null;
    }
  | {
      type: 'START_AUCTION';
      propertyId: string;
      startingBid?: number;
    }
  | {
      type: 'PLACE_AUCTION_BID';
      playerId: string;
      bidAmount: number;
    }
  | {
      type: 'COMPLETE_AUCTION';
    }
  | {
      type: 'CANCEL_AUCTION';
    }
  | {
      type: 'PAY_RENT';
      tenantId: string;
      propertyId: string;
      diceRoll?: number;
      chanceMultiplier?: boolean; // 2x Nearest Railroad or 10x Nearest Utility card
      rentRequestId?: string;
    }
  | {
      type: 'REQUEST_RENT';
      landlordId: string;
      tenantId: string;
      propertyId: string;
      diceRoll?: number;
      chanceMultiplier?: boolean;
      note?: string;
    }
  | {
      type: 'DISMISS_RENT_REQUEST';
      requestId: string;
    }
  | {
      type: 'TRANSFER_CASH';
      fromPlayerId: string;
      toPlayerId: string;
      amount: number;
      note?: string;
    }
  | {
      type: 'BUILD_PROPERTY';
      playerId: string;
      propertyId: string;
    }
  | {
      type: 'SELL_BUILDING';
      playerId: string;
      propertyId: string;
      liquidateFullHotel?: boolean; // When Bank has <4 houses left, sell entire hotel (5 levels) to 0
    }
  | {
      type: 'MORTGAGE_PROPERTY';
      playerId: string;
      propertyId: string;
    }
  | {
      type: 'LIQUIDATE_GROUP_AND_MORTGAGE';
      playerId: string;
      propertyId: string;
    }
  | {
      type: 'UNMORTGAGE_PROPERTY';
      playerId: string;
      propertyId: string;
    }
  | {
      type: 'ASSIGN_JAIL_CARD';
      cardId: JailCardId;
      playerId: string | null; // null = used / returned to deck
      reason?: string;
    }
  | {
      type: 'USE_JAIL_CARD';
      playerId: string;
      cardId: JailCardId;
    }
  | {
      type: 'PROPOSE_TRADE';
      fromPlayerId: string;
      toPlayerId: string;
      offerCash: number;
      offerProperties: string[];
      offerJailCards?: JailCardId[];
      requestCash: number;
      requestProperties: string[];
      requestJailCards?: JailCardId[];
      note?: string;
      executeImmediately?: boolean; // Banker / Proxy instant trade execution
      fromMortgageMode?: MortgageTransferMode;
      toMortgageMode?: MortgageTransferMode;
    }
  | {
      type: 'RESPOND_TRADE';
      tradeId: string;
      accept: boolean;
      actorPlayerId?: string;
      receiverMortgageMode?: MortgageTransferMode;
      proposerMortgageMode?: MortgageTransferMode;
    }
  | {
      type: 'DECLARE_BANKRUPTCY';
      playerId: string;
      creditor: string | 'bank'; // playerId of creditor or 'bank'
      creditorMortgageMode?: MortgageTransferMode;
    }
  | {
      type: 'UNDO_LAST';
    };
