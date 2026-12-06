export const lightColors = {
  // Iris for buttons, the Orbit mark, and key highlights.
  primary: '#6D67E4',
  primaryDark: '#453C67',
  primaryLight: '#8A86EC',
  primarySoft: '#EEEDFC',
  primaryMuted: '#DDDBF8',

  // Tide for informational badges and soft icon fills.
  secondary: '#46C2CB',
  secondaryDark: '#2A8E96',
  secondaryLight: '#7ED4DB',
  secondarySoft: '#E5F6F7',

  accent: '#46C2CB',
  accentSoft: '#E5F6F7',

  // Butter for status chips, card accents, and organic shapes.
  highlight: '#F2F7A1',
  highlightSoft: '#F8FBD4',
  highlightText: '#453C67',

  // Warm paper, not stark white.
  background: '#FAF8F2',
  surface: '#FFFDF7',
  surfaceSubtle: '#F3EFE4',
  surfaceHover: '#E9E3D4',

  text: '#453C67',
  textSecondary: '#5C5478',
  muted: '#7A7394',
  placeholder: '#9A93AE',

  border: '#E6E0D2',
  borderSubtle: '#EFEADF',

  // Semantic Status Colors
  success: '#059669',       // Refined emerald
  successLight: '#10B981',
  successSoft: '#ECFDF5',   // Pastel mint fill
  successText: '#065F46',

  warning: '#D97706',       // Warm amber
  warningLight: '#F59E0B',
  warningSoft: '#FFFBEB',   // Pastel warm amber fill
  warningText: '#92400E',

  danger: '#DC2626',        // Clean crimson
  dangerLight: '#EF4444',
  dangerSoft: '#FEF2F2',    // Pastel rose fill
  dangerText: '#991B1B',

  info: '#46C2CB',
  infoSoft: '#E5F6F7',

  // Legacy mappings for backwards compatibility
  informative100: '#F0F9FF',
  informative200: '#BAE6FD',
  informative300: '#38BDF8',
  informative400: '#0284C7',
  informative500: '#0369A1',

  success100: '#ECFDF5',
  success200: '#A7F3D0',
  success300: '#34D399',
  success400: '#059669',
  success500: '#047857',

  warning100: '#FFFBEB',
  warning200: '#FDE68A',
  warning300: '#FBBF24',
  warning400: '#D97706',
  warning500: '#B45309',

  error100: '#FEF2F2',
  error200: '#FECACA',
  error300: '#F87171',
  error400: '#DC2626',
  error500: '#B91C1C',

  overlay: 'rgba(69, 60, 103, 0.45)',
};

export type ThemeColors = { [K in keyof typeof lightColors]: string };

export const darkColors: ThemeColors = {
  ...lightColors,
  primary: '#8B86F0',
  primaryDark: '#C9C4E8',
  primaryLight: '#B0ACF6',
  primarySoft: '#3A3560',
  primaryMuted: '#4A4474',
  secondary: '#46C2CB',
  secondaryDark: '#7ED4DB',
  secondaryLight: '#A8E4E8',
  secondarySoft: '#1E3A3C',
  accent: '#46C2CB',
  accentSoft: '#1E3A3C',
  highlight: '#F2F7A1',
  highlightSoft: '#3F4418',
  highlightText: '#453C67',
  background: '#241F36',
  surface: '#2E2844',
  surfaceSubtle: '#3A3452',
  surfaceHover: '#463F60',
  text: '#F7F4EA',
  textSecondary: '#D9D3E6',
  muted: '#B7AFC9',
  placeholder: '#8E86A4',
  border: '#4A4364',
  borderSubtle: '#3A3452',
  success: '#34D399',
  successLight: '#6EE7B7',
  successSoft: '#052E24',
  successText: '#A7F3D0',
  warning: '#FBBF24',
  warningLight: '#FCD34D',
  warningSoft: '#422006',
  warningText: '#FDE68A',
  danger: '#F87171',
  dangerLight: '#FCA5A5',
  dangerSoft: '#450A0A',
  dangerText: '#FECACA',
  info: '#60A5FA',
  infoSoft: '#172554',
  informative100: '#0C2637',
  informative200: '#164E63',
  informative300: '#22D3EE',
  informative400: '#67E8F9',
  informative500: '#A5F3FC',
  success100: '#052E24',
  success200: '#064E3B',
  success300: '#10B981',
  success400: '#34D399',
  success500: '#6EE7B7',
  warning100: '#422006',
  warning200: '#713F12',
  warning300: '#F59E0B',
  warning400: '#FBBF24',
  warning500: '#FDE68A',
  error100: '#450A0A',
  error200: '#7F1D1D',
  error300: '#EF4444',
  error400: '#F87171',
  error500: '#FCA5A5',
  overlay: 'rgba(0, 0, 0, 0.72)',
};

export const colors = lightColors;
