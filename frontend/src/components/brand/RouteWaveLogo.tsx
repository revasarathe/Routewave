import React from 'react';

interface LogoProps {
  variant?: 'horizontal' | 'icon';
  theme?: 'dark' | 'light';
  className?: string;
}

export const RouteWaveLogo: React.FC<LogoProps> = ({
  variant = 'horizontal',
  theme = 'dark',
  className = '',
}) => {
  if (variant === 'icon') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className={className || 'h-9 w-9'}
        role="img"
        aria-label="RouteWave Icon"
      >
        <defs>
          <linearGradient id="rwIconGradReact" x1="8" y1="54" x2="56" y2="10" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2DD4BF" />
            <stop offset="65%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="15"
          fill="#061A1E"
          stroke={theme === 'dark' ? '#2DD4BF' : '#0F766E'}
          strokeWidth="2"
        />
        <path
          d="M12 46C18.5 40.5 25 51.5 31.5 46C38 40.5 44.5 49 52 44.5"
          stroke="#2DD4BF"
          strokeOpacity="0.7"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M14 40C15 26 24 24 29.5 33C33.8 40 41 38 45.2 29.2C47.5 24.4 50 21.5 50 17.8C50 14 47 11 43.2 11C39.4 11 36.4 14 36.4 17.8C36.4 22.3 41.2 26.5 43.2 29"
          stroke="url(#rwIconGradReact)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="43.2" cy="17.8" r="2.6" fill="#E8C27A" />
        <circle cx="14" cy="40" r="3.2" fill="#2DD4BF" stroke="#D1E6EC" strokeWidth="1.2" />
        <path d="M18.5 20.5C21 18 24.5 18 27 20.5" stroke="#2DD4BF" strokeWidth="1.8" strokeLinecap="round" />
        <path
          d="M20.8 23.2C22.2 21.8 23.5 21.8 24.8 23.2"
          stroke="#2DD4BF"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
      </svg>
    );
  }

  const isDark = theme === 'dark';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 260 56"
      fill="none"
      className={className || 'h-9 w-auto'}
      role="img"
      aria-label="RouteWave — Your Operations. Intelligently Connected."
    >
      <defs>
        <linearGradient id="rwRouteGradReact" x1="6" y1="44" x2="48" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2DD4BF" />
          <stop offset="65%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="4"
        width="48"
        height="48"
        rx="12"
        fill={isDark ? '#0B2528' : '#0B1220'}
        stroke="#2DD4BF"
        strokeOpacity="0.28"
        strokeWidth="1.4"
      />
      <path
        d="M10 38C15.5 33.2 21 42.5 26.5 38C32 33.2 37.2 40.5 42.5 36.5"
        stroke="#2DD4BF"
        strokeOpacity="0.72"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M11.5 33C12.5 22 19.8 20.5 24 27.5C27.5 33.5 33.5 32 37 24.5C39 20.5 41 18 41 15C41 11.9 38.5 9.5 35.5 9.5C32.5 9.5 30 11.9 30 15C30 18.8 34 22.2 35.5 24.2"
        stroke="url(#rwRouteGradReact)"
        strokeWidth="2.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="35.5" cy="15" r="2.1" fill="#E8C27A" />
      <circle cx="11.5" cy="33" r="2.6" fill="#2DD4BF" stroke="#D1E6EC" strokeWidth="1.1" />
      <path d="M15.5 17.5C17.5 15.5 20.5 15.5 22.5 17.5" stroke="#2DD4BF" strokeWidth="1.5" strokeLinecap="round" />

      <text
        x="62"
        y="30"
        fontFamily="Plus Jakarta Sans, Inter, system-ui, sans-serif"
        fontSize="21"
        fontWeight="700"
        letterSpacing="-0.5"
        fill={isDark ? '#F8FAFC' : '#0B1220'}
      >
        Route
        <tspan fill={isDark ? '#2DD4BF' : '#0F766E'}>Wave</tspan>
      </text>
      <text
        x="63"
        y="43"
        fontFamily="Plus Jakarta Sans, Inter, system-ui, sans-serif"
        fontSize="8.5"
        fontWeight="600"
        letterSpacing="0.8"
        fill={isDark ? '#94A3B8' : '#475569'}
      >
        OPERATIONS INTELLIGENCE
      </text>
    </svg>
  );
};
