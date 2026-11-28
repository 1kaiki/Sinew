import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, Row, Stat, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { saveSession, useRoutines } from '@/lib/db';
import { formatDuration, formatKg, formatVolume } from '@/lib/format';
import type { RoutineExercise, SessionSet, SetType } from '@/lib/types';
import { c, radius, space } from '@/theme/tokens';

// Modo treino no celular: mesmo fluxo do relógio, para quem não tem Amazfit.
// Estados: pronto -> em série -> confirmar -> descanso -> pronto (próxima).

interface Planned {
  ex: RoutineExercise;
  exIndex: number;
  setIndex: number; // 0-based dentro do exercício
  total: number;
  tipo: SetType;
  descansoSeg: number;
}

function plan(exs: RoutineExercise[]): Planned[] {
  return exs.flatMap((ex, exIndex) => {
    const total = ex.seriesPrep + ex.seriesValidas;
    return Array.from({ length: total }, (_, setIndex) => {
      const tipo: SetType = setIndex < ex.seriesPrep ? 'prep' : 'valida';
      return { ex, exIndex, setIndex, total, tipo, descansoSeg: tipo === 'prep' ? ex.descansoPrepSeg : ex.descansoValidaSeg };
    });
  });
}

type Phase = 'pronto' | 'serie' | 'confirmar' | 'descanso' | 'fim';

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export default function Treinar() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { items: routines } = useRoutines(user?.uid);
  const routine = routines.find((r) => r.id === id);
  const passos = useMemo(() => plan(routine?.exercicios ?? []), [routine]);

  const [inicio] = useState(Date.now());
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<Phase>('pronto');
  const [serieInicio, setSerieInicio] = useState(0);
  const [descansoFim, setDescansoFim] = useState(0);
  const [carga, setCarga] = useState(0);
  const [reps, setReps] = useState(0);
  const [sets, setSets] = useState<SessionSet[]>([]);
  const [saving, setSaving] = useState(false);
  const avisou = useRef(false);
  const now = useNow(phase !== 'fim');

  const passo = passos[i];

  useEffect(() => {
    if (passo) {
      setCarga(passo.ex.cargaAlvoKg);
      setReps(passo.ex.repsAlvo);
    }
  }, [passo]);

  // Avisa 10 s antes e no fim do descanso, depois volta para "pronto".
  useEffect(() => {
    if (phase !== 'descanso') return;
    const falta = (descansoFim - now) / 1000;
    if (falta <= 10 && !avisou.current) {
      avisou.current = true;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }
    if (falta <= 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setPhase('pronto');
    }
  }, [now, phase, descansoFim]);

  if (!routine) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><T muted>Carregando…</T></SafeAreaView>;

  function confirmar() {
    if (!passo) return;
    const fim = Date.now();
    const novo: SessionSet = {
      exerciseId: passo.ex.exerciseId,
      nome: passo.ex.nome,
      grupo: passo.ex.grupo,
      tipo: passo.tipo,
      cargaKg: carga,
      reps,
      inicio: serieInicio,
      fim,
      descansoSeg: passo.descansoSeg,
    };
    setSets((s) => [...s, novo]);
    if (i + 1 >= passos.length) {
      setPhase('fim');
      return;
    }
    setI(i + 1);
    avisou.current = false;
    setDescansoFim(Date.now() + passo.descansoSeg * 1000);
    setPhase('descanso');
  }

  async function salvar() {
    if (!user || !routine) return;
    setSaving(true);
    const sessionId = await saveSession(user.uid, {
      routineId: routine.id,
      routineNome: routine.nome,
      inicio,
      fim: Date.now(),
      origem: 'celular',
      sets,
    });
    setSaving(false);
    router.replace(`/sessao/${sessionId}`);
  }

  const total = formatDuration((now - inicio) / 1000);
  const volume = sets.reduce((a, s) => a + s.cargaKg * s.reps, 0);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flex: 1, padding: space.lg, gap: space.lg }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="label" muted>{routine.nome}</T>
          <T variant="heading" accent>{total}</T>
          <Pressable
            onPress={() =>
              Alert.alert('Encerrar treino?', 'As séries feitas até agora serão salvas.', [
                { text: 'Continuar treinando', style: 'cancel' },
                { text: 'Encerrar', onPress: () => setPhase('fim') },
              ])
            }
          >
            <T variant="small" muted>Encerrar</T>
          </Pressable>
        </Row>

        {phase === 'fim' ? (
          <View style={{ flex: 1, gap: space.lg, justifyContent: 'center' }}>
            <T variant="label" accent>Treino concluído</T>
            <T variant="display">{routine.nome}</T>
            <Card>
              <Row>
                <Stat value={total} label="duração" />
                <Stat value={String(sets.length)} label="séries" />
                <Stat value={formatVolume(volume)} label="volume" />
              </Row>
            </Card>
            <Button title="Salvar treino" onPress={salvar} loading={saving} />
            <Button variant="ghost" title="Descartar" onPress={() => router.back()} />
          </View>
        ) : passo ? (
          <View style={{ flex: 1, justifyContent: 'space-between' }}>
            <View style={{ gap: space.sm }}>
              <T variant="label" muted>{`Exercício ${passo.exIndex + 1} de ${routine.exercicios.length}`}</T>
              <T variant="title">{passo.ex.nome}</T>
              <Row>
                <View style={{ backgroundColor: passo.tipo === 'valida' ? c.accent : c.surfaceAlt, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 4 }}>
                  <T variant="label" style={{ color: passo.tipo === 'valida' ? c.onAccent : c.textMuted }}>
                    {passo.tipo === 'valida' ? 'Válida' : 'Preparação'}
                  </T>
                </View>
                <T muted>{`Série ${passo.setIndex + 1}/${passo.total}`}</T>
              </Row>
            </View>

            <View style={{ alignItems: 'center', gap: space.sm }}>
              {phase === 'descanso' ? (
                <>
                  <T variant="label" muted>Descanso</T>
                  <T variant="display" style={{ fontSize: 88 }}>{formatDuration(Math.max(0, (descansoFim - now) / 1000))}</T>
                  <Row>
                    <Button variant="secondary" title="+30 s" onPress={() => setDescansoFim(descansoFim + 30000)} style={{ height: 40 }} />
                    <Button variant="secondary" title="Pular" onPress={() => setPhase('pronto')} style={{ height: 40 }} />
                  </Row>
                </>
              ) : phase === 'serie' ? (
                <>
                  <T variant="label" muted>Em série</T>
                  <T variant="display" style={{ fontSize: 88 }}>{formatDuration((now - serieInicio) / 1000)}</T>
                </>
              ) : phase === 'confirmar' ? (
                <>
                  <T variant="label" muted>Como foi?</T>
                  <Row style={{ gap: space.xl }}>
                    <View style={{ alignItems: 'center', gap: space.xs }}>
                      <T variant="title">{formatKg(carga)}</T>
                      <Row>
                        <Button variant="secondary" title="−" onPress={() => setCarga(Math.max(0, carga - 2.5))} style={{ height: 40, width: 48 }} />
                        <Button variant="secondary" title="+" onPress={() => setCarga(carga + 2.5)} style={{ height: 40, width: 48 }} />
                      </Row>
                    </View>
                    <View style={{ alignItems: 'center', gap: space.xs }}>
                      <T variant="title">{`${reps} reps`}</T>
                      <Row>
                        <Button variant="secondary" title="−" onPress={() => setReps(Math.max(0, reps - 1))} style={{ height: 40, width: 48 }} />
                        <Button variant="secondary" title="+" onPress={() => setReps(reps + 1)} style={{ height: 40, width: 48 }} />
                      </Row>
                    </View>
                  </Row>
                </>
              ) : (
                <>
                  <T variant="label" muted>Meta</T>
                  <T variant="display">{`${formatKg(passo.ex.cargaAlvoKg)} × ${passo.ex.repsAlvo}`}</T>
                  {passo.ex.nota ? <T variant="small" muted>{passo.ex.nota}</T> : null}
                </>
              )}
            </View>

            <View style={{ gap: space.sm }}>
              {phase === 'pronto' || phase === 'descanso' ? (
                <Button title="Iniciar série" onPress={() => { setSerieInicio(Date.now()); setPhase('serie'); }} />
              ) : phase === 'serie' ? (
                <Button title="Concluir série" onPress={() => setPhase('confirmar')} />
              ) : (
                <Button title="Confirmar" onPress={confirmar} />
              )}
              <Row style={{ justifyContent: 'space-between' }}>
                <Button variant="ghost" title="← Anterior" onPress={() => setI(Math.max(0, i - 1))} disabled={i === 0} />
                <Button
                  variant="ghost"
                  title="Pular exercício →"
                  onPress={() => {
                    const prox = passos.findIndex((p, j) => j > i && p.exIndex !== passo.exIndex);
                    if (prox === -1) setPhase('fim');
                    else { setI(prox); setPhase('pronto'); }
                  }}
                />
              </Row>
            </View>
          </View>
        ) : (
          <T muted>Este treino não tem exercícios.</T>
        )}
      </View>
    </SafeAreaView>
  );
}
