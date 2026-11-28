import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Card, Row, Screen, Stat, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useSessions } from '@/lib/db';
import { formatDate, formatDuration, formatKg, formatVolume } from '@/lib/format';
import { sessionVolume } from '@/lib/stats';
import type { SessionSet } from '@/lib/types';
import { c, space } from '@/theme/tokens';

export default function SessionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { items } = useSessions(user?.uid, 200);
  const s = items.find((x) => x.id === id);

  if (!s) return <Screen><T muted>Carregando…</T></Screen>;

  // Agrupa as séries por exercício, mantendo a ordem em que foram feitas.
  const grupos: { nome: string; sets: SessionSet[] }[] = [];
  for (const set of s.sets) {
    const last = grupos[grupos.length - 1];
    if (last && last.nome === set.nome) last.sets.push(set);
    else grupos.push({ nome: set.nome, sets: [set] });
  }
  const ativoSeg = s.sets.reduce((a, x) => a + (x.fim - x.inicio) / 1000, 0);
  const totalSeg = (s.fim - s.inicio) / 1000;

  return (
    <Screen>
      <Ionicons name="chevron-back" size={26} color={c.text} onPress={() => router.back()} />
      <View style={{ gap: 2 }}>
        <T variant="label" muted>{`${formatDate(s.inicio)} · ${s.origem === 'relogio' ? 'relógio' : 'celular'}`}</T>
        <T variant="title">{s.routineNome}</T>
      </View>

      <Card>
        <Row>
          <Stat value={formatDuration(totalSeg)} label="duração" />
          <Stat value={formatVolume(sessionVolume(s))} label="volume" />
          <Stat value={s.fcMedia ? `${s.fcMedia}` : '—'} label="bpm médio" />
        </Row>
        <Row>
          <Stat value={formatDuration(ativoSeg)} label="em série" />
          <Stat value={formatDuration(Math.max(0, totalSeg - ativoSeg))} label="descanso e trocas" />
          <Stat value={String(s.sets.length)} label="séries" />
        </Row>
      </Card>

      {grupos.map((g, gi) => (
        <Card key={`${g.nome}-${gi}`}>
          <T variant="heading">{g.nome}</T>
          {g.sets.map((x, i) => (
            <Row key={i} style={{ justifyContent: 'space-between' }}>
              <T variant="small" muted={x.tipo === 'prep'} accent={x.tipo === 'valida'}>
                {x.tipo === 'valida' ? 'Válida' : 'Prep.'}
              </T>
              <T>{`${formatKg(x.cargaKg)} × ${x.reps}`}</T>
              <T variant="small" faint>{formatDuration((x.fim - x.inicio) / 1000)}</T>
            </Row>
          ))}
        </Card>
      ))}
      <View style={{ height: space.xl }} />
    </Screen>
  );
}
