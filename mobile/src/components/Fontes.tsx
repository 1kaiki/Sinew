import { Linking, Pressable, View } from 'react-native';

import { T } from '@/components/ui';
import { findEvidence } from '@/data/evidence';
import { c, radius, space } from '@/theme/tokens';

export const TIPO_LABEL: Record<string, string> = {
  'meta-analise': 'meta-análise',
  'revisao-sistematica': 'revisão sistemática',
  revisao: 'revisão',
  posicionamento: 'posicionamento',
  diretriz: 'diretriz',
  tabela: 'tabela',
  estudo: 'estudo',
};

// Mostra de onde veio cada recomendação. Tocar abre o artigo original.
export function Fontes({ ids, titulo = 'Fontes' }: { ids?: string[]; titulo?: string }) {
  const lista = (ids ?? []).map(findEvidence).filter((e) => e !== undefined);
  if (lista.length === 0) return null;
  return (
    <View style={{ gap: space.xs }}>
      <T variant="label" faint>{titulo}</T>
      {lista.map((e) => (
        <Pressable
          key={e.id}
          onPress={() => Linking.openURL(e.url)}
          style={({ pressed }) => ({
            backgroundColor: c.surfaceAlt,
            borderRadius: radius.sm,
            paddingVertical: 6,
            paddingHorizontal: space.sm,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <T variant="small" numberOfLines={1}>{`${e.autores.split(',')[0]} et al., ${e.ano}`}</T>
          <T variant="small" muted numberOfLines={1} style={{ fontSize: 12 }}>{`${TIPO_LABEL[e.tipo] ?? e.tipo} · ${e.fonte}`}</T>
        </Pressable>
      ))}
    </View>
  );
}

export function SemEvidencia() {
  return (
    <View style={{ backgroundColor: c.accentSoft, borderRadius: radius.sm, padding: space.sm }}>
      <T variant="small">
        Essa resposta não tem fonte na base de evidências do app. Trate como orientação geral e confirme com um profissional.
      </T>
    </View>
  );
}
