import { View } from 'react-native';

import { Row, T } from '@/components/ui';
import { formatCarga, formatDuration } from '@/lib/format';
import type { SessionSet } from '@/lib/types';
import { c, radius, space } from '@/theme/tokens';

export function SetRow({ x }: { x: SessionSet }) {
  const valida = x.tipo === 'valida';
  return (
    <Row style={{ gap: space.md }}>
      <View style={{ width: 78, alignItems: 'center', paddingVertical: 4, borderRadius: radius.pill, backgroundColor: valida ? c.accent : c.surfaceAlt }}>
        <T variant="small" style={{ fontWeight: '700', color: valida ? c.onAccent : c.textMuted }}>{valida ? 'Válida' : 'Aquec.'}</T>
      </View>
      <T style={{ flex: 1, fontSize: 17, fontWeight: valida ? '700' : '400' }}>{`${formatCarga(x.cargaKg, x.porLado)} × ${x.reps}`}</T>
      <T muted style={{ fontSize: 16 }}>{formatDuration((x.fim - x.inicio) / 1000)}</T>
    </Row>
  );
}

/** Agrupa as séries por exercício, na ordem em que foram feitas. */
export function porExercicio(sets: SessionSet[]) {
  const grupos: { nome: string; sets: SessionSet[] }[] = [];
  for (const set of sets) {
    const last = grupos[grupos.length - 1];
    if (last && last.nome === set.nome) last.sets.push(set);
    else grupos.push({ nome: set.nome, sets: [set] });
  }
  return grupos;
}

