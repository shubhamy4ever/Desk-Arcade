import React from 'react';
import { SUIT_SYMBOL, isRedSuit, type Card, type Suit } from './deck';

export const CardFace: React.FC<{
  card: Card;
  selected?: boolean;
  disabled?: boolean;
  highlight?: 'none' | 'good' | 'bad' | 'playable';
  size?: 'xs' | 'sm' | 'md';
  onClick?: () => void;
}> = ({
  card,
  selected,
  disabled,
  highlight = 'none',
  size = 'md',
  onClick,
}) => {
  const red = !card.joker && isRedSuit(card.suit);
  const symbol = card.joker ? '🃏' : SUIT_SYMBOL[card.suit];

  const dims =
    size === 'xs'
      ? 'w-10 h-14 rounded-lg text-[10px] p-1'
      : size === 'sm'
        ? 'w-12 h-[70px] rounded-xl text-xs p-1.5'
        : 'w-[56px] h-[80px] rounded-xl text-sm p-1.5';

  const ring =
    highlight === 'bad'
      ? 'border-rose-500 ring-2 ring-rose-500/40'
      : highlight === 'good'
        ? 'border-emerald-400 ring-2 ring-emerald-400/40'
        : selected
          ? 'border-cyan-400 ring-2 ring-cyan-400/40 -translate-y-2 shadow-[0_8px_20px_rgba(34,211,238,0.28)]'
          : highlight === 'playable'
            ? 'border-amber-400/80 shadow-[0_0_12px_rgba(251,191,36,0.22)]'
            : 'border-slate-300/20';

  if (card.joker) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled || !onClick}
        className={`relative shrink-0 bg-gradient-to-br from-amber-100 to-rose-100 border-2 flex flex-col items-center justify-center transition ${dims} ${ring} ${
          onClick && !disabled ? 'cursor-pointer active:scale-95' : 'cursor-default'
        } ${disabled ? 'opacity-45' : ''}`}
      >
        <span className={size === 'xs' ? 'text-lg' : 'text-2xl'}>🃏</span>
        <span className="text-[8px] font-black text-rose-700 tracking-tighter">JOKER</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || !onClick}
      className={`relative shrink-0 bg-[#F8FAFC] border-2 flex flex-col justify-between transition select-none ${dims} ${ring} ${
        onClick && !disabled ? 'cursor-pointer active:scale-95' : 'cursor-default'
      } ${disabled ? 'opacity-45' : ''}`}
    >
      <div className={`flex flex-col items-start leading-none font-black ${red ? 'text-rose-600' : 'text-slate-900'}`}>
        <span>{card.rank}</span>
        <span className="text-[10px]">{symbol}</span>
      </div>
      <div className={`self-center leading-none ${size === 'xs' ? 'text-base' : 'text-xl'} ${red ? 'text-rose-600' : 'text-slate-900'}`}>
        {symbol}
      </div>
      <div className={`self-end text-[9px] leading-none font-bold opacity-60 ${red ? 'text-rose-600' : 'text-slate-900'}`}>
        {card.rank}
      </div>
    </button>
  );
};

export const CardBack: React.FC<{
  size?: 'xs' | 'sm' | 'md';
  label?: string;
  onClick?: () => void;
}> = ({ size = 'sm', label, onClick }) => {
  const dims =
    size === 'xs'
      ? 'w-10 h-14 rounded-lg'
      : size === 'sm'
        ? 'w-12 h-[70px] rounded-xl'
        : 'w-[56px] h-[80px] rounded-xl';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`shrink-0 ${dims} border-2 border-cyan-500/40 bg-gradient-to-br from-slate-800 via-slate-900 to-cyan-950 flex items-center justify-center shadow ${
        onClick ? 'cursor-pointer hover:-translate-y-1 hover:border-cyan-300 active:scale-95 transition' : 'cursor-default'
      }`}
    >
      <span className="text-xs font-black text-cyan-300/80">{label ?? '◆'}</span>
    </button>
  );
};

export const HandFan: React.FC<{
  cards: Card[];
  selectedIds?: string[];
  playableIds?: Set<string>;
  onCardClick?: (card: Card) => void;
  size?: 'xs' | 'sm' | 'md';
}> = ({ cards, selectedIds = [], playableIds, onCardClick, size = 'md' }) => (
  <div className="flex gap-1.5 overflow-x-auto pt-3 pb-2 px-1 w-full">
    {cards.map((card) => {
      const selected = selectedIds.includes(card.id);
      const isPlayable = playableIds ? playableIds.has(card.id) : true;
      return (
        <CardFace
          key={card.id}
          card={card}
          size={size}
          selected={selected}
          disabled={Boolean(playableIds && !isPlayable)}
          highlight={playableIds && isPlayable ? 'playable' : 'none'}
          onClick={onCardClick && isPlayable ? () => onCardClick(card) : undefined}
        />
      );
    })}
  </div>
);

export const SuitBadge: React.FC<{ suit: Suit; label?: string }> = ({ suit, label }) => {
  const red = isRedSuit(suit);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-black ${
        red
          ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
          : 'border-slate-600 bg-slate-800 text-slate-100'
      }`}
    >
      <span>{SUIT_SYMBOL[suit]}</span>
      {label && <span>{label}</span>}
    </span>
  );
};

export const TrickZone: React.FC<{
  trick: Array<{ playerId: string; nickname: string; color: string; card: Card }>;
  emptyLabel?: string;
}> = ({ trick, emptyLabel = 'No cards played yet' }) => (
  <div className="flex flex-wrap items-center justify-center gap-2 min-h-[86px]">
    {trick.length === 0 ? (
      <div className="text-xs text-slate-500">{emptyLabel}</div>
    ) : (
      trick.map((entry, idx) => (
        <div key={`${entry.playerId}_${idx}`} className="flex flex-col items-center gap-1">
          <CardFace card={entry.card} size="sm" />
          <span
            className="text-[10px] font-bold max-w-[58px] truncate"
            style={{ color: entry.color }}
          >
            {entry.nickname}
          </span>
        </div>
      ))
    )}
  </div>
);

