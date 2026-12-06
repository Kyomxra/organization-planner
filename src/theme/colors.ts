export const lightColors = {
  // Blue for buttons, the Orbit mark, and key highlights.
  primary: '#2563EB',
  primaryDark: '#172554',
  primaryLight: '#3B82F6',
  primarySoft: '#EFF6FF',
  primaryMuted: '#DBEAFE',

  // Lighter blue for informational badges and soft icon fills.
  secondary: '#0EA5E9',
  secondaryDark: '#0369A1',
  secondaryLight: '#38BDF8',
  secondarySoft: '#E0F2FE',

  accent: '#38BDF8',
  accentSoft: '#EFF6FF',

  // Butter for status chips, card accents, and organic shapes.
  highlight: '#F2F7A1',
  highlightSoft: '#F8FBD4',
  highlightText: '#172554',

  // Cool blue-gray surfaces.
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceSubtle: '#F1F5F9',
  surfaceHover: '#E2E8F0',

  text: '#0F172A',
  textSecondary: '#334155',
  muted: '#64748B',
  placeholder: '#94A3B8',

  border: '#E2E8F0',
  borderSubtle: '#F1F5F9',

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

  info: '#0EA5E9',
  infoSoft: '#E0F2FE',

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

  overlay: 'rgba(15, 23, 42, 0.45)',
};

export type ThemeColors = { [K in keyof typeof lightColors]: string };

export const darkColors: ThemeColors = {
  ...lightColors,
  primary: '#60A5FA',
  primaryDark: '#1E40AF',
  primaryLight: '#93C5FD',
  primarySoft: '#172554',
  primaryMuted: '#1E3A8A',
  secondary: '#38BDF8',
  secondaryDark: '#7DD3FC',
  secondaryLight: '#BAE6FD',
  secondarySoft: '#0C2A43',
  accent: '#38BDF8',
  accentSoft: '#0C2A43',
  highlight: '#F2F7A1',
  highlightSoft: '#3F4418',
  highlightText: '#172554',
  background: '#0B1220',
  surface: '#111C32',
  surfaceSubtle: '#1E293B',
  surfaceHover: '#334155',
  text: '#F1F5F9',
  textSecondary: '#CBD5E1',
  muted: '#94A3B8',
  placeholder: '#64748B',
  border: '#334155',
  borderSubtle: '#1E293B',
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
