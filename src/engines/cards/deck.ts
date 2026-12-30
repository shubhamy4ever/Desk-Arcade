export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K';

export interface Card {
  id: string;
  rank: Rank;
  suit: Suit;
  joker?: boolean;
}

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: readonly Rank[] = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
];

export const SUIT_SYMBOL: Record<Suit, string> = {
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣',
};

export const SUIT_NAME: Record<Suit, string> = {
  S: 'Spades',
  H: 'Hearts',
  D: 'Diamonds',
  C: 'Clubs',
};

export function isRedSuit(suit: Suit): boolean {
  return suit === 'H' || suit === 'D';
}

/** Trick-taking power: 2 lowest, A highest (14). */
export const RANK_POWER: Record<Rank, number> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

/** Sorting order: A=1, 2=2 .. K=13. */
export const RANK_INDEX: Record<Rank, number> = {
  A: 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
};

/** Point value for Least Count (A=1, 2-10=face, J/Q/K=10). */
export const RANK_POINTS: Record<Rank, number> = {
  A: 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 10,
  Q: 10,
  K: 10,
};

const SUIT_SORT: Record<Suit, number> = { S: 0, H: 1, D: 2, C: 3 };

export function createDeck(deckCount = 1, includeJokers = 0): Card[] {
  const deck: Card[] = [];
  for (let d = 0; d < deckCount; d++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        deck.push({ id: `d${d}_${rank}${suit}`, rank, suit });
      }
    }
  }
  for (let j = 0; j < includeJokers; j++) {
    deck.push({ id: `joker_${j}`, rank: 'A', suit: 'S', joker: true });
  }
  return deck;
}

export function shuffleCards<T>(items: T[], rng: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function sortHand(cards: Card[], aceHigh = false): Card[] {
  return [...cards].sort((a, b) => {
    if (a.joker && !b.joker) return 1;
    if (!a.joker && b.joker) return -1;
    const sDiff = SUIT_SORT[a.suit] - SUIT_SORT[b.suit];
    if (sDiff !== 0) return sDiff;
    return aceHigh
      ? RANK_POWER[a.rank] - RANK_POWER[b.rank]
      : RANK_INDEX[a.rank] - RANK_INDEX[b.rank];
  });
}

export function sortByRank(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => {
    if (a.joker && !b.joker) return 1;
    if (!a.joker && b.joker) return -1;
    const rDiff = RANK_INDEX[a.rank] - RANK_INDEX[b.rank];
    if (rDiff !== 0) return rDiff;
    return SUIT_SORT[a.suit] - SUIT_SORT[b.suit];
  });
}

export function dealEvenly(deck: Card[], count: number): Card[][] {
  const hands: Card[][] = Array.from({ length: count }, () => []);
  deck.forEach((card, idx) => {
    hands[idx % count].push(card);
  });
  return hands;
}

export function formatCardShort(card: Card): string {
  return card.joker ? '🃏' : `${card.rank}${SUIT_SYMBOL[card.suit]}`;
}

