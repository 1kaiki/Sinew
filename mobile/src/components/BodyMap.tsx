import { View, type StyleProp, type ViewStyle } from 'react-native';
import Body, { type ExtendedBodyPart, type Slug } from 'react-native-body-highlighter';

import { T } from '@/components/ui';
import { regionForSlug, STATUS_LABEL, type BodyPalette, type Region } from '@/lib/body';
import type { Sex } from '@/lib/types';
import { body, space } from '@/theme/tokens';

// Corpo frente e costas lado a lado. O desenho vem da biblioteca
// react-native-body-highlighter (MIT) e muda conforme o sexo do perfil.
// Quem chama decide as cores de cada parte (lib/body.ts).

export type Palette = 'stage' | 'light';

// A biblioteca traz cores próprias (cinzas) em várias partes; para o corpo
// ficar no tom do tema, toda parte recebe a cor base, e cabeça, mãos e pés
// um tom um pouco mais claro.
const TODAS: Slug[] = [
  'abs', 'adductors', 'ankles', 'biceps', 'calves', 'chest', 'deltoids', 'feet', 'forearm', 'gluteal', 'hamstring',
  'hands', 'hair', 'head', 'knees', 'lower-back', 'neck', 'obliques', 'quadriceps', 'tibialis', 'trapezius', 'triceps', 'upper-back',
];
const EXTREMIDADES: Slug[] = ['head', 'hair', 'hands', 'feet', 'neck', 'knees', 'ankles'];
const TOM_EXTREMIDADE = { stage: '#36415F', light: '#C5CAD4' };

export function withBase(data: ExtendedBodyPart[], palette: Palette): ExtendedBodyPart[] {
  const dados = new Map(data.map((d) => [d.slug, d]));
  return TODAS.map(
    (slug) =>
      dados.get(slug) ?? { slug, styles: { fill: EXTREMIDADES.includes(slug) ? TOM_EXTREMIDADE[palette] : body[palette].base } },
  );
}

export function BodyPair({
  sexo = 'masculino',
  front,
  back,
  scale = 0.8,
  palette = 'stage',
  onRegionPress,
  labels,
  gap = space.md,
  style,
}: {
  sexo?: Sex;
  front: ExtendedBodyPart[];
  back: ExtendedBodyPart[];
  scale?: number;
  palette?: Palette;
  onRegionPress?: (r: Region) => void;
  labels?: boolean;
  gap?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const p = body[palette];
  const gender = sexo === 'feminino' ? 'female' : 'male';
  const one = (side: 'front' | 'back', data: ExtendedBodyPart[]) => (
    <View style={{ alignItems: 'center', gap: space.sm }}>
      <Body
        data={withBase(data, palette)}
        side={side}
        gender={gender}
        scale={scale}
        border="none"
        defaultFill={p.base}
        onBodyPartPress={
          onRegionPress
            ? (part) => {
                const r = regionForSlug(part.slug, side);
                if (r) onRegionPress(r);
              }
            : undefined
        }
      />
      {labels ? <T tone={palette === 'stage' ? 'stageMuted' : 'muted'}>{side === 'front' ? 'Frente' : 'Costas'}</T> : null}
    </View>
  );
  return (
    <View style={[{ flexDirection: 'row', justifyContent: 'center', gap }, style]}>
      {one('front', front)}
      {one('back', back)}
    </View>
  );
}

/** Corpo de um lado só (tela de evolução, com três corpos). */
export function BodyOne({
  sexo = 'masculino',
  data,
  side = 'front',
  scale = 0.5,
  palette = 'stage',
}: {
  sexo?: Sex;
  data: ExtendedBodyPart[];
  side?: 'front' | 'back';
  scale?: number;
  palette?: Palette;
}) {
  return (
    <Body
      data={withBase(data, palette)}
      side={side}
      gender={sexo === 'feminino' ? 'female' : 'male'}
      scale={scale}
      border="none"
      defaultFill={body[palette].base}
    />
  );
}

export function Legend({ palette = 'stage', plano }: { palette?: Palette; /** Treino planejado: sem "Evoluindo" (não há carga ainda). */ plano?: boolean }) {
  const p: BodyPalette = body[palette];
  const items = [
    { cor: p.none, label: plano ? 'Fora do treino' : STATUS_LABEL['sem-dados'], borda: true },
    { cor: p.abaixo, label: STATUS_LABEL.fraco },
    { cor: p.ideal, label: STATUS_LABEL.ok },
    ...(plano ? [] : [{ cor: p.evoluindo, label: STATUS_LABEL.forte }]),
  ];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.lg, rowGap: space.sm }}>
      {items.map((i) => (
        <View key={i.label} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View
            style={{
              width: 12,
              height: 12,
              borderRadius: 3,
              backgroundColor: i.cor,
              borderWidth: i.borda ? 1 : 0,
              borderColor: palette === 'stage' ? '#4A5577' : '#B8BDC8',
            }}
          />
          <T tone={palette === 'stage' ? 'stageMuted' : 'muted'}>{i.label}</T>
        </View>
      ))}
    </View>
  );
}
