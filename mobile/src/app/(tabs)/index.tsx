import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { BodyPair } from '@/components/BodyMap';
import { MelhoreTreino } from '@/components/MelhoreTreino';
import { Button, Card, Metric, Row, Screen, Stage, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { routineParts, summarizeRegions } from '@/lib/body';
import { useRoutines, useSessions } from '@/lib/db';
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
  const series = routine.exercicios.reduce((a, e) => a + totalSeries(e), 0);
  return (
    <Stage style={{ padding: space.xl, gap: space.lg }}>
      <Row style={{ alignItems: 'flex-start', gap: 0 }}>
        <View style={{ flex: 1, gap: space.xs }}>
          <T variant="label" tone="stageMuted" style={{ fontSize: 13 }}>{emAndamento ? 'Treino em andamento' : 'Treino de hoje'}</T>
          <T variant="hero" tone="stage" numberOfLines={1} style={{ fontSize: routine.nome.length > 4 ? 44 : 64 }}>{routine.nome}</T>
          {routine.descricao ? <T tone="stageMuted" style={{ fontSize: 16 }}>{routine.descricao}</T> : null}
          <Row style={{ gap: space.lg, marginTop: space.md }}>
            <Metric stage value={String(routine.exercicios.length)} label="exercícios" />
            <Metric stage value={String(series)} label="séries" />
            {min ? <Metric stage value={`~${min}`} label="min" /> : null}
          </Row>
        </View>
        <BodyPair
          sexo={sexo}
          scale={0.42}
          gap={2}
          front={routineParts(routine.exercicios, 'front', body.stage)}
          back={routineParts(routine.exercicios, 'back', body.stage)}
        />
      </Row>
      <Button variant="light" title={emAndamento ? 'Continuar treino' : 'Começar treino'} onPress={() => router.push(`/treinar/${routine.id}`)} />
      <T tone="stageMuted" center>{emAndamento ? `${emAndamento} ${emAndamento === 1 ? 'série feita' : 'séries feitas'} até agora` : 'ou abra o Sinew no relógio'}</T>
    </Stage>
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Perfil"
          onPress={() => router.push('/perfil')}
          style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}
        >
          <T variant="big" accent>{nome[0].toUpperCase()}</T>
        </Pressable>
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

      <MelhoreTreino uid={user?.uid} profile={profile} routines={routines} />

      {ultima ? (
        <Card onPress={() => router.push(`/treinos/sessao/${ultima.id}`)} style={{ gap: space.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="heading" style={{ fontSize: 18, flex: 1 }} numberOfLines={1}>{`Último treino · ${ultima.routineNome}`}</T>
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
              <Ionicons name="sparkles-outline" size={22} color="#B7791F" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="heading">{`${atrasado.region.nome} ficando pra trás`}</T>
              <T muted>
                {`${Math.round(atrasado.seriesPorSemana)} séries/semana, ideal de ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max} · ver no corpo`}
              </T>
            </View>
          </Row>
        </Pressable>
      ) : null}
    </Screen>
  );
}
