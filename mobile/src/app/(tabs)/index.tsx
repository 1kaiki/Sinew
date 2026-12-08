import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { BodyPair } from '@/components/BodyMap';
import { Avatar } from '@/components/Avatar';
import { MelhoreTreino } from '@/components/MelhoreTreino';
import { Button, Card, Metric, Row, Screen, Stage, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { routineParts, summarizeRegions } from '@/lib/body';
import { useAgua, useDietPlan, useFoodLog, useRoutines, useSessions } from '@/lib/db';
import { itensComidos, waterGoal } from '@/lib/diet';
import { diaId, sumMacros } from '@/lib/foods';
import { marcadas } from '@/lib/refeicoes';
import { loadPending, type PendingWorkout } from '@/lib/pending';
import { dataExtenso, diaRelativo, duracaoEsperada, totalSeries } from '@/lib/format';
import { nextRoutineId, sessionMinutes, sessionVolume, WEEKLY_SETS_REF } from '@/lib/stats';
import type { Routine, Session } from '@/lib/types';
import { body, c, radius, space } from '@/theme/tokens';

// Tela inicial (docs/telas/01-Main.png). Cada número vem com uma legenda que
// explica o que ele é, para ninguém precisar adivinhar.

const LETRAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

/** Os 7 dias da semana atual (segunda a domingo) e se houve treino em cada um. */
function semanaAtual(sessions: Session[], hoje = new Date()) {
  const segunda = new Date(hoje);
  segunda.setHours(0, 0, 0, 0);
  segunda.setDate(segunda.getDate() - ((segunda.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(segunda);
    d.setDate(segunda.getDate() + i);
    const fim = d.getTime() + 86400000;
    return {
      letra: LETRAS[i],
      dia: d.getDate(),
      treinou: sessions.some((s) => s.inicio >= d.getTime() && s.inicio < fim),
      hoje: d.toDateString() === hoje.toDateString(),
    };
  });
}

function formatKgTotal(kg: number) {
  return `${Math.round(kg).toLocaleString('pt-BR')} kg`;
}

function TreinoDeHoje({ routine, sessions, sexo, emAndamento }: { routine: Routine; sessions: Session[]; sexo?: 'masculino' | 'feminino'; emAndamento?: number }) {
  const min = duracaoEsperada(routine.id, sessions);
  // Quantas vezes entraram na conta do tempo (as últimas 5 desse treino).
  const vezes = Math.min(5, sessions.filter((s) => s.routineId === routine.id).length);
  const series = routine.exercicios.reduce((a, e) => a + totalSeries(e), 0);
  return (
    <Stage style={{ padding: space.xl, gap: space.lg }}>
      <Row style={{ alignItems: 'flex-start', gap: 0 }}>
        <View style={{ flex: 1, gap: space.xs }}>
          <T variant="label" tone="stageMuted" style={{ fontSize: 13 }}>{emAndamento ? 'Treino em andamento' : 'Treino de hoje'}</T>
          <T variant="hero" tone="stage" numberOfLines={2} style={{ fontSize: routine.nome.length <= 4 ? 56 : routine.nome.length <= 6 ? 40 : 32, lineHeight: routine.nome.length <= 4 ? 60 : routine.nome.length <= 6 ? 44 : 36, letterSpacing: routine.nome.length <= 4 ? -1.8 : -0.8 }}>{routine.nome}</T>
          {routine.descricao ? <T tone="stageMuted" style={{ fontSize: 16 }}>{routine.descricao}</T> : null}
          <Row style={{ gap: space.md, marginTop: space.md }}>
            <Metric stage value={String(routine.exercicios.length)} label="exercícios" />
            <Metric stage value={String(series)} label="séries" />
            {min ? <Metric stage value={`~${min}`} label="min" /> : null}
          </Row>
          {min ? (
            <T variant="small" tone="stageMuted">{vezes === 1 ? 'Tempo da sua última vez.' : `Tempo das suas últimas ${vezes} vezes.`}</T>
          ) : null}
        </View>
        <BodyPair
          sexo={sexo}
          scale={0.38}
          gap={0}
          front={routineParts(routine.exercicios, 'front', body.stage)}
          back={routineParts(routine.exercicios, 'back', body.stage)}
        />
      </Row>
      <Button variant="light" title={emAndamento ? 'Continuar treino' : 'Começar treino'} onPress={() => router.push(`/treinar/${routine.id}`)} />
      <T tone="stageMuted" center>{emAndamento ? `${emAndamento} ${emAndamento === 1 ? 'série feita' : 'séries feitas'} até agora` : 'ou abra o Sinew no relógio'}</T>
    </Stage>
  );
}

/** Calorias que faltam e água de hoje, se a pessoa tem dieta. Toque leva à Dieta. */
function HojeNaDieta({ uid }: { uid?: string }) {
  const plan = useDietPlan(uid);
  const hoje = diaId();
  const dia = useFoodLog(uid, hoje);
  const agua = useAgua(uid, hoje);
  const { items: sessoes } = useSessions(uid, 5);
  if (!plan) return null;
  const comeu = sumMacros(itensComidos({ itens: dia.itens, concluidas: marcadas(dia) })).kcal;
  const falta = Math.round(plan.caloriasMeta - comeu);
  const pct = Math.max(0, Math.min(1, comeu / plan.caloriasMeta));
  const treinou = sessoes.some((x) => diaId(new Date(x.inicio)) === hoje);
  const metaAgua = waterGoal(plan, treinou).ml;
  const bebeu = agua.reduce((a, n) => a + n, 0);
  const litros = (ml: number) => `${(ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L`;
  const caixa = { flex: 1, backgroundColor: c.surface, borderRadius: radius.card, borderWidth: 1, borderColor: c.border, padding: space.lg, gap: space.sm } as const;
  return (
    <Row style={{ gap: space.md, alignItems: 'stretch' }}>
      <Pressable accessibilityRole="button" onPress={() => router.push('/dieta')} style={({ pressed }) => [caixa, { opacity: pressed ? 0.7 : 1 }]}>
        <T variant="big" style={{ fontSize: 24 }}>{Math.abs(falta).toLocaleString('pt-BR')}</T>
        <T muted variant="small">{falta >= 0 ? 'kcal faltam hoje' : 'kcal acima da meta'}</T>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceAlt }}>
          <View style={{ width: `${pct * 100}%`, height: 6, borderRadius: 3, backgroundColor: c.accent }} />
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push('/dieta')} style={({ pressed }) => [caixa, { opacity: pressed ? 0.7 : 1 }]}>
        <Row style={{ alignItems: 'baseline', gap: 4 }}>
          <T variant="big" style={{ fontSize: 24 }}>{litros(bebeu)}</T>
          <T muted variant="small">{`de ${litros(metaAgua)}`}</T>
        </Row>
        <T muted variant="small">água hoje</T>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceAlt }}>
          <View style={{ width: `${Math.min(1, bebeu / metaAgua) * 100}%`, height: 6, borderRadius: 3, backgroundColor: '#2BA3E0' }} />
        </View>
      </Pressable>
    </Row>
  );
}

/**
 * Séries válidas por semana dos músculos treinados (média das últimas 4
 * semanas), do mais atrasado para o mais treinado, com a faixa de 10 a 20
 * marcada. Barras finas: a tela Corpo tem o mapa completo.
 */
function SeriesNaSemana({ sessions }: { sessions: Session[] }) {
  const lista = useMemo(
    () =>
      summarizeRegions(sessions)
        .filter((r) => r.status !== 'sem-dados')
        .sort((a, b) => a.seriesPorSemana - b.seriesPorSemana)
        .slice(0, 5),
    [sessions],
  );
  if (!lista.length) return null;
  const teto = WEEKLY_SETS_REF.max * 1.25;
  const pos = (n: number) => `${(Math.min(n, teto) / teto) * 100}%` as const;
  return (
    <Card onPress={() => router.push('/corpo')} style={{ gap: space.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="heading" style={{ fontSize: 18 }}>Séries por semana</T>
        <T muted variant="small">{`ideal ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max}`}</T>
      </Row>
      {lista.map((r) => {
        const abaixo = r.status === 'fraco';
        const n = Math.round(r.seriesPorSemana * 10) / 10;
        return (
          <Row key={r.region.id} style={{ gap: space.md }}>
            <T style={{ width: 128, fontSize: 15, color: abaixo ? '#8A5A00' : c.text, fontWeight: abaixo ? '600' : '400' }} numberOfLines={1}>{r.region.nome}</T>
            <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
              <View style={{ position: 'absolute', left: pos(WEEKLY_SETS_REF.min), width: `${((WEEKLY_SETS_REF.max - WEEKLY_SETS_REF.min) / teto) * 100}%`, top: 0, bottom: 0, backgroundColor: '#DCE1EA' }} />
              <View style={{ width: pos(r.seriesPorSemana), height: 8, borderRadius: 4, backgroundColor: abaixo ? '#E8A020' : c.accent }} />
            </View>
            <T variant="heading" style={{ width: 34, textAlign: 'right', fontSize: 15, color: abaixo ? '#8A5A00' : c.text }}>{n.toLocaleString('pt-BR')}</T>
          </Row>
        );
      })}
      <T muted variant="small">Média das últimas 4 semanas. A faixa mais escura é o ideal. Toque para ver o corpo todo.</T>
    </Card>
  );
}

export default function Home() {
  const { user, profile } = useAuth();
  const { items: routines } = useRoutines(user?.uid);
  const { items: sessions } = useSessions(user?.uid, 120);

  const [pendente, setPendente] = useState<PendingWorkout | null>(null);
  // Um treino que ficou pela metade neste aparelho aparece no lugar do próximo.
  useFocusEffect(
    useCallback(() => {
      loadPending().then(setPendente);
    }, []),
  );

  const hoje = new Date();
  const proximoId = nextRoutineId(routines.map((r) => r.id), sessions);
  const emCurso = pendente ? routines.find((r) => r.id === pendente.routineId) : undefined;
  const proximo = emCurso ?? routines.find((r) => r.id === proximoId);
  const feitasAgora = emCurso && pendente ? Object.keys(pendente.feitas).length : 0;
  const ultima = sessions[0];
  const semana = semanaAtual(sessions, hoje);
  const feitos = semana.filter((d) => d.treinou).length;
  const meta = profile?.diasPorSemana ?? 5;
  // O músculo mais atrasado entre os que a pessoa já treina.
  const atrasado = useMemo(
    () =>
      summarizeRegions(sessions)
        .filter((r) => r.status === 'fraco')
        .sort((a, b) => a.seriesPorSemana - b.seriesPorSemana)[0],
    [sessions],
  );
  const nome = profile?.nome?.split(' ')[0] ?? 'atleta';

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between', marginTop: space.lg }}>
        <View style={{ gap: 2 }}>
          <T muted style={{ fontSize: 16 }}>{dataExtenso(hoje)}</T>
          <T variant="title" style={{ fontSize: 32 }}>{`Fala, ${nome}`}</T>
        </View>
        <Avatar nome={nome} foto={profile?.foto} onPress={() => router.push('/perfil')} />
      </Row>

      {proximo ? (
        <TreinoDeHoje routine={proximo} sessions={sessions} sexo={profile?.sexo} emAndamento={feitasAgora} />
      ) : (
        <Stage style={{ padding: space.xl, gap: space.md }}>
          <T variant="label" tone="stageMuted" style={{ fontSize: 13 }}>Primeiro passo</T>
          <T variant="title" tone="stage">Monte seu treino</T>
          <T tone="stageMuted" style={{ fontSize: 16 }}>Escolha a divisão e as suas séries. O app mostra no corpo quanto cada músculo vai treinar por semana.</T>
          <Button variant="light" title="Montar meu treino" onPress={() => router.push('/montar')} />
        </Stage>
      )}

      <Card style={{ gap: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="heading" style={{ fontSize: 18 }}>Sua semana</T>
          <T muted>
            <T variant="heading" style={{ fontSize: 15 }}>{`${feitos} de ${meta}`}</T>
            {' treinos feitos'}
          </T>
        </Row>
        <Row style={{ justifyContent: 'space-between', gap: 0 }}>
          {semana.map((d, i) => (
            <View key={i} style={{ alignItems: 'center', gap: 6 }}>
              <T variant="small" style={{ color: d.hoje ? c.accent : c.textMuted, fontWeight: d.hoje ? '700' : '500' }}>{d.letra}</T>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: d.treinou ? c.accent : d.hoje ? 'transparent' : c.surfaceAlt,
                  borderWidth: d.hoje && !d.treinou ? 2 : 0,
                  borderColor: c.accent,
                }}
              >
                <T variant="small" style={{ fontSize: 14, fontWeight: '700', color: d.treinou ? c.onAccent : d.hoje ? c.accent : c.textMuted }}>{String(d.dia)}</T>
              </View>
            </View>
          ))}
        </Row>
      </Card>

      <HojeNaDieta uid={user?.uid} />

      <SeriesNaSemana sessions={sessions} />

      <MelhoreTreino uid={user?.uid} profile={profile} routines={routines} />

      {ultima ? (
        <Card onPress={() => router.push(`/treinos/sessao/${ultima.id}`)} style={{ gap: space.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="heading" style={{ fontSize: 18, flex: 1 }} numberOfLines={1}>{`Último treino: ${ultima.routineNome}`}</T>
            <T muted>{diaRelativo(ultima.inicio, hoje)}</T>
          </Row>
          <Row style={{ alignItems: 'flex-start' }}>
            <Metric value={`${sessionMinutes(ultima)} min`} label="de academia" style={{ flex: 1 }} />
            <Metric value={String(ultima.sets.length)} label="séries feitas" style={{ flex: 1 }} />
            <Metric value={formatKgTotal(sessionVolume(ultima))} label="levantados" style={{ flex: 1.2 }} />
          </Row>
        </Card>
      ) : null}

      {atrasado ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(`/corpo/${atrasado.region.id}`)}
          style={({ pressed }) => ({ backgroundColor: '#FFF4DF', borderRadius: radius.card, padding: space.lg, opacity: pressed ? 0.8 : 1 })}
        >
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: '#FBE3B5', alignItems: 'center', justifyContent: 'center' }}>
              <MaterialCommunityIcons name="whistle-outline" size={24} color="#8A5A00" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="heading">{`${atrasado.region.nome} ficando pra trás`}</T>
              <T muted>
                {`${Math.round(atrasado.seriesPorSemana)} séries por semana. O ideal é de ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max}.`}
              </T>
            </View>
          </Row>
        </Pressable>
      ) : null}
    </Screen>
  );
}
