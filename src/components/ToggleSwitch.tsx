import React from 'react';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
}

/**
 * Tactile rounded pill toggle switch matching the warm tabletop palette.
 */
export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  label,
  disabled,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B4A]/70 disabled:opacity-45 cursor-pointer ${
      checked
        ? 'bg-[#FF6B4A] border-[#FF7D60]/70'
        : 'bg-[#181924] border-white/[0.14]'
    }`}
  >
    <span
      className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
        checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
      }`}
    />
  </button>
);
