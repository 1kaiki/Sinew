import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { BodyPair, Legend } from '@/components/BodyMap';
import { Header, Metric, Row, Screen, Segmented, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  statusColor,
  statusParts,
  STATUS_LABEL,
  summarizeRegions,
  weeksSinceRecord,
  type RegionId,
} from '@/lib/body';
import { useSessions } from '@/lib/db';
import { WEEKLY_SETS_REF } from '@/lib/stats';
import { body, c, radius, space } from '@/theme/tokens';

// Aba Corpo (docs/telas/06-Corpo.png). O corpo é pintado pelas séries
// válidas por semana de cada músculo, na faixa de 10 a 20 (stats.ts).

const PERIODOS = [
  { value: '4', label: '4 semanas' },
  { value: '8', label: '8 semanas' },
  { value: '12', label: '12 semanas' },
] as const;
type Periodo = (typeof PERIODOS)[number]['value'];

export default function Corpo() {
  const { user, profile } = useAuth();
  const { items: sessions } = useSessions(user?.uid, 200);
  const [semanas, setSemanas] = useState<Periodo>('4');
  const [escolhido, setEscolhido] = useState<RegionId>();

  const resumo = useMemo(() => summarizeRegions(sessions, Number(semanas)), [sessions, semanas]);
  const padrao =
    [...resumo].filter((r) => r.status === 'fraco').sort((a, b) => a.seriesPorSemana - b.seriesPorSemana)[0] ??
    resumo.find((r) => r.status !== 'sem-dados') ??
    resumo[0];
  const sel = resumo.find((r) => r.region.id === escolhido) ?? padrao;
  const cor = statusColor(sel.status, body.stage);
  const semRecorde = useMemo(() => weeksSinceRecord(sessions, sel.region), [sessions, sel.region]);

  return (
    <Screen dark>
      <Header
        dark
        subtitle={`Últimas ${semanas} semanas`}
        title="Seu corpo"
        right={
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/corpo/evolucao')}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: c.stage2, borderRadius: radius.lg, paddingHorizontal: space.lg, height: 48, opacity: pressed ? 0.7 : 1 })}
          >
            <Ionicons name="trending-up" size={20} color={c.stageText} />
            <T variant="heading" tone="stage">Evolução</T>
          </Pressable>
        }
      />

      <Segmented dark value={semanas} onChange={setSemanas} options={[...PERIODOS]} />

      <BodyPair
        sexo={profile?.sexo}
        scale={0.95}
        gap={space.xl}
        labels
        front={statusParts(resumo, 'front', body.stage)}
        back={statusParts(resumo, 'back', body.stage)}
        onRegionPress={(r) => setEscolhido(r.id)}
        style={{ marginTop: space.md }}
      />

      <Legend />

      <View style={{ backgroundColor: c.stage2, borderRadius: radius.xl, borderWidth: 1.5, borderColor: sel.status === 'sem-dados' ? c.stage2 : cor, padding: space.lg + 4, gap: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="big" tone="stage">{sel.region.nome}</T>
          <View style={{ backgroundColor: sel.status === 'sem-dados' ? '#26304A' : `${cor}29`, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 5 }}>
            <T variant="small" style={{ color: sel.status === 'sem-dados' ? c.stageMuted : cor, fontWeight: '700' }}>{STATUS_LABEL[sel.status]}</T>
          </View>
        </Row>
        <Row style={{ alignItems: 'flex-start' }}>
          <Metric
            stage
            value={sel.seriesPorSemana.toFixed(sel.seriesPorSemana % 1 ? 1 : 0).replace('.', ',')}
            label="séries/semana"
            style={{ flex: 1 }}
          />
          <Metric stage value={`${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max}`} label="é o ideal" style={{ flex: 1 }} />
          <Metric
            stage
            value={semRecorde === null ? '—' : `${semRecorde} sem`}
            label={semRecorde === null ? 'sem carga registrada' : 'sem subir carga'}
            style={{ flex: 1 }}
          />
        </Row>
        <Pressable accessibilityRole="link" onPress={() => router.push(`/corpo/${sel.region.id}`)}>
          <T variant="heading" style={{ color: '#8FA6FF' }}>Ver detalhes e montar plano →</T>
        </Pressable>
      </View>

      <T tone="stageMuted" center>
        {sessions.length === 0 ? 'Depois do primeiro treino o corpo começa a ganhar cor.' : 'Toque em qualquer músculo pra ver os números dele'}
      </T>
    </Screen>
  );
}
