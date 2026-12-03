import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, View } from 'react-native';

import { T } from '@/components/ui';
import { c } from '@/theme/tokens';

/** Foto de perfil, ou a inicial do nome quando não há foto. */
export function Avatar({
  nome,
  foto,
  tamanho = 52,
  onPress,
  editavel,
  cheio,
}: {
  nome: string;
  foto?: string;
  tamanho?: number;
  onPress?: () => void;
  /** Mostra o selo de câmera no canto. */
  editavel?: boolean;
  /** Fundo azul cheio (perfil) em vez do azul claro (início). */
  cheio?: boolean;
}) {
  const inicial = (nome.trim()[0] ?? '?').toUpperCase();
  const corpo = (
    <View style={{ width: tamanho, height: tamanho }}>
      <View
        style={{
          width: tamanho,
          height: tamanho,
          borderRadius: tamanho / 2,
          overflow: 'hidden',
          backgroundColor: cheio ? c.accent : c.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {foto ? (
          <Image source={{ uri: foto }} style={{ width: tamanho, height: tamanho }} accessibilityIgnoresInvertColors />
        ) : (
          <T variant="big" style={{ fontSize: tamanho * 0.45, color: cheio ? c.onAccent : c.accent }}>{inicial}</T>
        )}
      </View>
      {editavel ? (
        <View
          style={{
            position: 'absolute',
            right: -2,
            bottom: -2,
            width: tamanho * 0.36,
            height: tamanho * 0.36,
            borderRadius: tamanho * 0.18,
            backgroundColor: '#FFFFFF',
            borderWidth: 2,
            borderColor: c.stage,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="camera" size={tamanho * 0.2} color={c.text} />
        </View>
      ) : null}
    </View>
  );
  if (!onPress) return corpo;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={editavel ? 'Trocar foto de perfil' : 'Perfil'} onPress={onPress} hitSlop={6}>
      {corpo}
    </Pressable>
  );
}
