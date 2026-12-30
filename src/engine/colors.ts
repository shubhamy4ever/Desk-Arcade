export const PLAYER_COLORS = [
  '#22D3EE', // Electric Cyan
  '#F43F5E', // Neon Rose
  '#A3E635', // Acid Lime
  '#FBBF24', // Vivid Amber
  '#A855F7', // Bright Violet
  '#FB923C', // Hot Orange
] as const;

export const AVATAR_EMOJIS = [
  '😎',
  '😁',
  '🤓',
  '🤠',
  '🥳',
  '😈',
  '🥷',
  '🧙',
  '🤖',
  '🦊',
  '🐼',
  '🦁',
  '🐯',
  '🐱',
  '🐸',
  '🐵',
  '🦄',
  '😇',
] as const;

export function pickDistinctColor(usedColors: Iterable<string>, seedIndex = 0): string {
  const used = new Set(Array.from(usedColors, (c) => c.toUpperCase()));
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const color = PLAYER_COLORS[(seedIndex + i) % PLAYER_COLORS.length];
    if (!used.has(color.toUpperCase())) return color;
  }
  return PLAYER_COLORS[seedIndex % PLAYER_COLORS.length];
}

