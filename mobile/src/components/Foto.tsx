import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Image, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { T } from '@/components/ui';
import { c, radius, space } from '@/theme/tokens';

// Fotos dos exercícios (lib/fotos.ts) com o degradê que funde a foto no
// fundo escuro do app. Sem foto, fica só o degradê azul-escuro, para a tela
// não mudar de forma.

const FUNDO = c.bg;

/**
 * Foto de fundo de largura total (topo do Início, do treino e do resumo).
 * Escurece em cima (para o relógio e os botões) e some no fundo embaixo.
 */
export function FotoFundo({ uri, altura, children, style }: { uri?: string; altura: number; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ height: altura, backgroundColor: c.surface, overflow: 'hidden' }, style]}>
      {uri ? (
        <Image source={{ uri }} resizeMode="cover" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} accessibilityIgnoresInvertColors />
      ) : (
        <LinearGradient colors={['#1B2A5C', '#0B1124']} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
      )}
      <LinearGradient
        colors={['rgba(7,9,15,0.75)', 'rgba(7,9,15,0)', 'rgba(7,9,15,0)', 'rgba(7,9,15,0.88)', FUNDO]}
        locations={[0, 0.26, 0.45, 0.82, 1]}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
      />
      {children}
    </View>
  );
}

/** Cartão com foto (lista de treinos, outros treinos no Início). */
export function CartaoFoto({
  uri,
  titulo,
  linhas,
  selo,
  destaque,
  altura = 150,
  largura,
  onPress,
  onPlay,
}: {
  uri?: string;
  titulo: string;
  linhas: string[];
  selo?: string;
  destaque?: boolean;
  altura?: number;
  largura?: number;
  onPress: () => void;
  onPlay?: () => void;
}) {
  // O cartão e o play são dois botões lado a lado (um botão dentro do outro
  // não vale na web): o cartão ocupa tudo e o play fica por cima.
  return (
    <View
      style={{
        height: altura,
        width: largura,
        borderRadius: radius.xl,
        overflow: 'hidden',
        backgroundColor: c.surface,
        borderWidth: destaque ? 1.5 : 1,
        borderColor: destaque ? c.accent : 'rgba(255,255,255,0.06)',
      }}
    >
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={titulo}
      onPress={onPress}
      style={({ pressed }) => ({ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: pressed ? 0.85 : 1 })}
    >
      {uri ? (
        <Image source={{ uri }} resizeMode="cover" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} accessibilityIgnoresInvertColors />
      ) : (
        <LinearGradient colors={['#1B2A5C', '#0B1124']} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
      )}
      <LinearGradient
        colors={['rgba(7,9,15,0.92)', 'rgba(7,9,15,0.55)', 'rgba(7,9,15,0.1)']}
        locations={[0, 0.55, 1]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
      />
      {selo ? (
        <View style={{ position: 'absolute', left: space.lg + 2, top: space.lg, backgroundColor: c.accent, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
          <T variant="small" style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>{selo}</T>
        </View>
      ) : null}
      <View style={{ position: 'absolute', left: space.lg + 2, right: onPlay ? 76 : space.lg, bottom: space.lg, gap: 3 }}>
        <T variant="big" style={{ fontSize: 24, fontWeight: '800' }} numberOfLines={1}>{titulo}</T>
        {linhas.map((l, k) => (
          <T key={k} variant="small" style={{ color: k === 0 ? '#C9D0E0' : c.textMuted, fontSize: k === 0 ? 13 : 12 }} numberOfLines={1}>{l}</T>
        ))}
      </View>
    </Pressable>
      {onPlay ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Começar ${titulo}`}
          onPress={onPlay}
          style={({ pressed }) => ({
            position: 'absolute',
            right: space.lg,
            bottom: space.lg,
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: destaque ? c.accent : '#F2F4FA',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Ionicons name="play" size={18} color={destaque ? '#fff' : '#07090F'} style={{ marginLeft: 2 }} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Miniatura quadrada de um exercício (próximo exercício, resumo). */
export function Miniatura({ uri, tamanho = 48 }: { uri?: string; tamanho?: number }) {
  return (
    <View style={{ width: tamanho, height: tamanho, borderRadius: 14, overflow: 'hidden', backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
      {uri ? (
        <Image source={{ uri }} resizeMode="cover" style={{ width: tamanho, height: tamanho }} />
      ) : (
        <Ionicons name="barbell-outline" size={tamanho * 0.45} color={c.textFaint} />
      )}
    </View>
  );
}
