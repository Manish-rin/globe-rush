// Crisp bespoke inline SVG icon library for Globe Rush (Collector's Edition UI).
// Eliminates generic OS emoji clutter on chrome while keeping instant zero-request loading.

export const ICONS = {
  logo: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="gr-gold" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fde68a"/>
        <stop offset="50%" stop-color="#f59e0b"/>
        <stop offset="100%" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="gr-sea" x1="14" y1="14" x2="50" y2="50" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#38bdf8"/>
        <stop offset="100%" stop-color="#1d4ed8"/>
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="29" fill="url(#gr-gold)"/>
    <circle cx="32" cy="32" r="24" fill="url(#gr-sea)" stroke="#fff7ed" stroke-width="1.5"/>
    <path d="M10 32h44M32 8v48M15 21c5 3 11 4.5 17 4.5S44 24 49 21M15 43c5-3 11-4.5 17-4.5s12 1.5 17 4.5" stroke="rgba(255,255,255,0.28)" stroke-width="1.4" stroke-linecap="round"/>
    <ellipse cx="32" cy="32" rx="11.5" ry="23.5" stroke="rgba(255,255,255,0.28)" stroke-width="1.4"/>
    <path d="M32 10L36.5 27.5L54 32L36.5 36.5L32 54L27.5 36.5L10 32L27.5 27.5L32 10Z" fill="#fffbeb" stroke="#78350f" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="32" cy="32" r="4.2" fill="#f59e0b" stroke="#78350f" stroke-width="1.2"/>
  </svg>`,

  pin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11Z" fill="currentColor" fill-opacity="0.22"/>
    <circle cx="12" cy="10" r="2.4" fill="currentColor"/>
  </svg>`,

  snap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M5 9.5a2 2 0 0 1 2-2h2.2a1.8 1.8 0 1 1 3.6 0H15a2 2 0 0 1 2 2v2.2a1.8 1.8 0 1 1 0 3.6V17.5a2 2 0 0 1-2 2h-2.2a1.8 1.8 0 1 0-3.6 0H7a2 2 0 0 1-2-2v-2.2a1.8 1.8 0 1 0 0-3.6V9.5Z" fill="currentColor" fill-opacity="0.2"/>
  </svg>`,

  link: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="6" cy="17" r="2.8" fill="currentColor" fill-opacity="0.26"/>
    <circle cx="12" cy="7" r="2.8" fill="currentColor" fill-opacity="0.26"/>
    <circle cx="18" cy="15" r="2.8" fill="currentColor" fill-opacity="0.26"/>
    <path d="M7.6 14.6L10.4 9.4M13.8 9.2L16.3 12.7"/>
  </svg>`,

  survival: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 2.8c.5 3.6 4.7 5.2 4.7 10a4.7 4.7 0 1 1-9.4 0c0-2 1-3.6 2.1-4.8-.1 1.4.8 2.4 1.8 2.4-.5-2.6-.1-5.3.8-7.6Z" fill="currentColor" fill-opacity="0.24"/>
  </svg>`,

  daily: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="currentColor" fill-opacity="0.16"/>
    <path d="M3.5 9.5h17M8 3.5v3M16 3.5v3"/>
    <path d="M12 12.4l.9 1.9 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1-1.5-1.5 2.1-.3.9-1.9Z" fill="currentColor" stroke="none"/>
  </svg>`,

  trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M7 4h10v4.5a5 5 0 0 1-10 0V4Z" fill="currentColor" fill-opacity="0.22"/>
    <path d="M7 6H4.5a2 2 0 0 0 0 4H7M17 6h2.5a2 2 0 0 1 0 4H17M12 13.5V17M8.5 20h7M9.5 17h5"/>
  </svg>`,

  crown: `<svg viewBox="0 0 24 24" fill="currentColor">
    <path d="M3 18L2 8l5.5 4.2L12 5l4.5 7.2L22 8l-1 10H3Z"/>
    <rect x="4" y="19.5" width="16" height="2" rx="1"/>
  </svg>`,

  coin: `<svg viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="9.5" fill="#f59e0b" stroke="#92400e" stroke-width="1.5"/>
    <circle cx="12" cy="12" r="6.8" fill="#fde047" stroke="#b45309" stroke-width="1"/>
    <path d="M12 8.2v7.6M10.2 10c0-.9.8-1.5 1.8-1.5s1.8.6 1.8 1.5-.8 1.4-1.8 1.6-1.8.7-1.8 1.6.8 1.5 1.8 1.5 1.8-.6 1.8-1.5" stroke="#92400e" stroke-width="1.35" stroke-linecap="round"/>
  </svg>`,

  star: `<svg viewBox="0 0 24 24" fill="#f59e0b">
    <path d="M12 2.8l2.8 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.6 6.3 20.7l1.1-6.5-4.7-4.6 6.5-.9L12 2.8Z"/>
  </svg>`,

  passport: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="5" y="3" width="14" height="18" rx="2.5" fill="currentColor" fill-opacity="0.18"/>
    <circle cx="12" cy="10.5" r="3.4"/>
    <path d="M8.6 10.5h6.8M9 17h6"/>
  </svg>`,

  palette: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 3a9 9 0 0 0 0 18h1.2a2.3 2.3 0 0 0 1.6-3.9 1.6 1.6 0 0 1 1.1-2.7H18a3 3 0 0 0 3-3c0-4.7-4-8.4-9-8.4Z" fill="currentColor" fill-opacity="0.18"/>
    <circle cx="8" cy="11" r="1" fill="currentColor"/>
    <circle cx="11" cy="7.5" r="1" fill="currentColor"/>
    <circle cx="15.5" cy="9" r="1" fill="currentColor"/>
  </svg>`,

  soundOn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M11 5L6 9H3v6h3l5 4V5Z" fill="currentColor" fill-opacity="0.2"/>
    <path d="M15.5 8.5a5 5 0 0 1 0 7M18.8 5.8a9 9 0 0 1 0 12.4"/>
  </svg>`,

  soundOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M11 5L6 9H3v6h3l5 4V5Z" fill="currentColor" fill-opacity="0.2"/>
    <path d="M21 9l-6 6M15 9l6 6"/>
  </svg>`,

  home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M3.5 10.5L12 3.5l8.5 7V20a1.5 1.5 0 0 1-1.5 1.5h-4.5V15h-5v6.5H5A1.5 1.5 0 0 1 3.5 20v-9.5Z" fill="currentColor" fill-opacity="0.16"/>
  </svg>`,

  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
  minus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M5 12h14"/></svg>`,
  reset: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/></svg>`,
  user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6" fill="currentColor" fill-opacity="0.2"/><path d="M5 20c.8-3.8 3.6-5.5 7-5.5s6.2 1.7 7 5.5"/></svg>`,
  flame: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c.6 3.7 4.8 5.4 4.8 10.2a4.8 4.8 0 1 1-9.6 0c0-2.1 1-3.7 2.1-4.9-.1 1.4.8 2.4 1.8 2.4-.5-2.6 0-5.3.9-7.7Z"/></svg>`,
  arrowRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`,
  radar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9" opacity="0.35"/><circle cx="12" cy="12" r="5" opacity="0.65"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 12l6-6"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>`,
  hint: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.5 1 1.3 1 2.1h5c0-.8.3-1.6 1-2.1A6 6 0 0 0 12 3Z" fill="currentColor" fill-opacity="0.2"/></svg>`,
  undo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>`,
};
