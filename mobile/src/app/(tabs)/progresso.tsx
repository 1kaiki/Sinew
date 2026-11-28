import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { Bar, Button, Card, Empty, Header, Row, Screen, Segmented, Stat, T } from '@/components/ui';
import { MUSCLE_LABEL } from '@/data/exercises';
import { useAuth } from '@/lib/auth';
import { useBodyMetrics, useSessions } from '@/lib/db';
import { formatKg } from '@/lib/format';
import { exerciseProgress, summarizeGroups, WEEKLY_SETS_REF, type GroupStatus } from '@/lib/stats';
import { c, space } from '@/theme/tokens';

const STATUS_COLOR: Record<GroupStatus, string> = {
  forte: c.good,
  ok: c.textMuted,
  fraco: c.warn,
  'sem-dados': c.textFaint,
};
const STATUS_LABEL: Record<GroupStatus, string> = {
  forte: 'Forte',
  ok: 'Ok',
  fraco: 'Fraco',
  'sem-dados': 'Sem treino',
};

function Sparkline({ values }: { values: number[] }) {
  const w = 120;
  const h = 36;
  if (values.length < 2) return <View style={{ width: w, height: h }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * (w - 6) + 3;
    const y = h - 3 - ((v - min) / (max - min || 1)) * (h - 6);
    return [x, y] as const;
  });
  const last = pts[pts.length - 1];
  return (
    <Svg width={w} height={h}>
      <Polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={c.accent} strokeWidth={2} />
      <Circle cx={last[0]} cy={last[1]} r={3} fill={c.accent} />
    </Svg>
  );
}

export default function Progresso() {
  const { user } = useAuth();
  const { items: sessions } = useSessions(user?.uid, 200);
  const { items: medidas } = useBodyMetrics(user?.uid);
  const [semanas, setSemanas] = useState<'4' | '8' | '12'>('4');

  const grupos = useMemo(() => summarizeGroups(sessions, Number(semanas)), [sessions, semanas]);
  const exercicios = useMemo(() => exerciseProgress(sessions), [sessions]);
  const maxSeries = Math.max(WEEKLY_SETS_REF.max, ...grupos.map((g) => g.seriesPorSemana));

  if (sessions.length === 0) {
    return (
      <Screen>
        <Header title="Progresso" />
        <Empty title="Sem dados ainda" text="Depois do primeiro treino aparecem aqui seu volume por músculo, recordes e evolução de carga." />
      </Screen>
    );
  }

  const ordenados = [...grupos].sort((a, b) => b.seriesPorSemana - a.seriesPorSemana);

  return (
    <Screen>
      <Header title="Progresso" />

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="label" muted>Mapa do corpo</T>
          <T variant="small" faint>{`referência: ${WEEKLY_SETS_REF.min}–${WEEKLY_SETS_REF.max} séries/sem`}</T>
        </Row>
        <Segmented value={semanas} onChange={setSemanas} options={[{ value: '4', label: '4 sem' }, { value: '8', label: '8 sem' }, { value: '12', label: '12 sem' }]} />
        <View style={{ gap: space.md, marginTop: space.sm }}>
          {ordenados.map((g) => (
            <View key={g.grupo} style={{ gap: 4 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T variant="small">{MUSCLE_LABEL[g.grupo]}</T>
                <T variant="small" style={{ color: STATUS_COLOR[g.status] }}>
                  {g.status === 'sem-dados' ? STATUS_LABEL[g.status] : `${g.seriesPorSemana.toFixed(1).replace('.', ',')} · ${STATUS_LABEL[g.status]}`}
                </T>
              </Row>
              <Bar value={g.seriesPorSemana} max={maxSeries} color={STATUS_COLOR[g.status]} />
            </View>
          ))}
        </View>
        <Button variant="secondary" title="Pedir análise ao coach" onPress={() => router.push('/coach')} style={{ marginTop: space.sm }} />
      </Card>

      <View style={{ gap: space.sm }}>
        <T variant="label" muted>Carga por exercício (1RM estimado)</T>
        {exercicios.slice(0, 12).map((e) => {
          const ult = e.pontos[e.pontos.length - 1];
          return (
            <Card key={e.exerciseId}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="heading" numberOfLines={1}>{e.nome}</T>
                  <T variant="small" muted>{`Última: ${formatKg(ult.cargaKg)} × ${ult.reps} · recorde ${formatKg(Math.round(e.melhorE1rm))}`}</T>
                </View>
                <Sparkline values={e.pontos.map((p) => p.e1rm)} />
              </Row>
            </Card>
          );
        })}
      </View>

      <Card onPress={() => router.push('/medidas')}>
        <T variant="label" muted>Corpo</T>
        <Row>
          <Stat value={medidas[0] ? formatKg(medidas[0].pesoKg) : '—'} label="peso atual" />
          <Stat value={String(medidas.length)} label="registros" />
        </Row>
        <T variant="small" accent>Registrar peso e medidas →</T>
      </Card>
    </Screen>
  );
}
