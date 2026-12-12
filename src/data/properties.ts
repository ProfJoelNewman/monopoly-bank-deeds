import type { PlayerTokenId, PropertyDef, PropertyGroup } from '../types/monopoly';

export const GROUP_ORDER: PropertyGroup[] = [
  'brown',
  'light_blue',
  'pink',
  'orange',
  'red',
  'yellow',
  'green',
  'dark_blue',
  'railroad',
  'utility',
];

export const GROUP_META: Record<
  PropertyGroup,
  { label: string; colorHex: string; textOnColor: '#FFFFFF' | '#0D1311'; count: number }
> = {
  brown: { label: 'Brown', colorHex: '#8B4513', textOnColor: '#FFFFFF', count: 2 },
  light_blue: { label: 'Light Blue', colorHex: '#38BDF8', textOnColor: '#0D1311', count: 3 },
  pink: { label: 'Pink', colorHex: '#EC4899', textOnColor: '#FFFFFF', count: 3 },
  orange: { label: 'Orange', colorHex: '#FF7A00', textOnColor: '#0D1311', count: 3 },
  red: { label: 'Red', colorHex: '#EF233C', textOnColor: '#FFFFFF', count: 3 },
  yellow: { label: 'Yellow', colorHex: '#FACC15', textOnColor: '#0D1311', count: 3 },
  green: { label: 'Green', colorHex: '#16A34A', textOnColor: '#FFFFFF', count: 3 },
  dark_blue: { label: 'Dark Blue', colorHex: '#1D4ED8', textOnColor: '#FFFFFF', count: 2 },
  railroad: { label: 'Railroads', colorHex: '#1E293B', textOnColor: '#FFFFFF', count: 4 },
  utility: { label: 'Utilities', colorHex: '#475569', textOnColor: '#FFFFFF', count: 2 },
};

function makeStreet(
  id: string,
  boardPosition: number,
  name: string,
  shortName: string,
  group: Exclude<PropertyGroup, 'railroad' | 'utility'>,
  price: number,
  houseCost: number,
  rents: [number, number, number, number, number, number],
): PropertyDef {
  const meta = GROUP_META[group];
  const mortgageValue = Math.floor(price / 2);
  const transferInterestFee = Math.ceil(mortgageValue * 0.1);
  const unmortgageCost = mortgageValue + transferInterestFee;
  return {
    id,
    boardPosition,
    name,
    shortName,
    kind: 'street',
    group,
    groupLabel: meta.label,
    colorHex: meta.colorHex,
    textOnColor: meta.textOnColor,
    price,
    mortgageValue,
    unmortgageCost,
    transferInterestFee,
    houseCost,
    rents,
  };
}

function makeRailroad(
  id: string,
  boardPosition: number,
  name: string,
  shortName: string,
): PropertyDef {
  const meta = GROUP_META.railroad;
  return {
    id,
    boardPosition,
    name,
    shortName,
    kind: 'railroad',
    group: 'railroad',
    groupLabel: meta.label,
    colorHex: meta.colorHex,
    textOnColor: meta.textOnColor,
    price: 200,
    mortgageValue: 100,
    unmortgageCost: 110,
    transferInterestFee: 10,
    houseCost: 0,
    rents: [25, 50, 100, 200],
  };
}

function makeUtility(
  id: string,
  boardPosition: number,
  name: string,
  shortName: string,
): PropertyDef {
  const meta = GROUP_META.utility;
  return {
    id,
    boardPosition,
    name,
    shortName,
    kind: 'utility',
    group: 'utility',
    groupLabel: meta.label,
    colorHex: meta.colorHex,
    textOnColor: meta.textOnColor,
    price: 150,
    mortgageValue: 75,
    unmortgageCost: 83, // 75 + ceil(7.5) = 83
    transferInterestFee: 8, // ceil(7.5) = 8
    houseCost: 0,
    rents: [],
  };
}

/**
 * Complete canonical 28-deed US Standard Monopoly dataset in board order.
 */
export const MONOPOLY_PROPERTIES: PropertyDef[] = [
  // Brown (2)
  makeStreet('mediterranean_ave', 1, 'Mediterranean Avenue', 'Mediterranean', 'brown', 60, 50, [2, 10, 30, 90, 160, 250]),
  makeStreet('baltic_ave', 3, 'Baltic Avenue', 'Baltic Ave', 'brown', 60, 50, [4, 20, 60, 180, 320, 450]),

  // Railroad 1
  makeRailroad('reading_rr', 5, 'Reading Railroad', 'Reading RR'),

  // Light Blue (3)
  makeStreet('oriental_ave', 6, 'Oriental Avenue', 'Oriental Ave', 'light_blue', 100, 50, [6, 30, 90, 270, 400, 550]),
  makeStreet('vermont_ave', 8, 'Vermont Avenue', 'Vermont Ave', 'light_blue', 100, 50, [6, 30, 90, 270, 400, 550]),
  makeStreet('connecticut_ave', 9, 'Connecticut Avenue', 'Connecticut', 'light_blue', 120, 50, [8, 40, 100, 300, 450, 600]),

  // Pink (3)
  makeStreet('st_charles_place', 11, 'St. Charles Place', 'St. Charles', 'pink', 140, 100, [10, 50, 150, 450, 625, 750]),
  makeUtility('electric_company', 12, 'Electric Company', 'Electric Co.'),
  makeStreet('states_ave', 13, 'States Avenue', 'States Ave', 'pink', 140, 100, [10, 50, 150, 450, 625, 750]),
  makeStreet('virginia_ave', 14, 'Virginia Avenue', 'Virginia Ave', 'pink', 160, 100, [12, 60, 180, 500, 700, 900]),

  // Railroad 2
  makeRailroad('pennsylvania_rr', 15, 'Pennsylvania Railroad', 'Penn. RR'),

  // Orange (3)
  makeStreet('st_james_place', 16, 'St. James Place', 'St. James', 'orange', 180, 100, [14, 70, 200, 550, 750, 950]),
  makeStreet('tennessee_ave', 18, 'Tennessee Avenue', 'Tennessee', 'orange', 180, 100, [14, 70, 200, 550, 750, 950]),
  makeStreet('new_york_ave', 19, 'New York Avenue', 'New York Ave', 'orange', 200, 100, [16, 80, 220, 600, 800, 1000]),

  // Red (3)
  makeStreet('kentucky_ave', 21, 'Kentucky Avenue', 'Kentucky Ave', 'red', 220, 150, [18, 90, 250, 700, 875, 1050]),
  makeStreet('indiana_ave', 23, 'Indiana Avenue', 'Indiana Ave', 'red', 220, 150, [18, 90, 250, 700, 875, 1050]),
  makeStreet('illinois_ave', 24, 'Illinois Avenue', 'Illinois Ave', 'red', 240, 150, [20, 100, 300, 750, 925, 1100]),

  // Railroad 3
  makeRailroad('bo_rr', 25, 'B. & O. Railroad', 'B. & O. RR'),

  // Yellow (3)
  makeStreet('atlantic_ave', 26, 'Atlantic Avenue', 'Atlantic Ave', 'yellow', 260, 150, [22, 110, 330, 800, 975, 1150]),
  makeStreet('ventnor_ave', 27, 'Ventnor Avenue', 'Ventnor Ave', 'yellow', 260, 150, [22, 110, 330, 800, 975, 1150]),
  makeUtility('water_works', 28, 'Water Works', 'Water Works'),
  makeStreet('marvin_gardens', 29, 'Marvin Gardens', 'Marvin Gdns', 'yellow', 280, 150, [24, 120, 360, 850, 1025, 1200]),

  // Green (3)
  makeStreet('pacific_ave', 31, 'Pacific Avenue', 'Pacific Ave', 'green', 300, 200, [26, 130, 390, 900, 1100, 1275]),
  makeStreet('north_carolina_ave', 32, 'North Carolina Avenue', 'N. Carolina', 'green', 300, 200, [26, 130, 390, 900, 1100, 1275]),
  makeStreet('pennsylvania_ave', 34, 'Pennsylvania Avenue', 'Penn. Ave', 'green', 320, 200, [28, 150, 450, 1000, 1200, 1400]),

  // Railroad 4
  makeRailroad('short_line', 35, 'Short Line', 'Short Line'),

  // Dark Blue (2)
  makeStreet('park_place', 37, 'Park Place', 'Park Place', 'dark_blue', 350, 200, [35, 175, 500, 1100, 1300, 1500]),
  makeStreet('boardwalk', 39, 'Boardwalk', 'Boardwalk', 'dark_blue', 400, 200, [50, 200, 600, 1400, 1700, 2000]),
];

export const PROPERTY_BY_ID: Record<string, PropertyDef> = Object.fromEntries(
  MONOPOLY_PROPERTIES.map((p) => [p.id, p]),
);

export const PROPERTIES_BY_GROUP: Record<PropertyGroup, PropertyDef[]> = GROUP_ORDER.reduce(
  (acc, group) => {
    acc[group] = MONOPOLY_PROPERTIES.filter((p) => p.group === group);
    return acc;
  },
  {} as Record<PropertyGroup, PropertyDef[]>,
);

export const PLAYER_TOKENS: {
  id: PlayerTokenId;
  label: string;
  emoji: string;
  accentColor: string;
}[] = [
  { id: 'top_hat', label: 'Top Hat', emoji: '🎩', accentColor: '#D4AF37' },
  { id: 'scottie_dog', label: 'Scottie Dog', emoji: '🐕', accentColor: '#38BDF8' },
  { id: 'racecar', label: 'Racecar', emoji: '🏎️', accentColor: '#EF4444' },
  { id: 'battleship', label: 'Battleship', emoji: '🚢', accentColor: '#10B981' },
  { id: 'thimble', label: 'Thimble', emoji: '🪡', accentColor: '#A855F7' },
  { id: 'boot', label: 'Boot', emoji: '🥾', accentColor: '#F59E0B' },
  { id: 'wheelbarrow', label: 'Wheelbarrow', emoji: '🛒', accentColor: '#EC4899' },
  { id: 'cat', label: 'Hazel Cat', emoji: '🐈', accentColor: '#14B8A6' },
];

export const BANK_PAYOUT_PRESETS: { label: string; amount: number; reason: string }[] = [
  { label: 'Bank Error in Your Favor', amount: 200, reason: 'Community Chest: Bank error in your favor' },
  { label: 'Building & Loan Matures', amount: 150, reason: 'Chance: Building and loan matures' },
  { label: 'Holiday Fund / Inheritance', amount: 100, reason: 'Community Chest: Holiday fund / Inheritance' },
  { label: 'Life Insurance Matures', amount: 100, reason: 'Community Chest: Life insurance matures' },
  { label: 'Bank Pays You Dividend', amount: 50, reason: 'Chance: Bank pays you dividend of $50' },
  { label: 'Sale of Stock', amount: 50, reason: 'Community Chest: From sale of stock you get $50' },
  { label: 'Consultancy Fee', amount: 25, reason: 'Community Chest: Receive $25 consultancy fee' },
  { label: 'Income Tax Refund', amount: 20, reason: 'Community Chest: Income tax refund' },
  { label: '2nd Prize Beauty Contest', amount: 10, reason: 'Community Chest: Second prize in a beauty contest' },
];

export const TAX_AND_FINE_PRESETS: {
  id: string;
  label: string;
  amount: number;
  reason: string;
}[] = [
  { id: 'income_tax', label: 'Income Tax ($200)', amount: 200, reason: 'Income Tax' },
  { id: 'luxury_tax', label: 'Luxury Tax ($100)', amount: 100, reason: 'Luxury Tax' },
  { id: 'luxury_tax_75', label: 'Classic Luxury Tax ($75)', amount: 75, reason: 'Luxury Tax (Classic)' },
  { id: 'jail_bail', label: 'Jail Bail Fine ($50)', amount: 50, reason: 'Jail Bail Fine' },
  { id: 'hospital_fee', label: 'Hospital Fees ($100)', amount: 100, reason: 'Community Chest: Hospital fees' },
  { id: 'doctor_school_50', label: "Doctor's / School Fee ($50)", amount: 50, reason: "Doctor's / School fees" },
  { id: 'classic_school_150', label: 'Classic School Tax ($150)', amount: 150, reason: 'Community Chest: School fees ($150)' },
  { id: 'speeding_15', label: 'Speeding / Poor Tax ($15)', amount: 15, reason: 'Chance: Speeding fine' },
];
