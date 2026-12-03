import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { BodyOne, Legend } from '@/components/BodyMap';
import { BackHeader, Row, Screen, Segmented, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  plannedWeeklySets,
  projectE1rm,
  regionProgress,
  REGIONS,
  statusByVolume,
  statusParts,
  summarizeRegions,
  type RegionSummary,
} from '@/lib/body';
import { useRoutines, useSessions } from '@/lib/db';
import { WEEKLY_SETS_REF } from '@/lib/stats';
import { body, c, radius, space } from '@/theme/tokens';

// Evolução (docs/telas/08-Evolucao.png): três corpos, 8 semanas atrás,
// agora e em 4 semanas seguindo os treinos atuais. A projeção é só de
// números (séries por semana e carga pelo ritmo do usuário). O app nunca
// desenha como o corpo vai ficar.

const SEMANA = 7 * 86400000;
const noIdeal = (rs: RegionSummary[]) => rs.filter((r) => r.status === 'ok' || r.status === 'forte').length;
const fmt = (n: number) => n.toFixed(n % 1 ? 1 : 0).replace('.', ',');

export default function Evolucao() {
  const { user, profile } = useAuth();
  const { items: sessions } = useSessions(user?.uid, 300);
  const { items: routines } = useRoutines(user?.uid);
  const [lado, setLado] = useState<'front' | 'back'>('front');

  const { antes, agora, plano } = useMemo(() => {
    const now = Date.now();
    const agora = summarizeRegions(sessions, 4, now);
    const antes = summarizeRegions(sessions, 4, now - 8 * SEMANA);
    const dias = profile?.diasPorSemana ?? routines.length;
    const plano: RegionSummary[] = REGIONS.map((region) => {
      const series = plannedWeeklySets(routines, dias, region);
      return { region, seriesPorSemana: series, tendenciaCarga: 0, status: statusByVolume(series) };
    });
    return { antes, agora, plano };
  }, [sessions, routines, profile?.diasPorSemana]);

  // O músculo mais atrasado hoje e o que muda nele seguindo os treinos.
  const foco = [...agora].filter((r) => r.status === 'fraco').sort((a, b) => a.seriesPorSemana - b.seriesPorSemana)[0];
  const focoPlano = foco ? plano.find((p) => p.region.id === foco.region.id) : undefined;
  const progresso = foco ? regionProgress(sessions, foco.region)[0] : undefined;
  const proj = progresso ? projectE1rm(progresso.pontos) : null;

  const corpos = [
    { titulo: '8 sem atrás', rs: antes, sub: `${noIdeal(antes)} no ideal` },
    { titulo: 'Agora', rs: agora, sub: `${noIdeal(agora)} no ideal`, destaque: true },
    { titulo: 'Em 4 sem', rs: plano, sub: 'seguindo o plano' },
  ];

  return (
    <Screen dark>
      <BackHeader dark title="Sua evolução" para="/corpo" />
      <T tone="stageMuted" style={{ fontSize: 17, lineHeight: 24 }}>
        Como os músculos mudaram de cor com o seu treino, e para onde vão se você seguir seus treinos como estão montados.
      </T>

      <Segmented dark value={lado} onChange={setLado} options={[{ value: 'front', label: 'Frente' }, { value: 'back', label: 'Costas' }]} />

      <View style={{ backgroundColor: c.stage2, borderRadius: radius.xl, paddingVertical: space.lg, paddingHorizontal: space.sm }}>
        <Row style={{ justifyContent: 'space-around', alignItems: 'flex-start', gap: 0 }}>
          {corpos.map((k, i) => (
            <View
              key={k.titulo}
              style={{
                alignItems: 'center',
                gap: space.sm,
                flex: 1,
                borderLeftWidth: i === 2 ? 1 : 0,
                borderStyle: 'dashed',
                borderColor: '#4A63C9',
                paddingHorizontal: 2,
              }}
            >
              <BodyOne sexo={profile?.sexo} side={lado} scale={0.46} data={statusParts(k.rs, lado, body.stage)} />
              <View style={{ alignItems: 'center' }}>
                <T variant="heading" style={{ color: k.destaque ? '#8FA6FF' : c.stageText }}>{k.titulo}</T>
                <T variant="small" tone="stageMuted" center>{k.sub}</T>
              </View>
            </View>
          ))}
        </Row>
      </View>

      <Legend />

      <View style={{ backgroundColor: c.stage2, borderRadius: radius.xl, padding: space.lg + 4, gap: space.md }}>
        <T variant="heading" tone="stage" style={{ fontSize: 20 }}>Seguindo seus treinos</T>
        {foco && focoPlano ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <T tone="stageMuted" style={{ fontSize: 17 }}>{foco.region.nome}</T>
            <T variant="heading">
              <T variant="heading" style={{ color: body.stage.abaixo }}>{fmt(foco.seriesPorSemana)}</T>
              <T variant="heading" tone="stageMuted">{' → '}</T>
              <T variant="heading" style={{ color: focoPlano.seriesPorSemana >= WEEKLY_SETS_REF.min ? '#8FA6FF' : body.stage.abaixo }}>
                {`${fmt(focoPlano.seriesPorSemana)} ${focoPlano.seriesPorSemana === 1 ? 'série' : 'séries'}/sem`}
              </T>
            </T>
          </Row>
        ) : null}
        {progresso && proj ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <T tone="stageMuted" style={{ fontSize: 17, flex: 1 }} numberOfLines={1}>{`${progresso.nome} (1RM est.)`}</T>
            <T variant="heading" tone="stage">{`${Math.round(proj.atual)} kg → ~${Math.round(proj.futuro)} kg`}</T>
          </Row>
        ) : null}
        <Row style={{ justifyContent: 'space-between' }}>
          <T tone="stageMuted" style={{ fontSize: 17 }}>Músculos no ideal</T>
          <T variant="heading" tone="stage">{`${noIdeal(agora)} → ${noIdeal(plano)}`}</T>
        </Row>
        <T variant="small" tone="stageMuted" style={{ lineHeight: 18 }}>
          {`Séries: conta do que já está nos seus treinos (ideal de ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max} por semana). Carga: estimativa pelo seu ritmo de evolução, não uma promessa. O app não prevê a aparência do corpo.`}
        </T>
      </View>
    </Screen>
  );
}
