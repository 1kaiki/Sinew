import { router } from 'expo-router';
import { useState } from 'react';

import { CartaoFoto } from '@/components/Foto';
import { Button, Card, Grupo, Header, IconeBotao, Linha, Row, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { fotoDoTreino } from '@/lib/fotos';
import { saveRoutines, useRoutines, useSessions } from '@/lib/db';
import { diaRelativo, duracaoEsperada, totalSeries } from '@/lib/format';
import { nextRoutineId } from '@/lib/stats';
import { c, space } from '@/theme/tokens';

// Lista de treinos: um cartão com foto por treino (foto do primeiro exercício
// que tem foto), na ordem da divisão a partir do de hoje, que vem destacado.
// Tocar no cartão abre o treino; o botão de play começa.

export default function Treinos() {
  const { user } = useAuth();
  const { items: routines, loading } = useRoutines(user?.uid);
  const { items: sessions } = useSessions(user?.uid, 60);
  const hojeId = nextRoutineId(routines.map((r) => r.id), sessions);
  const [organizando, setOrganizando] = useState(false);
  // Os outros treinos na ordem em que vêm depois do de hoje.
  const k0 = routines.findIndex((r) => r.id === hojeId);
  const seguintes = k0 < 0 ? routines : [...routines.slice(k0 + 1), ...routines.slice(0, k0)];

  // Troca a posição de dois treinos na divisão (campo ordem).
  function mover(i: number, d: number) {
    const j = i + d;
    if (!user || j < 0 || j >= routines.length) return;
    const lista = [...routines];
    [lista[i], lista[j]] = [lista[j], lista[i]];
    saveRoutines(user.uid, lista.map((r, k) => ({ ...r, ordem: k }))).catch(() => {});
  }

  return (
    <Screen abas>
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
                <IconeBotao icon="arrow-up" label="Subir" tamanho={24} cor={c.text} desativado={i === 0} onPress={() => mover(i, -1)} />
                <IconeBotao icon="arrow-down" label="Descer" tamanho={24} cor={c.text} desativado={i === routines.length - 1} onPress={() => mover(i, 1)} />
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
        ? [...routines.filter((r) => r.id === hojeId), ...seguintes].map((r) => {
            const hoje = r.id === hojeId;
            const min = duracaoEsperada(r.id, sessions);
            const series = r.exercicios.reduce((a, e) => a + totalSeries(e), 0);
            const ultima = sessions.find((s) => s.routineId === r.id);
            return (
              <CartaoFoto
                key={r.id}
                uri={fotoDoTreino(r.exercicios)}
                titulo={r.nome}
                selo={hoje ? 'Hoje' : undefined}
                destaque={hoje}
                linhas={[
                  [`${r.exercicios.length} exercícios`, `${series} séries`, min ? `~${min} min` : ''].filter(Boolean).join(' · '),
                  r.descricao || (ultima ? `Feito ${diaRelativo(ultima.inicio)}` : 'Ainda não feito'),
                ]}
                altura={hoje ? 170 : 150}
                onPress={() => router.push(`/treino/${r.id}`)}
                onPlay={() => router.push(`/treinar/${r.id}`)}
              />
            );
          })
        : null}

      {!organizando && routines.length > 0 ? (
        <Grupo>
          {sessions.length > 0 ? <Linha icon="time-outline" titulo="Histórico de treinos" onPress={() => router.push('/treinos/historico')} /> : null}
          <Linha icon="git-branch-outline" titulo="Montar outra divisão" onPress={() => router.push('/montar')} />
        </Grupo>
      ) : null}
    </Screen>
  );
}
