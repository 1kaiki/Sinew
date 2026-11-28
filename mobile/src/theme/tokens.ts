// Tokens de design do Forja. Existem três direções visuais; troque
// ACTIVE_THEME para mudar o app inteiro. O relógio usa a mesma paleta
// em watch/utils/theme.js.

export type ThemeName = 'brasa' | 'aco' | 'ferro';

export interface Theme {
  name: ThemeName;
  dark: boolean;
  colors: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    border: string;
    text: string;
    textMuted: string;
    textFaint: string;
    accent: string;
    onAccent: string;
    accentSoft: string;
    good: string;
    warn: string;
    bad: string;
  };
}

export const THEMES: Record<ThemeName, Theme> = {
  // A — Brasa: escuro, com laranja de metal em brasa. Combina com o nome.
  brasa: {
    name: 'brasa',
    dark: true,
    colors: {
      bg: '#0E0F11',
      surface: '#17181B',
      surfaceAlt: '#1F2125',
      border: '#2A2C31',
      text: '#F4F3F0',
      textMuted: '#A3A29E',
      textFaint: '#6B6A67',
      accent: '#FF5A1F',
      onAccent: '#0E0F11',
      accentSoft: 'rgba(255,90,31,0.14)',
      good: '#3DDC84',
      warn: '#F5B83D',
      bad: '#FF4D4F',
    },
  },
  // B — Aço: claro, quase monocromático, com um azul frio de destaque.
  aco: {
    name: 'aco',
    dark: false,
    colors: {
      bg: '#F5F5F3',
      surface: '#FFFFFF',
      surfaceAlt: '#EDEDEA',
      border: '#E2E2DE',
      text: '#121314',
      textMuted: '#5E5F63',
      textFaint: '#9A9B9F',
      accent: '#2F5BFF',
      onAccent: '#FFFFFF',
      accentSoft: 'rgba(47,91,255,0.10)',
      good: '#13A35B',
      warn: '#C98A00',
      bad: '#D93A3A',
    },
  },
  // C — Ferro: escuro esverdeado com verde-limão, mais esportivo.
  ferro: {
    name: 'ferro',
    dark: true,
    colors: {
      bg: '#0B0D0C',
      surface: '#151816',
      surfaceAlt: '#1C201E',
      border: '#262B28',
      text: '#EEF2EF',
      textMuted: '#9AA39D',
      textFaint: '#626B65',
      accent: '#B8F23A',
      onAccent: '#0B0D0C',
      accentSoft: 'rgba(184,242,58,0.12)',
      good: '#B8F23A',
      warn: '#F2C23A',
      bad: '#FF5C5C',
    },
  },
};

export const ACTIVE_THEME: ThemeName = 'brasa';
export const theme = THEMES[ACTIVE_THEME];
export const c = theme.colors;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

export const type = {
  display: { fontSize: 40, fontWeight: '700' as const, letterSpacing: -1 },
  title: { fontSize: 24, fontWeight: '700' as const, letterSpacing: -0.4 },
  heading: { fontSize: 17, fontWeight: '600' as const },
  body: { fontSize: 15, fontWeight: '400' as const },
  small: { fontSize: 13, fontWeight: '400' as const },
  label: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.8, textTransform: 'uppercase' as const },
  number: { fontVariant: ['tabular-nums' as const] },
};
