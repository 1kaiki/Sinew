import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, Empty, Header, Row, Screen, Stat, T } from '@/components/ui';
import { MUSCLE_LABEL } from '@/data/exercises';
import { useAuth } from '@/lib/auth';
import { useRoutines, useSessions } from '@/lib/db';
import { formatDate, formatVolume, totalSeries } from '@/lib/format';
import { nextRoutineId, sessionMinutes, sessionVolume, summarizeGroups, weekStreak } from '@/lib/stats';
import { space } from '@/theme/tokens';

export default function Home() {
  const { user, profile } = useAuth();
  const { items: routines } = useRoutines(user?.uid);
  const { items: sessions } = useSessions(user?.uid);

  const proximoId = nextRoutineId(routines.map((r) => r.id), sessions);
  const proximo = routines.find((r) => r.id === proximoId);
  const ultima = sessions[0];
  const fraco = summarizeGroups(sessions).find((g) => g.status === 'fraco');
  const semanaAtual = sessions.filter((s) => s.inicio > Date.now() - 7 * 86400000);

  return (
    <Screen>
      <Header subtitle={formatDate(Date.now())} title={`Fala, ${profile?.nome?.split(' ')[0] ?? 'atleta'}`} />

      {proximo ? (
        <Card highlight>
          <T variant="label" accent>Treino de hoje</T>
          <T variant="display">{proximo.nome}</T>
          <T muted>
            {proximo.descricao ? `${proximo.descricao} · ` : ''}
            {proximo.exercicios.length} exercícios · {proximo.exercicios.reduce((a, e) => a + totalSeries(e), 0)} séries
          </T>
          <Button title="Começar pelo celular" onPress={() => router.push(`/treinar/${proximo.id}`)} style={{ marginTop: space.sm }} />
          <T variant="small" faint center>Ou abra o Forja no relógio</T>
        </Card>
      ) : (
        <Empty title="Nenhum treino ainda" text="Monte sua divisão na aba Treinos." action={<Button title="Criar treino" onPress={() => router.push('/treinos')} />} />
      )}

      <Card>
        <T variant="label" muted>Esta semana</T>
        <Row>
          <Stat value={String(semanaAtual.length)} label="treinos" />
          <Stat value={formatVolume(semanaAtual.reduce((a, s) => a + sessionVolume(s), 0))} label="volume" />
          <Stat value={`${weekStreak(sessions)}`} label="semanas seguidas" accent />
        </Row>
      </Card>

      {fraco ? (
        <Card onPress={() => router.push('/coach')}>
          <T variant="label" accent>Coach</T>
          <T variant="heading">{MUSCLE_LABEL[fraco.grupo]} está ficando pra trás</T>
          <T muted>
            {fraco.seriesPorSemana.toFixed(1).replace('.', ',')} séries válidas por semana nas últimas 4 semanas. Toque para ver o que fazer.
          </T>
        </Card>
      ) : null}

      {ultima ? (
        <View style={{ gap: space.sm }}>
          <T variant="label" muted>Último treino</T>
          <Card onPress={() => router.push(`/sessao/${ultima.id}`)}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T variant="heading">{ultima.routineNome}</T>
              <T muted>{formatDate(ultima.inicio)}</T>
            </Row>
            <Row>
              <Stat value={`${sessionMinutes(ultima)} min`} label="duração" />
              <Stat value={String(ultima.sets.length)} label="séries" />
              <Stat value={formatVolume(sessionVolume(ultima))} label="volume" />
            </Row>
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}
