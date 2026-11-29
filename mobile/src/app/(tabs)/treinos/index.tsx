import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { BodyPair } from '@/components/BodyMap';
import { Button, Card, Empty, Header, Pill, Row, Screen, Stage, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { routineParts } from '@/lib/body';
import { useRoutines, useSessions } from '@/lib/db';
import { diaRelativo, totalSeries } from '@/lib/format';
import { nextRoutineId } from '@/lib/stats';
import type { Routine } from '@/lib/types';
import { body, c, space } from '@/theme/tokens';

// Lista de treinos (docs/telas/09-Treinos.png). O próximo da sequência fica
// no palco escuro; cada cartão mostra no corpo o que o treino trabalha.

function resumo(r: Routine) {
  const series = r.exercicios.reduce((a, e) => a + totalSeries(e), 0);
  return `${r.descricao ? `${r.descricao} · ` : ''}${r.exercicios.length} exercícios · ${series} séries`;
}

function Play({ id, light }: { id: string; light?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Começar treino"
      onPress={() => router.push(`/treinar/${id}`)}
      hitSlop={8}
      style={({ pressed }) => ({
        width: light ? 60 : 54,
        height: light ? 60 : 54,
        borderRadius: 32,
        backgroundColor: light ? '#FFFFFF' : c.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons name="play" size={22} color={c.accent} style={{ marginLeft: 3 }} />
    </Pressable>
  );
}

export default function Treinos() {
  const { user, profile } = useAuth();
  const { items: routines, loading } = useRoutines(user?.uid);
  const { items: sessions } = useSessions(user?.uid, 60);
  const hojeId = nextRoutineId(routines.map((r) => r.id), sessions);

  return (
    <Screen>
      <Header
        subtitle={`Sua divisão · ${routines.length} ${routines.length === 1 ? 'dia' : 'dias'}`}
        title="Treinos"
        right={<Button variant="secondary" small title="+ Novo" onPress={() => router.push('/treino/novo')} />}
      />

      {!loading && routines.length === 0 ? <Empty title="Sem treinos" text="Crie o primeiro dia da sua divisão." /> : null}

      {routines.map((r) => {
        const ultima = sessions.find((s) => s.routineId === r.id);
        const hoje = r.id === hojeId;
        const corpo = (
          <BodyPair
            sexo={profile?.sexo}
            scale={0.24}
            gap={0}
            palette={hoje ? 'stage' : 'light'}
            front={routineParts(r.exercicios, 'front', hoje ? body.stage : body.light)}
            back={routineParts(r.exercicios, 'back', hoje ? body.stage : body.light)}
          />
        );
        if (hoje) {
          return (
            <Stage key={r.id} onPress={() => router.push(`/treino/${r.id}`)} style={{ paddingVertical: space.lg }}>
              <Row>
                {corpo}
                <View style={{ flex: 1, gap: 2 }}>
                  <Row style={{ gap: space.sm }}>
                    <T variant="big" tone="stage" style={{ fontSize: 26 }}>{r.nome}</T>
                    <Pill text="Hoje" />
                  </Row>
                  <T tone="stageMuted">{resumo(r)}</T>
                </View>
                <Play id={r.id} light />
              </Row>
            </Stage>
          );
        }
        return (
          <Card key={r.id} onPress={() => router.push(`/treino/${r.id}`)}>
            <Row>
              {corpo}
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="big" style={{ fontSize: 24 }}>{r.nome}</T>
                <T muted>{resumo(r)}</T>
                <T faint variant="small">{ultima ? `Último: ${diaRelativo(ultima.inicio)}` : 'Ainda não feito'}</T>
              </View>
              <Play id={r.id} />
            </Row>
          </Card>
        );
      })}

      {sessions.length > 0 ? (
        <Pressable accessibilityRole="link" onPress={() => router.push('/treinos/historico')} style={{ alignItems: 'center', paddingVertical: space.sm }}>
          <T variant="heading" accent>Ver histórico de treinos</T>
        </Pressable>
      ) : null}
    </Screen>
  );
}
