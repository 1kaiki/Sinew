// Tokens de design do Sinew. Existem três direções visuais; troque
// ACTIVE_THEME para mudar o app inteiro. O relógio usa a mesma paleta
// em watch/utils/theme.js.

export type ThemeName = 'brasa' | 'aco' | 'ferro' | 'noite';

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
    /** Azul para texto e ícones (no escuro, mais claro que o accent para ler bem). */
    accentText: string;
    onAccent: string;
    accentSoft: string;
    good: string;
    warn: string;
    bad: string;
    // "Palco": fundo escuro dos blocos imersivos (corpo, treino em andamento, destaques)
    stage: string;
    stage2: string;
    stageText: string;
    stageMuted: string;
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
      accentText: '#FF5A1F',
      onAccent: '#0E0F11',
      accentSoft: 'rgba(255,90,31,0.14)',
      good: '#3DDC84',
      warn: '#F5B83D',
      bad: '#FF4D4F',
      stage: '#000000',
      stage2: '#17181B',
      stageText: '#F4F3F0',
      stageMuted: '#A3A29E',
    },
  },
  // B — Aço: claro, quase monocromático, com um azul frio de destaque.
  aco: {
    name: 'aco',
    dark: false,
    colors: {
      bg: '#F4F5F7',
      surface: '#FFFFFF',
      surfaceAlt: '#F1F2F5',
      border: '#E4E6EB',
      text: '#0E1116',
      textMuted: '#5B6170',
      textFaint: '#6B7280',
      accent: '#2F5BFF',
      accentText: '#2F5BFF',
      onAccent: '#FFFFFF',
      accentSoft: '#E8EDFF',
      good: '#12B76A',
      warn: '#F2A93B',
      bad: '#D92D20',
      stage: '#0E1424',
      stage2: '#1A2236',
      stageText: '#F2F4FA',
      stageMuted: '#A9B2CC',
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
      accentText: '#B8F23A',
      onAccent: '#0B0D0C',
      accentSoft: 'rgba(184,242,58,0.12)',
      good: '#B8F23A',
      warn: '#F2C23A',
      bad: '#FF5C5C',
      stage: '#000000',
      stage2: '#151816',
      stageText: '#EEF2EF',
      stageMuted: '#9AA39D',
    },
  },
  // D — Noite (A+D, escolhido em 2026-12-13): o Aço no escuro. Fundo quase
  // preto puxado para o azul, o mesmo azul #2F5BFF de destaque e fotos dos
  // exercícios em tom azul-aço (scripts/gerar-fotos.py).
  noite: {
    name: 'noite',
    dark: true,
    colors: {
      bg: '#07090F',
      surface: '#121826',
      surfaceAlt: '#1A2131',
      border: '#232A3A',
      text: '#F2F4FA',
      textMuted: '#A3ACC4',
      textFaint: '#8790A8',
      accent: '#2F5BFF',
      accentText: '#8FA6FF',
      onAccent: '#FFFFFF',
      accentSoft: 'rgba(47,91,255,0.18)',
      good: '#2BD38A',
      warn: '#FFB547',
      bad: '#FF6B6B',
      stage: '#07090F',
      stage2: '#1A2131',
      stageText: '#F2F4FA',
      stageMuted: '#A3ACC4',
    },
  },
};

export const ACTIVE_THEME: ThemeName = 'noite';
export const theme = THEMES[ACTIVE_THEME];
export const c = theme.colors;

/**
 * Espaço livre embaixo das telas das abas: a barra de abas flutua por cima do
 * conteúdo (64 de altura mais a distância da borda e da barrinha do iPhone).
 */
export const BARRA_ABAS = 110;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, card: 20, xl: 24, stage: 28, pill: 999 } as const;

/**
 * Cores do mapa do corpo (docs/design.md). No palco escuro o corpo base é
 * azul-acinzentado; nas telas claras, cinza.
 */
export const body = {
  stage: { base: '#26304A', none: '#26304A', abaixo: '#F5B54A', ideal: '#8FA6FF', evoluindo: '#5B7CFF', foco: '#5B7CFF', apoio: '#8FA6FF' },
  light: { base: '#D9DCE3', none: '#D9DCE3', abaixo: '#F5B54A', ideal: '#8FA6FF', evoluindo: '#2F5BFF', foco: '#2F5BFF', apoio: '#8FA6FF' },
} as const;

/**
 * Letra do app: Inter, a mesma da logo. Na web (o app do iPhone) vem de
 * public/fonts com todos os pesos; no app nativo fica a letra do sistema,
 * que não precisa de um arquivo por peso. (Sem Platform: os testes leem
 * este arquivo sem o React Native.)
 */
export const fonte = typeof document !== 'undefined' ? { fontFamily: 'Inter, system-ui, -apple-system, sans-serif' } : {};

export const type = {
  hero: { ...fonte, fontSize: 64, fontWeight: '800' as const, letterSpacing: -2 },
  display: { ...fonte, fontSize: 40, fontWeight: '800' as const, letterSpacing: -1.2 },
  title: { ...fonte, fontSize: 28, fontWeight: '800' as const, letterSpacing: -0.8 },
  big: { ...fonte, fontSize: 22, fontWeight: '700' as const, letterSpacing: -0.5 },
  heading: { ...fonte, fontSize: 17, fontWeight: '600' as const, letterSpacing: -0.2 },
  body: { ...fonte, fontSize: 15, fontWeight: '400' as const },
  small: { ...fonte, fontSize: 13, fontWeight: '400' as const },
  label: { ...fonte, fontSize: 13, fontWeight: '600' as const },
  field: { ...fonte, fontSize: 13, fontWeight: '500' as const },
  number: { fontVariant: ['tabular-nums' as const] },
};
