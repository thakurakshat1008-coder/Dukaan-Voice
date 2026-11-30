import { useId } from 'react';

interface DukaanVoiceLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom DukaanVoice AI geometric brand emblem:
 * Combines a stylized Indian storefront canopy ("Dukaan"),
 * symmetrical acoustic voice waveform ("Voice"), and a warm
 * shagun-gold AI resonance star inside a deep emerald-to-cobalt crest.
 */
export function DukaanVoiceLogo({
  size = 40,
  className = '',
}: DukaanVoiceLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgGradId = `dv-bg-${uid}`;
  const sheenGradId = `dv-sheen-${uid}`;
  const goldGradId = `dv-gold-${uid}`;
  const waveGradId = `dv-wave-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="DukaanVoice AI Logo"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient
          id={bgGradId}
          x1="4"
          y1="3"
          x2="44"
          y2="45"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#047857" />
          <stop offset="52%" stopColor="#0D6E7A" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>

        <linearGradient
          id={sheenGradId}
          x1="8"
          y1="4"
          x2="40"
          y2="44"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.42" />
          <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.22" />
        </linearGradient>

        <linearGradient
          id={goldGradId}
          x1="20"
          y1="9"
          x2="28"
          y2="39"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="55%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>

        <linearGradient
          id={waveGradId}
          x1="24"
          y1="17"
          x2="24"
          y2="35"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#DBEAFE" />
        </linearGradient>
      </defs>

      {/* Sculpted Squircle Crest */}
      <rect
        x="2"
        y="2"
        width="44"
        height="44"
        rx="13"
        fill={`url(#${bgGradId})`}
      />
      <rect
        x="2.75"
        y="2.75"
        width="42.5"
        height="42.5"
        rx="12.25"
        stroke={`url(#${sheenGradId})`}
        strokeWidth="1.5"
      />

      {/* Subtle Ambient Inner Halo */}
      <circle cx="24" cy="25" r="14" fill="#FFFFFF" fillOpacity="0.06" />

      {/* Stylized Indian Storefront Canopy ("Dukaan" Roofline) */}
      <path
        d="M11.5 16.5L14.2 11.4C14.7 10.5 15.6 10 16.6 10H31.4C32.4 10 33.3 10.5 33.8 11.4L36.5 16.5"
        stroke="#FFFFFF"
        strokeOpacity="0.92"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Scalloped Awning Trim */}
      <path
        d="M11.5 16.5C11.5 18.4 13.1 19.6 14.9 19.6C16.7 19.6 18 18.4 18.2 16.8C18.5 18.4 19.9 19.6 21.8 19.6C23.1 19.6 23.8 19.1 24 18.5C24.2 19.1 24.9 19.6 26.2 19.6C28.1 19.6 29.5 18.4 29.8 16.8C30 18.4 31.3 19.6 33.1 19.6C34.9 19.6 36.5 18.4 36.5 16.5"
        stroke="#FFFFFF"
        strokeOpacity="0.88"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Acoustic Voice Waveform ("Voice") */}
      <rect x="13" y="25.5" width="2.6" height="6.5" rx="1.3" fill={`url(#${waveGradId})`} fillOpacity="0.82" />
      <rect x="17.8" y="22.8" width="2.6" height="11.4" rx="1.3" fill={`url(#${waveGradId})`} fillOpacity="0.95" />
      <rect x="22.7" y="20.8" width="2.6" height="15.2" rx="1.3" fill={`url(#${goldGradId})`} />
      <rect x="27.6" y="22.8" width="2.6" height="11.4" rx="1.3" fill={`url(#${waveGradId})`} fillOpacity="0.95" />
      <rect x="32.4" y="25.5" width="2.6" height="6.5" rx="1.3" fill={`url(#${waveGradId})`} fillOpacity="0.82" />

      {/* Warm Shagun-Gold AI Resonance Spark above Canopy Center */}
      <path
        d="M24 5.2L24.85 7.4L27.05 8.25L24.85 9.1L24 11.3L23.15 9.1L20.95 8.25L23.15 7.4L24 5.2Z"
        fill={`url(#${goldGradId})`}
      />

      {/* Crisp Ledger Counter Horizon Line */}
      <path
        d="M14.5 39.2H33.5"
        stroke={`url(#${goldGradId})`}
        strokeOpacity="0.85"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface DukaanVoiceBrandProps {
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string;
  className?: string;
}

export function DukaanVoiceBrand({
  size = 'md',
  subtitle,
  className = '',
}: DukaanVoiceBrandProps) {
  const iconSize = size === 'sm' ? 30 : size === 'lg' ? 48 : 38;
  const titleCls =
    size === 'sm'
      ? 'text-[15px]'
      : size === 'lg'
        ? 'text-xl'
        : 'text-base';

  return (
    <div className={`flex items-center gap-2.5 min-w-0 ${className}`}>
      <DukaanVoiceLogo size={iconSize} className="drop-shadow-xs" />
      <div className="min-w-0">
        <span
          className={`font-display font-bold tracking-tight leading-none flex items-baseline whitespace-nowrap ${titleCls}`}
        >
          <span className="text-stone-900 dark:text-white">Dukaan</span>
          <span className="bg-gradient-to-r from-emerald-700 via-teal-700 to-blue-700 dark:from-emerald-400 dark:via-teal-300 dark:to-blue-400 bg-clip-text text-transparent">
            Voice
          </span>
          <span className="ml-1 text-[0.68em] font-semibold tracking-wider text-amber-600 dark:text-amber-400">
            AI
          </span>
        </span>
        {subtitle && (
          <span className="text-[11px] text-stone-500 dark:text-slate-400 block truncate mt-1">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}

export const DUKAANVOICE_LOGO_SVG_STRING = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 48 48" fill="none">
  <defs>
    <linearGradient id="bg" x1="4" y1="3" x2="44" y2="45" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#047857"/>
      <stop offset="52%" stop-color="#0D6E7A"/>
      <stop offset="100%" stop-color="#1D4ED8"/>
    </linearGradient>
    <linearGradient id="sheen" x1="8" y1="4" x2="40" y2="44" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.42"/>
      <stop offset="45%" stop-color="#FFFFFF" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#93C5FD" stop-opacity="0.22"/>
    </linearGradient>
    <linearGradient id="gold" x1="20" y1="9" x2="28" y2="39" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FDE68A"/>
      <stop offset="55%" stop-color="#FBBF24"/>
      <stop offset="100%" stop-color="#F59E0B"/>
    </linearGradient>
    <linearGradient id="wave" x1="24" y1="17" x2="24" y2="35" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="100%" stop-color="#DBEAFE"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#bg)"/>
  <rect x="2.75" y="2.75" width="42.5" height="42.5" rx="12.25" stroke="url(#sheen)" stroke-width="1.5"/>
  <circle cx="24" cy="25" r="14" fill="#FFFFFF" fill-opacity="0.06"/>
  <path d="M11.5 16.5L14.2 11.4C14.7 10.5 15.6 10 16.6 10H31.4C32.4 10 33.3 10.5 33.8 11.4L36.5 16.5" stroke="#FFFFFF" stroke-opacity="0.92" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M11.5 16.5C11.5 18.4 13.1 19.6 14.9 19.6C16.7 19.6 18 18.4 18.2 16.8C18.5 18.4 19.9 19.6 21.8 19.6C23.1 19.6 23.8 19.1 24 18.5C24.2 19.1 24.9 19.6 26.2 19.6C28.1 19.6 29.5 18.4 29.8 16.8C30 18.4 31.3 19.6 33.1 19.6C34.9 19.6 36.5 18.4 36.5 16.5" stroke="#FFFFFF" stroke-opacity="0.88" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="13" y="25.5" width="2.6" height="6.5" rx="1.3" fill="url(#wave)" fill-opacity="0.82"/>
  <rect x="17.8" y="22.8" width="2.6" height="11.4" rx="1.3" fill="url(#wave)" fill-opacity="0.95"/>
  <rect x="22.7" y="20.8" width="2.6" height="15.2" rx="1.3" fill="url(#gold)"/>
  <rect x="27.6" y="22.8" width="2.6" height="11.4" rx="1.3" fill="url(#wave)" fill-opacity="0.95"/>
  <rect x="32.4" y="25.5" width="2.6" height="6.5" rx="1.3" fill="url(#wave)" fill-opacity="0.82"/>
  <path d="M24 5.2L24.85 7.4L27.05 8.25L24.85 9.1L24 11.3L23.15 9.1L20.95 8.25L23.15 7.4L24 5.2Z" fill="url(#gold)"/>
  <path d="M14.5 39.2H33.5" stroke="url(#gold)" stroke-opacity="0.85" stroke-width="1.9" stroke-linecap="round"/>
</svg>`;
