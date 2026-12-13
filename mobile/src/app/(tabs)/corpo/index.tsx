import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { BodyPair, Legend } from '@/components/BodyMap';
import { MelhoreTreino } from '@/components/MelhoreTreino';
import { Header, Metric, Row, Screen, Segmented, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  origemDasSeries,
  plannedExercises,
  plannedLoad,
  plannedSummaries,
  statusColor,
  statusParts,
  STATUS_LABEL,
  summarizeRegions,
  weeksSinceRecord,
  type RegionId,
} from '@/lib/body';
import { useRoutines, useSessions } from '@/lib/db';
import { formatCarga } from '@/lib/format';
import { WEEKLY_SETS_REF } from '@/lib/stats';
import { body, c, radius, space } from '@/theme/tokens';

// Aba Corpo (docs/telas/06-Corpo.png). Dois modos:
// - Planejado: pinta pelo treino salvo (séries válidas por semana do plano).
// - Feito: pinta pelas séries válidas feitas nas últimas semanas.
// Faixa de 10 a 20 séries por músculo por semana (stats.ts).

const PERIODOS = [
  { value: '4', label: '4 semanas' },
  { value: '8', label: '8 semanas' },
  { value: '12', label: '12 semanas' },
] as const;
type Periodo = (typeof PERIODOS)[number]['value'];
type Modo = 'plano' | 'feito';

const num = (n: number) => n.toFixed(n % 1 ? 1 : 0).replace('.', ',');

export default function Corpo() {
  const { user, profile } = useAuth();
  const { items: sessions, loading: carregandoSessoes } = useSessions(user?.uid, 200);
  const { items: routines } = useRoutines(user?.uid);
  const [semanas, setSemanas] = useState<Periodo>('4');
  const [modo, setModo] = useState<Modo>();
  const [escolhido, setEscolhido] = useState<RegionId>();

  // Sem nenhum treino feito, abre no Planejado (o Feito estaria todo cinza).
  useEffect(() => {
    if (modo || carregandoSessoes) return;
    setModo(sessions.length === 0 ? 'plano' : 'feito');
  }, [modo, carregandoSessoes, sessions.length]);
  const m: Modo = modo ?? 'plano';

  const dias = profile?.diasPorSemana || routines.length;
  const feito = useMemo(() => summarizeRegions(sessions, Number(semanas)), [sessions, semanas]);
  const plano = useMemo(() => plannedSummaries(routines, dias), [routines, dias]);
  const resumo = m === 'plano' ? plano : feito;

  const padrao =
    [...resumo].filter((r) => r.status === 'fraco').sort((a, b) => a.seriesPorSemana - b.seriesPorSemana)[0] ??
    resumo.find((r) => r.status !== 'sem-dados') ??
    resumo[0];
  const sel = resumo.find((r) => r.region.id === escolhido) ?? padrao;
  const selPlano = plano.find((r) => r.region.id === sel.region.id)!;
  const cor = statusColor(sel.status, body.stage);
  const semRecorde = useMemo(() => weeksSinceRecord(sessions, sel.region), [sessions, sel.region]);
  const exercicios = useMemo(() => plannedExercises(routines, sel.region), [routines, sel.region]);
  const carga = useMemo(() => plannedLoad(routines, sel.region), [routines, sel.region]);
  const semTreinoFeito = sessions.length === 0;
  // Lista do mais atrasado ao mais treinado (só músculos com série no período ou no plano).
  const atrasados = [...resumo].filter((r) => r.seriesPorSemana > 0).sort((a, b) => a.seriesPorSemana - b.seriesPorSemana).slice(0, 6);

  return (
    <Screen abas dark>
      <Header
        dark
        subtitle={m === 'plano' ? 'Pelo seu treino salvo' : `Últimas ${semanas} semanas`}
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

      <Row style={{ gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Segmented
            dark
            value={m}
            onChange={(v) => setModo(v)}
            options={[
              { value: 'plano', label: 'Planejado' },
              { value: 'feito', label: 'Feito' },
            ]}
          />
        </View>
        {m === 'feito' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Período: ${semanas} semanas. Toque para trocar`}
            onPress={() => setSemanas(PERIODOS[(PERIODOS.findIndex((x) => x.value === semanas) + 1) % PERIODOS.length].value)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, height: 48, paddingHorizontal: space.md, borderRadius: radius.lg, backgroundColor: c.stage2, opacity: pressed ? 0.7 : 1 })}
          >
            <T variant="heading" tone="stage">{`${semanas} sem`}</T>
            <Ionicons name="swap-vertical" size={16} color={c.stageMuted} />
          </Pressable>
        ) : null}
      </Row>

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

      <Legend plano={m === 'plano'} />

      <View style={{ backgroundColor: c.stage2, borderRadius: radius.xl, borderWidth: 1.5, borderColor: sel.status === 'sem-dados' ? c.stage2 : cor, padding: space.lg + 4, gap: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="big" tone="stage">{sel.region.nome}</T>
          <View style={{ backgroundColor: sel.status === 'sem-dados' ? '#26304A' : `${cor}29`, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 5 }}>
            <T variant="small" style={{ color: sel.status === 'sem-dados' ? c.stageMuted : cor, fontWeight: '700' }}>
              {m === 'plano' && sel.status === 'sem-dados' ? 'Fora do treino' : STATUS_LABEL[sel.status]}
            </T>
          </View>
        </Row>

        <Row style={{ alignItems: 'flex-start' }}>
          <Metric
            stage
            value={num(sel.seriesPorSemana)}
            label={m === 'plano' ? 'séries/semana no plano' : 'séries/semana feitas'}
            style={{ flex: 1 }}
          />
          <Metric stage value={`${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max}`} label="é o ideal" style={{ flex: 1 }} />
          {m === 'plano' ? (
            <Metric
              stage
              value={carga ? formatCarga(carga.cargaKg, carga.porLado) : '—'}
              label={carga ? 'carga no plano' : 'sem carga no plano'}
              style={{ flex: 1 }}
            />
          ) : (
            <Metric
              stage
              value={semRecorde === null ? '—' : `${semRecorde} sem`}
              label={semRecorde === null ? 'sem carga registrada' : 'sem subir carga'}
              style={{ flex: 1 }}
            />
          )}
        </Row>

        {origemDasSeries(sel) ? <T variant="small" tone="stageMuted">{origemDasSeries(sel)}</T> : null}

        {m === 'feito' && selPlano.seriesPorSemana > 0 ? (
          <T variant="small" tone="stageMuted">{`No seu plano: ${num(selPlano.seriesPorSemana)} ${selPlano.seriesPorSemana === 1 ? 'série' : 'séries'} por semana.`}</T>
        ) : null}

        {exercicios.length ? (
          <View style={{ gap: 6 }}>
            <T variant="label" tone="stageMuted">No seu treino</T>
            {exercicios.slice(0, 5).map(({ ex, treino, principal }, k) => (
              <Row key={`${treino.id}-${ex.exerciseId}-${k}`} style={{ gap: space.sm }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: principal ? body.stage.foco : body.stage.apoio }} />
                <T tone="stage" style={{ flex: 1 }} numberOfLines={1}>{ex.nome}</T>
                <T variant="small" tone="stageMuted">{`${ex.seriesValidas}x no ${treino.nome}${principal ? '' : ', apoio'}`}</T>
              </Row>
            ))}
            {exercicios.length > 5 ? <T variant="small" tone="stageMuted">{`+${exercicios.length - 5} exercícios`}</T> : null}
          </View>
        ) : (
          <T variant="small" tone="stageMuted">Nenhum exercício do seu treino trabalha esse músculo.</T>
        )}

        {semTreinoFeito ? (
          <Row style={{ gap: space.sm, backgroundColor: '#26304A', borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm }}>
            <Ionicons name="information-circle-outline" size={16} color={c.stageMuted} />
            <T variant="small" tone="stageMuted" style={{ flex: 1 }}>
              Carga real e evolução começam a ser preenchidas após o treino ser feito.
            </T>
          </Row>
        ) : null}

        <Pressable accessibilityRole="link" onPress={() => router.push(`/corpo/${sel.region.id}`)}>
          <T variant="heading" style={{ color: '#8FA6FF' }}>Ver detalhes e montar plano</T>
        </Pressable>
      </View>

      {atrasados.length ? (
        <View style={{ backgroundColor: c.stage2, borderRadius: radius.xl, padding: space.lg, gap: space.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="heading" tone="stage">Do mais atrasado</T>
            <T variant="small" tone="stageMuted">{`séries/sem, ideal ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max}`}</T>
          </Row>
          {atrasados.map((r) => {
            const abaixo = r.status === 'fraco' || r.status === 'sem-dados';
            const teto = WEEKLY_SETS_REF.max * 1.25;
            return (
              <Pressable key={r.region.id} accessibilityRole="button" onPress={() => setEscolhido(r.region.id)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 32, opacity: pressed ? 0.6 : 1 })}>
                <T style={{ width: 128, fontSize: 15, color: abaixo ? '#F5C26B' : c.stageText }} numberOfLines={1}>{r.region.nome}</T>
                <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: '#26304A', overflow: 'hidden' }}>
                  <View style={{ position: 'absolute', left: `${(WEEKLY_SETS_REF.min / teto) * 100}%`, width: `${((WEEKLY_SETS_REF.max - WEEKLY_SETS_REF.min) / teto) * 100}%`, top: 0, bottom: 0, backgroundColor: '#33405C' }} />
                  <View style={{ width: `${(Math.min(r.seriesPorSemana, teto) / teto) * 100}%`, height: 8, borderRadius: 4, backgroundColor: abaixo ? '#E8A020' : '#4D74FF' }} />
                </View>
                <T variant="heading" tone="stage" style={{ width: 34, textAlign: 'right', fontSize: 15 }}>{num(r.seriesPorSemana)}</T>
              </Pressable>
            );
          })}
          <T variant="small" tone="stageMuted">A faixa mais clara é o ideal. Toque num músculo para ver os números dele.</T>
        </View>
      ) : null}

      {m === 'plano' ? <MelhoreTreino uid={user?.uid} profile={profile} routines={routines} max={2} /> : null}

      <T tone="stageMuted" center>
        {semTreinoFeito ? 'Depois do primeiro treino o corpo começa a ganhar cor.' : atrasados.length ? '' : 'Toque em qualquer músculo pra ver os números dele'}
      </T>
    </Screen>
  );
}
