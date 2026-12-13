import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useIsFocused, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BARRA_ABAS, c, radius, space, theme, type } from '@/theme/tokens';

// Componentes base do design (docs/design.md). Todas as telas usam estes
// blocos; para mudar o visual do app, mexa aqui e em tokens.ts.
// "Palco" (stage) é o bloco imersivo: corpo, treino em andamento e o topo
// das telas principais. No tema Noite (escuro) o app inteiro já é escuro, e
// o palco vira um cartão um pouco mais claro que o fundo. Botões, campos e
// seletores têm forma de pílula, como nas referências escolhidas.

export function Screen({
  children,
  scroll = true,
  padded = true,
  dark = false,
  footer,
  abas = false,
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  dark?: boolean;
  /** Fica fixo embaixo, fora da rolagem (botão principal da tela). */
  footer?: ReactNode;
  /** Tela de uma aba: deixa o espaço da barra de abas flutuante embaixo. */
  abas?: boolean;
}) {
  const content = padded ? { padding: space.lg + 4, gap: space.lg, paddingBottom: abas && !footer ? BARRA_ABAS + space.lg : space.xxl * 2 } : undefined;
  return (
    <SafeAreaView style={[styles.screen, dark && { backgroundColor: c.stage }]} edges={['top']}>
      <ScreenStatusBar dark={dark} />
      {scroll ? (
        <ScrollView contentContainerStyle={content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, content]}>{children}</View>
      )}
      {footer ? <View style={{ paddingHorizontal: space.lg + 4, paddingBottom: abas ? BARRA_ABAS : space.lg, gap: space.sm }}>{footer}</View> : null}
    </SafeAreaView>
  );
}

/** Barra de status clara nas telas escuras. Só a tela em foco decide. */
export function ScreenStatusBar({ dark }: { dark?: boolean }) {
  const focused = useIsFocused();
  // Na web (iPhone pela tela de início) o expo-status-bar não faz nada: o
  // iPhone escolhe a cor do relógio e da bateria pela cor do tema da página.
  // Troca o theme-color conforme a tela, senão o relógio some no fundo escuro.
  useEffect(() => {
    if (Platform.OS !== 'web' || !focused || typeof document === 'undefined') return;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', dark ? c.stage : c.bg);
  }, [focused, dark]);
  return focused ? <StatusBar style={dark ? 'light' : 'dark'} /> : null;
}

type TVariant = Exclude<keyof typeof type, 'number'>;
export type Tone = 'default' | 'muted' | 'faint' | 'accent' | 'stage' | 'stageMuted' | 'warn' | 'good' | 'bad' | 'onAccent';

const TONE: Record<Tone, string> = {
  default: c.text,
  muted: c.textMuted,
  faint: c.textFaint,
  accent: c.accentText,
  stage: c.stageText,
  stageMuted: c.stageMuted,
  warn: c.warn,
  good: c.good,
  bad: c.bad,
  onAccent: c.onAccent,
};

export function T({
  children,
  variant = 'body',
  tone,
  muted,
  faint,
  accent,
  center,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  variant?: TVariant;
  tone?: Tone;
  muted?: boolean;
  faint?: boolean;
  accent?: boolean;
  center?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const t: Tone = tone ?? (accent ? 'accent' : faint ? 'faint' : muted ? 'muted' : 'default');
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[type[variant] as TextStyle, { color: TONE[t] }, type.number, center && { textAlign: 'center' }, style]}
    >
      {children}
    </Text>
  );
}

/** Bloco escuro imersivo. */
export function Stage({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const body = <View style={[styles.stage, style]}>{children}</View>;
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      {body}
    </Pressable>
  );
}

export function Card({
  children,
  style,
  onPress,
  highlight,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  highlight?: boolean;
}) {
  const body = <View style={[styles.card, highlight && { borderColor: c.accent }, style]}>{children}</View>;
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {body}
    </Pressable>
  );
}

/**
 * Lista agrupada para navegar e ajustar (Perfil, lista de treinos): uma
 * superfície só, com divisórias, em vez de um cartão por item. Assim o que é
 * ação (palco escuro) e informação (Card) fica diferente do que é menu.
 */
export function Grupo({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const itens = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  return (
    <View style={[{ backgroundColor: c.surface, borderRadius: radius.card, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }, style]}>
      {itens.map((filho, k) => (
        <View key={k}>
          {k > 0 ? <View style={{ height: 1, backgroundColor: c.border, marginLeft: space.lg }} /> : null}
          {filho}
        </View>
      ))}
    </View>
  );
}

/** Linha de um Grupo: ícone pequeno, título, detalhe e seta. */
export function Linha({
  icon,
  titulo,
  sub,
  onPress,
  cor,
  direita,
}: {
  icon?: ComponentProps<typeof Ionicons>['name'];
  titulo: string;
  sub?: string;
  onPress: () => void;
  cor?: string;
  direita?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.md, backgroundColor: pressed ? c.surfaceAlt : 'transparent' })}
    >
      {icon ? <Ionicons name={icon} size={22} color={cor ?? c.accentText} style={{ width: 26, textAlign: 'center' }} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="heading" style={cor ? { color: cor } : undefined}>{titulo}</T>
        {sub ? <T variant="small" muted numberOfLines={2}>{sub}</T> : null}
      </View>
      {direita ?? (cor ? null : <Ionicons name="chevron-forward" size={20} color={c.textFaint} />)}
    </Pressable>
  );
}

/** Ícone que funciona como botão, com área de toque de 44x44. */
export function IconeBotao({
  icon,
  label,
  onPress,
  cor = c.textMuted,
  tamanho = 22,
  desativado,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  cor?: string;
  tamanho?: number;
  desativado?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={desativado}
      onPress={onPress}
      style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}
    >
      <Ionicons name={icon} size={tamanho} color={desativado ? c.border : cor} />
    </Pressable>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'light' | 'stage';

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  style,
  small,
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const bg: Record<ButtonVariant, string> = {
    primary: c.accent,
    secondary: c.surface,
    ghost: 'transparent',
    danger: 'transparent',
    light: '#FFFFFF',
    stage: c.stage2,
  };
  const fg: Record<ButtonVariant, string> = {
    primary: c.onAccent,
    secondary: c.text,
    ghost: c.textMuted,
    danger: c.bad,
    light: c.accent,
    stage: c.stageText,
  };
  return (
    <Pressable
      disabled={disabled || loading}
      accessibilityRole="button"
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        small && { height: 44, borderRadius: radius.pill, paddingHorizontal: space.lg },
        { backgroundColor: bg[variant], opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        variant === 'secondary' && { borderWidth: 1, borderColor: c.border },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg[variant]} />
      ) : (
        <Text style={[type.heading, { color: fg[variant], fontSize: small ? 15 : 18 }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Input({ label, dark, ...props }: TextInputProps & { label?: string; dark?: boolean }) {
  return (
    <View style={{ gap: space.sm }}>
      {label ? <T variant="field" muted>{label}</T> : null}
      <TextInput
        placeholderTextColor={dark ? c.stageMuted : c.textFaint}
        {...props}
        style={[styles.input, dark && styles.inputDark, props.style]}
      />
    </View>
  );
}

export function Segmented<V extends string>({
  label,
  options,
  value,
  onChange,
  dark,
}: {
  label?: string;
  options: { value: V; label: string }[];
  value: V | undefined;
  onChange: (v: V) => void;
  dark?: boolean;
}) {
  return (
    <View style={{ gap: space.sm }}>
      {label ? <T variant="field" muted>{label}</T> : null}
      <View style={[styles.segmented, dark && { backgroundColor: c.stage2, borderColor: c.stage2 }]}>
        {options.map((o) => {
          const active = o.value === value;
          const activeBg = dark || theme.dark ? '#FFFFFF' : c.accent;
          const activeFg = dark || theme.dark ? '#07090F' : c.onAccent;
          const idleFg = dark ? c.stageMuted : c.textMuted;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(o.value)}
              style={[styles.segment, active && { backgroundColor: activeBg }]}
            >
              <Text style={[type.body, { color: active ? activeFg : idleFg, fontWeight: '600' }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Número grande com a legenda do que ele é ("de academia", "levantados"). */
export function Metric({
  value,
  label,
  stage,
  tone,
  size = 'big',
  style,
}: {
  value: string;
  label: string;
  stage?: boolean;
  tone?: Tone;
  size?: 'big' | 'title' | 'heading';
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ gap: 2 }, style]}>
      <T variant={size} tone={tone ?? (stage ? 'stage' : 'default')}>{value}</T>
      <T variant="small" tone={stage ? 'stageMuted' : 'muted'}>{label}</T>
    </View>
  );
}

/** Mantido por compatibilidade: um Metric que divide a largura da linha. */
export function Stat({ value, label, accent }: { value: string; label: string; accent?: boolean }) {
  return <Metric value={value} label={label} tone={accent ? 'accent' : undefined} style={{ flex: 1 }} />;
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.md }, style]}>{children}</View>;
}

export function Pill({ text, tone = 'accent' }: { text: string; tone?: 'accent' | 'warn' | 'muted' | 'good' }) {
  const bg = { accent: c.accent, warn: 'rgba(245,181,74,0.18)', muted: c.surfaceAlt, good: 'rgba(18,183,106,0.14)' }[tone];
  const fg = { accent: c.onAccent, warn: c.warn, muted: c.textMuted, good: c.good }[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 5, alignSelf: 'flex-start' }}>
      <Text style={[type.small, { color: fg, fontWeight: '700' }]}>{text}</Text>
    </View>
  );
}

/** Botão de − e + em volta de um número (editor, confirmar série). */
export function Stepper({
  value,
  label,
  onMinus,
  onPlus,
  dark,
  size = 'md',
}: {
  value: string;
  label?: string;
  onMinus: () => void;
  onPlus: () => void;
  dark?: boolean;
  size?: 'md' | 'lg';
}) {
  const lg = size === 'lg';
  // 44 é o mínimo de área de toque recomendado pela Apple (REGRA DO APP).
  const box = lg ? 58 : 44;
  const btn = (icon: 'remove' | 'add', fn: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={icon === 'add' ? 'Aumentar' : 'Diminuir'}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        fn();
      }}
      style={({ pressed }) => ({
        width: box,
        height: box,
        borderRadius: lg ? radius.lg : radius.md,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: dark ? c.surfaceAlt : 'transparent',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={icon} size={lg ? 28 : 20} color={dark ? c.stageText : c.textMuted} />
    </Pressable>
  );
  return (
    <View style={[styles.stepper, dark && { backgroundColor: c.stage2 }, lg && { padding: space.lg, borderRadius: radius.xl }]}>
      {btn('remove', onMinus)}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <T variant={lg ? 'display' : 'heading'} tone={dark ? 'stage' : 'default'} style={lg ? { fontSize: 44 } : undefined}>
          {value}
        </T>
        {label ? <T variant="small" tone={dark ? 'stageMuted' : 'muted'}>{label}</T> : null}
      </View>
      {btn('add', onPlus)}
    </View>
  );
}

/**
 * Volta uma tela. Com `para`, volta até essa tela da pilha (ou abre ela, se a
 * pilha começou no meio, como ao recarregar a página ou vir de outra aba).
 */
export function voltar(para?: Href) {
  if (para) router.dismissTo(para);
  else if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function BackHeader({ title, right, dark, para }: { title?: string; right?: ReactNode; dark?: boolean; para?: Href }) {
  return (
    <Row style={{ justifyContent: 'space-between', minHeight: 44 }}>
      <Row style={{ gap: space.lg, flex: 1 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          onPress={() => voltar(para)}
          style={{ width: 44, height: 44, marginLeft: -8, marginRight: -8, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="chevron-back" size={28} color={dark ? c.stageText : c.text} />
        </Pressable>
        {title ? <T variant="heading" tone={dark ? 'stage' : 'default'} style={{ fontSize: 20 }} numberOfLines={1}>{title}</T> : null}
      </Row>
      {right}
    </Row>
  );
}

export function Empty({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space.xxl, gap: space.sm }}>
      <T variant="heading" center>{title}</T>
      <T muted center>{text}</T>
      {action}
    </Card>
  );
}

export function Header({ title, subtitle, right, dark }: { title: string; subtitle?: string; right?: ReactNode; dark?: boolean }) {
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
      <View style={{ flex: 1, gap: 2 }}>
        {subtitle ? <T variant="body" tone={dark ? 'stageMuted' : 'muted'}>{subtitle}</T> : null}
        <T variant="title" tone={dark ? 'stage' : 'default'} style={{ fontSize: 32 }}>{title}</T>
      </View>
      {right}
    </Row>
  );
}

export function Divider({ dark }: { dark?: boolean }) {
  return <View style={{ height: 1, backgroundColor: dark ? (theme.dark ? c.border : '#26304A') : c.border }} />;
}

export function Loading() {
  return (
    <View style={[styles.screen, { alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator color={c.accentText} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  stage: {
    backgroundColor: theme.dark ? c.surface : c.stage,
    borderWidth: theme.dark ? 1 : 0,
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: radius.stage,
    padding: space.xl - 4,
    gap: space.md,
    overflow: 'hidden',
  },
  card: {
    backgroundColor: c.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: c.border,
    padding: space.lg + 2,
    gap: space.sm,
  },
  button: {
    height: 56,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  input: {
    ...type.body,
    fontSize: 17,
    color: c.text,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: radius.pill,
    height: 52,
    paddingHorizontal: space.lg + 4,
  },
  inputDark: {
    backgroundColor: c.stage2,
    borderColor: c.stage2,
    color: c.stageText,
  },
  segmented: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.xs,
    backgroundColor: c.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.border,
    padding: space.xs,
  },
  segment: {
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: space.sm + 4,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.surfaceAlt,
    borderRadius: radius.lg,
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
});

/** Aviso de que a ação precisa de internet (coach, cardápio). */
export function SemInternet({ texto }: { texto: string }) {
  return (
    <Row style={{ gap: space.sm, backgroundColor: c.surfaceAlt, borderRadius: radius.md, padding: space.md }}>
      <Ionicons name="cloud-offline-outline" size={20} color={c.textMuted} />
      <T variant="small" muted style={{ flex: 1 }}>{texto}</T>
    </Row>
  );
}
