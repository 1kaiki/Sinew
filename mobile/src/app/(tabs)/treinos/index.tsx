import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { BodyPair } from '@/components/BodyMap';
import { Button, Card, Grupo, Header, Pill, Row, Screen, Stage, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { routineParts } from '@/lib/body';
import { saveRoutine, saveRoutines, useRoutines, useSessions } from '@/lib/db';
import { Alert } from '@/lib/alert';
import { diaRelativo, totalSeries } from '@/lib/format';
import { copiaDeTreino } from '@/lib/routines';
import { nextRoutineId } from '@/lib/stats';
import type { Routine } from '@/lib/types';
import { body, c, space } from '@/theme/tokens';

// Lista de treinos (docs/telas/09-Treinos.png). O próximo da sequência fica
// no palco escuro; cada cartão mostra no corpo o que o treino trabalha.

function contagem(r: Routine) {
  const series = r.exercicios.reduce((a, e) => a + totalSeries(e), 0);
  return `${r.exercicios.length} exercícios, ${series} séries`;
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

/** "Duplicar" discreto embaixo do texto do treino (não aperta o nome). */
function Duplicar({ onPress, light }: { onPress: () => void; light?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Duplicar treino"
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start', opacity: pressed ? 0.6 : 1 })}
    >
      <Ionicons name="copy-outline" size={16} color={light ? c.stageMuted : c.textMuted} />
      <T variant="small" style={{ fontWeight: '600', color: light ? c.stageMuted : c.textMuted }}>Duplicar</T>
    </Pressable>
  );
}

export default function Treinos() {
  const { user, profile } = useAuth();
  const { items: routines, loading } = useRoutines(user?.uid);
  const { items: sessions } = useSessions(user?.uid, 60);
  const hojeId = nextRoutineId(routines.map((r) => r.id), sessions);
  const [organizando, setOrganizando] = useState(false);

  function duplicar(r: Routine) {
    if (!user) return;
    const copia = copiaDeTreino(r, routines);
    Alert.alert('Duplicar treino?', `Cria "${copia.nome}" com os mesmos exercícios, séries e cargas de ${r.nome}.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Duplicar',
        onPress: () => {
          saveRoutine(user.uid, copia).catch(() => {});
          router.push(`/treino/${copia.id}`);
        },
      },
    ]);
  }

  // Troca a posição de dois treinos na divisão (campo ordem).
  function mover(i: number, d: number) {
    const j = i + d;
    if (!user || j < 0 || j >= routines.length) return;
    const lista = [...routines];
    [lista[i], lista[j]] = [lista[j], lista[i]];
    saveRoutines(user.uid, lista.map((r, k) => ({ ...r, ordem: k }))).catch(() => {});
  }

  return (
    <Screen>
      <Header
        subtitle={`Divisão de ${routines.length} ${routines.length === 1 ? 'dia' : 'dias'}`}
        title="Treinos"
        right={
          <Row style={{ gap: space.sm }}>
            {routines.length > 1 ? (
              <Button variant={organizando ? 'primary' : 'secondary'} small title={organizando ? 'Pronto' : 'Ordem'} onPress={() => setOrganizando(!organizando)} />
            ) : null}
            <Button variant="secondary" small title="+ Novo" onPress={() => router.push('/treino/novo')} />
          </Row>
        }
      />

      

      {organizando
        ? routines.map((r, i) => (
            <Card key={r.id} style={{ paddingVertical: space.md }}>
              <Row>
                <T variant="heading" style={{ flex: 1, fontSize: 20 }}>{r.nome}</T>
                <Ionicons name="arrow-up" size={24} accessibilityLabel="Subir" color={i === 0 ? c.border : c.text} onPress={() => mover(i, -1)} />
                <Ionicons name="arrow-down" size={24} accessibilityLabel="Descer" color={i === routines.length - 1 ? c.border : c.text} onPress={() => mover(i, 1)} />
              </Row>
            </Card>
          ))
        : null}

      {!organizando && routines.length === 0 && !loading ? (
        <Card onPress={() => router.push('/montar')} highlight>
          <T variant="heading">Montar meu treino</T>
          <T muted>Escolha uma divisão pronta e as suas séries, ou comece do zero.</T>
        </Card>
      ) : null}

      {!organizando
        ? routines
            .filter((r) => r.id === hojeId)
            .map((r) => (
              <Stage key={r.id} onPress={() => router.push(`/treino/${r.id}`)} style={{ paddingVertical: space.lg }}>
                <Row>
                  <BodyPair
                    sexo={profile?.sexo}
                    scale={0.24}
                    gap={0}
                    palette="stage"
                    front={routineParts(r.exercicios, 'front', body.stage)}
                    back={routineParts(r.exercicios, 'back', body.stage)}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ alignSelf: 'flex-start', marginBottom: 2 }}>
                      <Pill text="Hoje" />
                    </View>
                    <T variant="big" tone="stage" style={{ fontSize: 26 }} numberOfLines={2}>{r.nome}</T>
                    {r.descricao ? <T tone="stage" numberOfLines={2}>{r.descricao}</T> : null}
                    <T variant="small" tone="stageMuted">{contagem(r)}</T>
                    <Duplicar light onPress={() => duplicar(r)} />
                  </View>
                  <Play id={r.id} light />
                </Row>
              </Stage>
            ))
        : null}

      {!organizando && routines.some((r) => r.id !== hojeId) ? (
        <Grupo>
          {routines
            .filter((r) => r.id !== hojeId)
            .map((r) => {
              const ultima = sessions.find((s) => s.routineId === r.id);
              return (
                <Pressable
                  key={r.id}
                  accessibilityRole="button"
                  onPress={() => router.push(`/treino/${r.id}`)}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, paddingRight: space.lg, backgroundColor: pressed ? c.surfaceAlt : 'transparent' })}
                >
                  <BodyPair
                    sexo={profile?.sexo}
                    scale={0.18}
                    gap={0}
                    palette="light"
                    front={routineParts(r.exercicios, 'front', body.light)}
                    back={routineParts(r.exercicios, 'back', body.light)}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="big" style={{ fontSize: 20 }} numberOfLines={1}>{r.nome}</T>
                    {r.descricao ? <T numberOfLines={2}>{r.descricao}</T> : null}
                    <T variant="small" muted>{`${contagem(r)}. ${ultima ? `Feito ${diaRelativo(ultima.inicio)}` : 'Ainda não feito'}.`}</T>
                    <Duplicar onPress={() => duplicar(r)} />
                  </View>
                  <Play id={r.id} />
                </Pressable>
              );
            })}
        </Grupo>
      ) : null}

      {routines.length > 0 && !organizando ? (
        <Pressable accessibilityRole="link" onPress={() => router.push('/montar')} style={{ alignItems: 'center', paddingVertical: space.xs }}>
          <T variant="heading" accent>Montar outra divisão</T>
        </Pressable>
      ) : null}

      {sessions.length > 0 ? (
        <Pressable accessibilityRole="link" onPress={() => router.push('/treinos/historico')} style={{ alignItems: 'center', paddingVertical: space.sm }}>
          <T variant="heading" accent>Ver histórico de treinos</T>
        </Pressable>
      ) : null}
    </Screen>
  );
}
