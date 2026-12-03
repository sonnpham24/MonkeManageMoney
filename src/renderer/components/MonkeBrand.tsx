import React, { useState } from 'react';

interface LogoProps {
  size?: number;
  className?: string;
}

/**
 * Bespoke angular geometric monkey head emblem on warm espresso background.
 */
export function MonkeLogoMark({ size = 40, className = '' }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="MonkeManageMoney Logo"
    >
      <defs>
        <linearGradient id="monkeEspresso" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#26201C" />
          <stop offset="100%" stopColor="#14110F" />
        </linearGradient>
      </defs>

      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#monkeEspresso)" />

      {/* Geometric Left & Right Ears */}
      <polygon points="10,28 18,22 18,36 11,33" fill="#B84A24" />
      <polygon points="13,28.5 17,25 17,33 13.5,31.5" fill="#F4E9DC" />
      <polygon points="54,28 46,22 46,36 53,33" fill="#D9653B" />
      <polygon points="51,28.5 47,25 47,33 50.5,31.5" fill="#F4E9DC" />

      {/* Faceted Head Silhouette */}
      <polygon points="32,12 46,19 48,34 39,49 25,49 16,34 18,19" fill="#D9653B" />
      {/* Right Plane Shading */}
      <polygon points="32,12 46,19 48,34 39,49 32,49" fill="#C4532B" />

      {/* Brow & Cheek Cream Mask */}
      <polygon points="32,24.5 26.5,20 20.5,24 21.5,34 26.5,45.5 32,47.5 37.5,45.5 42.5,34 43.5,24 37.5,20" fill="#F7EFE5" />
      {/* Subtle Chin Highlight */}
      <polygon points="24,35.5 32,32.5 40,35.5 37,45.5 32,47.5 27,45.5" fill="#EADBC8" />

      {/* Alert Geometric Eyes with glint */}
      <circle cx="26.5" cy="28.5" r="2.3" fill="#1C1815" />
      <circle cx="37.5" cy="28.5" r="2.3" fill="#1C1815" />
      <circle cx="27.2" cy="27.8" r="0.8" fill="#F7EFE5" />
      <circle cx="38.2" cy="27.8" r="0.8" fill="#F7EFE5" />

      {/* Nostrils & Smile */}
      <polygon points="29.5,36 31,35 31,37" fill="#7C3419" />
      <polygon points="34.5,36 33,35 33,37" fill="#7C3419" />
      <path
        d="M27.2 40.5Q32 44 36.8 40.5"
        stroke="#7C3419"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

/**
 * Renders the generated raster icon when available, falling back seamlessly to MonkeLogoMark SVG.
 */
export function MonkeBrandIcon({ size = 40, className = '' }: LogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return <MonkeLogoMark size={size} className={className} />;
  }

  return (
    <img
      src="./icon.png"
      width={size}
      height={size}
      alt="MonkeManageMoney"
      onError={() => setImgFailed(true)}
      className={`rounded-xl object-cover shadow-sm ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

export function MonkeEmptyState({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
      <div className="mb-3 rounded-2xl p-2 bg-[#F3ECE3] dark:bg-[#231D19] border border-[#E6DDD1] dark:border-[#342C26] transition-transform duration-300 hover:scale-105">
        <MonkeLogoMark size={48} />
      </div>
      <p className="text-sm font-semibold text-stone-800 dark:text-stone-200">{title}</p>
      {subtitle && (
        <p className="mt-1 text-xs text-stone-500 dark:text-stone-400 max-w-xs">{subtitle}</p>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
