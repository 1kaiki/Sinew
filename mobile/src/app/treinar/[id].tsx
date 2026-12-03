import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Alert } from '@/lib/alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { BodyPair } from '@/components/BodyMap';
import { porExercicio } from '@/components/SessionParts';
import { Button, Card, Divider, Metric, Row, Screen, ScreenStatusBar, Stage, Stepper, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { routineParts } from '@/lib/body';
import { saveSession, useRoutines, useSessions } from '@/lib/db';
import { formatCarga, formatDuration, formatKg, formatVolume } from '@/lib/format';
import { clearPending, loadPending, savePending } from '@/lib/pending';
import { cargaTotal, estimate1RM, MAX_REPS_FOR_1RM } from '@/lib/stats';
import type { Session, SessionSet } from '@/lib/types';
import { plan } from '@/lib/workout';
import { ultimaVez } from '@/lib/routines';
import { body, c, radius, space } from '@/theme/tokens';

// Treino pelo celular (telas 02, 03 e 04): o mesmo fluxo do relógio.
// Estados: pronto -> em série -> confirmar -> descanso -> pronto (próxima).
// Cada série confirmada é salva no aparelho (lib/pending.ts).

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

function Ring({ pct, children }: { pct: number; children: ReactNode }) {
  const size = 236;
  const stroke = 14;
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.stage2} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={c.accent}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${len * Math.max(0, Math.min(1, pct))} ${len}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

function Chip({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({ backgroundColor: c.stage2, borderRadius: radius.pill, paddingHorizontal: space.xl, height: 52, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
    >
      <T variant="heading" tone="stage">{title}</T>
    </Pressable>
  );
}

/** Melhor série válida (maior 1RM estimado) entre as dadas. */
function melhor(sets: SessionSet[]) {
  return sets
    .filter((x) => x.tipo === 'valida' && x.reps <= MAX_REPS_FOR_1RM)
    .reduce<SessionSet | undefined>((a, x) => (!a || estimate1RM(cargaTotal(x), x.reps) > estimate1RM(cargaTotal(a), a.reps) ? x : a), undefined);
}

function Resumo({
  routineNome,
  sets,
  inicio,
  fim,
  anteriores,
  sexo,
  onSalvar,
  salvando,
}: {
  routineNome: string;
  sets: SessionSet[];
  inicio: number;
  fim: number;
  anteriores: Session[];
  sexo?: 'masculino' | 'feminino';
  onSalvar: () => void;
  salvando: boolean;
}) {
  const grupos = porExercicio(sets);
  const emSerie = sets.reduce((a, x) => a + (x.fim - x.inicio) / 1000, 0);
  const total = (fim - inicio) / 1000;
  const volume = sets.reduce((a, s) => a + cargaTotal(s) * s.reps, 0);

  // Recorde: 1RM estimado da melhor série de hoje acima de tudo o que já foi feito no exercício.
  const recordes = grupos
    .map((g) => {
      const hoje = melhor(g.sets);
      if (!hoje) return null;
      const antes = melhor(anteriores.flatMap((s) => s.sets.filter((x) => x.exerciseId === hoje.exerciseId)));
      if (!antes) return null;
      const ganho = estimate1RM(cargaTotal(hoje), hoje.reps) - estimate1RM(cargaTotal(antes), antes.reps);
      return ganho > 0 ? { set: hoje, ganho } : null;
    })
    .filter((r) => r !== null)
    .sort((a, b) => b.ganho - a.ganho);

  return (
    <Screen
      footer={
        <>
          <Button title="Salvar treino" onPress={onSalvar} loading={salvando} disabled={sets.length === 0} />
          <Button
            variant="ghost"
            title="Descartar"
            onPress={() =>
              Alert.alert('Descartar treino?', 'As séries de hoje não serão salvas.', [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Descartar',
                  style: 'destructive',
                  onPress: async () => {
                    await clearPending();
                    router.back();
                  },
                },
              ])
            }
          />
        </>
      }
    >
      <Stage style={{ padding: space.xl, marginTop: space.lg }}>
        <Row style={{ alignItems: 'center' }}>
          <View style={{ flex: 1, gap: space.xs }}>
            <T variant="label" style={{ color: '#6EE7A8', fontSize: 14 }}>Treino concluído</T>
            <T variant="hero" tone="stage" style={{ fontSize: routineNome.length > 4 ? 40 : 60 }} numberOfLines={1}>{routineNome}</T>
            <T tone="stageMuted" style={{ fontSize: 16 }}>Músculos trabalhados hoje</T>
          </View>
          <BodyPair sexo={sexo} scale={0.34} gap={0} front={routineParts(sets, 'front', body.stage)} back={routineParts(sets, 'back', body.stage)} />
        </Row>
        <Divider dark />
        <Row style={{ justifyContent: 'space-between' }}>
          <Metric stage value={`${Math.round(total / 60)} min`} label="total" />
          <Metric stage value={String(sets.length)} label="séries" />
          <Metric stage value={formatVolume(volume)} label="levantado" />
        </Row>
      </Stage>

      {recordes[0] ? (
        <View style={{ backgroundColor: '#E7F7EE', borderRadius: radius.card, padding: space.lg }}>
          <Row>
            <View style={{ width: 48, height: 48, borderRadius: radius.md, backgroundColor: '#C9EEDA', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="trophy-outline" size={24} color="#0E7A47" />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="heading" style={{ color: '#0E7A47' }}>{`Recorde no ${recordes[0].set.nome.toLowerCase()}`}</T>
              <T style={{ color: '#0E7A47' }}>
                {`${formatCarga(recordes[0].set.cargaKg, recordes[0].set.porLado)} × ${recordes[0].set.reps} · 1RM estimado +${recordes[0].ganho.toFixed(1).replace('.', ',')} kg`}
              </T>
            </View>
          </Row>
        </View>
      ) : null}

      <Card style={{ gap: 0 }}>
        <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
          <T variant="heading" style={{ fontSize: 20 }}>Exercícios</T>
          <T muted variant="small">{`${Math.round(emSerie / 60)} min em série · ${Math.round(Math.max(0, total - emSerie) / 60)} descansando`}</T>
        </Row>
        {grupos.map((g, i) => {
          const m = melhor(g.sets) ?? g.sets[g.sets.length - 1];
          return (
            <View key={`${g.nome}-${i}`}>
              <Divider />
              <Row style={{ justifyContent: 'space-between', paddingVertical: space.md }}>
                <T variant="heading" style={{ flex: 1 }} numberOfLines={2}>{g.nome}</T>
                <T muted>{`${g.sets.length} séries · ${formatCarga(m.cargaKg, m.porLado)} × ${m.reps}`}</T>
              </Row>
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}

export default function Treinar() {
  useKeepAwake();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, profile } = useAuth();
  const { items: routines, loading } = useRoutines(user?.uid);
  const { items: anteriores } = useSessions(user?.uid, 100);
  const routine = routines.find((r) => r.id === id);
  const passos = useMemo(() => plan(routine?.exercicios ?? []), [routine]);

  const [inicio, setInicio] = useState(Date.now());
  const [fim, setFim] = useState(0);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<Phase>('pronto');
  const [serieInicio, setSerieInicio] = useState(0);
  const [serieFim, setSerieFim] = useState(0);
  const [descansoFim, setDescansoFim] = useState(0);
  const [descansoTotal, setDescansoTotal] = useState(0);
  const [carga, setCarga] = useState(0);
  const [reps, setReps] = useState(0);
  const [feitas, setFeitas] = useState<Record<number, SessionSet>>({});
  const [salvando, setSalvando] = useState(false);
  const [restaurado, setRestaurado] = useState(false);
  const avisou = useRef(false);
  const now = useNow(phase !== 'fim');

  const passo = passos[i];
  // Última vez que esse exercício foi feito nessa posição (em qualquer treino).
  const antesAgora = useMemo(() => {
    if (!passo) return undefined;
    const posicao = passo.tipo === 'prep' ? passo.setIndex : passo.setIndex - passo.ex.seriesPrep;
    return ultimaVez(anteriores, passo.ex.exerciseId, passo.tipo, posicao);
  }, [passo, anteriores]);
  const difereDaMeta = !!antesAgora && passo && (antesAgora.cargaKg !== passo.meta.cargaKg || antesAgora.reps !== passo.meta.reps);
  const sets = useMemo(() => Object.keys(feitas).map(Number).sort((a, b) => a - b).map((k) => feitas[k]), [feitas]);

  // Retoma um treino que ficou pela metade neste aparelho.
  useEffect(() => {
    if (!routine || restaurado) return;
    setRestaurado(true);
    loadPending().then((p) => {
      if (!p || p.routineId !== routine.id || Object.keys(p.feitas).length === 0) return;
      setInicio(p.inicio);
      setFeitas(p.feitas);
      setI(Math.min(p.passo, Math.max(0, passos.length - 1)));
    });
  }, [routine, restaurado, passos.length]);

  useEffect(() => {
    if (!passo) return;
    const ja = feitas[i];
    // Sem série feita agora: repete a última vez desse exercício (em qualquer
    // treino, na mesma posição); se nunca fez, usa a meta do treino.
    const posicao = passo.tipo === 'prep' ? passo.setIndex : passo.setIndex - passo.ex.seriesPrep;
    const antes = ultimaVez(anteriores, passo.ex.exerciseId, passo.tipo, posicao);
    setCarga(ja?.cargaKg ?? antes?.cargaKg ?? passo.meta.cargaKg);
    setReps(ja?.reps ?? antes?.reps ?? passo.meta.reps);
    // Depende do passo (ao trocar de série) e de quando o histórico chega do servidor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passo, i, anteriores.length]);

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

  if (!routine) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.stage, padding: space.xl }}>
        <ScreenStatusBar dark />
        <T tone="stageMuted">{loading ? 'Carregando…' : 'Treino não encontrado.'}</T>
      </SafeAreaView>
    );
  }

  function encerrar() {
    setFim(Date.now());
    setPhase('fim');
  }

  function iniciarSerie() {
    setSerieInicio(Date.now());
    setPhase('serie');
  }

  function concluirSerie() {
    setSerieFim(Date.now());
    setPhase('confirmar');
  }

  function confirmar() {
    if (!passo || !routine) return;
    const novo: SessionSet = {
      exerciseId: passo.ex.exerciseId,
      nome: passo.ex.nome,
      grupo: passo.ex.grupo,
      tipo: passo.tipo,
      cargaKg: carga,
      ...(passo.ex.cargaPorLado ? { porLado: true } : {}),
      reps,
      inicio: serieInicio,
      fim: serieFim,
      descansoSeg: passo.descansoSeg,
    };
    const proximas = { ...feitas, [i]: novo };
    setFeitas(proximas);
    const proximo = i + 1;
    savePending({ routineId: routine.id, inicio, passo: proximo, feitas: proximas });
    if (proximo >= passos.length) {
      encerrar();
      return;
    }
    setI(proximo);
    avisou.current = false;
    setDescansoTotal(passo.descansoSeg);
    setDescansoFim(Date.now() + passo.descansoSeg * 1000);
    setPhase('descanso');
  }

  function salvar() {
    if (!user || !routine || sets.length === 0) return;
    setSalvando(true);
    const { id: sessionId, gravado } = saveSession(user.uid, {
      routineId: routine.id,
      routineNome: routine.nome,
      inicio,
      fim: fim || Date.now(),
      origem: 'celular',
      sets,
    });
    // O treino só sai do aparelho quando o servidor confirmar.
    gravado.then(clearPending).catch(() => {
      Alert.alert('Não deu pra salvar', 'O treino continua guardado no celular. Abra o mesmo treino de novo com internet para salvar.');
    });
    router.replace(`/treinos/sessao/${sessionId}`);
  }

  if (phase === 'fim') {
    return (
      <Resumo
        routineNome={routine.nome}
        sets={sets}
        inicio={inicio}
        fim={fim || Date.now()}
        anteriores={anteriores}
        sexo={profile?.sexo}
        onSalvar={salvar}
        salvando={salvando}
      />
    );
  }

  if (!passo) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.stage, padding: space.xl, gap: space.lg }}>
        <ScreenStatusBar dark />
        <T tone="stage">Este treino não tem exercícios.</T>
        <Button variant="stage" title="Voltar" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const doExercicio = passos.map((p, j) => ({ p, j })).filter(({ p }) => p.exIndex === passo.exIndex);
  const ultimaFeita = [...doExercicio].reverse().map(({ j }) => feitas[j]).find((x) => x && x !== feitas[i]);
  // No descanso, a série que vem; antes e durante a série, a seguinte a ela.
  const prox = phase === 'descanso' ? passo : passos[i + 1];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.stage }}>
      <ScreenStatusBar dark />
      <View style={{ flex: 1, paddingHorizontal: space.lg + 4, paddingTop: space.md, gap: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Encerrar treino"
            onPress={() =>
              Alert.alert('Encerrar treino?', 'Você vai para o resumo e pode salvar as séries feitas até agora.', [
                { text: 'Continuar treinando', style: 'cancel' },
                { text: 'Encerrar', onPress: encerrar },
              ])
            }
            style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.stage2, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="close" size={26} color={c.stageMuted} />
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <T tone="stageMuted">{`${routine.nome} · na academia há`}</T>
            <T variant="big" tone="stage">{formatDuration((now - inicio) / 1000)}</T>
          </View>
          <View style={{ width: 52 }} />
        </Row>

        <Row style={{ gap: 6 }}>
          {doExercicio.map(({ j }) => (
            <View key={j} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: feitas[j] ? c.accent : j === i ? '#3D57B8' : c.stage2 }} />
          ))}
        </Row>

        <View style={{ gap: space.sm }}>
          <T tone="stageMuted" style={{ fontSize: 16 }}>{`Exercício ${passo.exIndex + 1} de ${routine.exercicios.length} · Série ${passo.setIndex + 1} de ${passo.total}`}</T>
          <T variant="title" tone="stage" style={{ fontSize: 36 }}>{passo.ex.nome}</T>
          {phase !== 'confirmar' ? (
            <View style={{ alignSelf: 'flex-start', backgroundColor: passo.tipo === 'valida' ? c.accent : c.stage2, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 5 }}>
              <T variant="small" style={{ color: passo.tipo === 'valida' ? c.onAccent : c.stageMuted, fontWeight: '700' }}>
                {passo.tipo === 'valida' ? 'Série válida' : 'Aquecimento'}
              </T>
            </View>
          ) : null}
        </View>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg }}>
          {phase === 'descanso' ? (
            <>
              <Ring pct={descansoTotal ? (descansoFim - now) / (descansoTotal * 1000) : 0}>
                <T tone="stageMuted" style={{ fontSize: 17 }}>Descanso</T>
                <T variant="hero" tone="stage" style={{ fontSize: 64 }}>{formatDuration(Math.max(0, (descansoFim - now) / 1000))}</T>
                <T tone="stageMuted" style={{ fontSize: 17 }}>{`de ${formatDuration(descansoTotal)}`}</T>
              </Ring>
              <Row>
                <Chip
                  title="+30 s"
                  onPress={() => {
                    setDescansoFim(descansoFim + 30000);
                    setDescansoTotal(descansoTotal + 30);
                  }}
                />
                <Chip title="Pular descanso" onPress={() => setPhase('pronto')} />
              </Row>
            </>
          ) : phase === 'serie' ? (
            <Ring pct={1}>
              <T tone="stageMuted" style={{ fontSize: 17 }}>Em série</T>
              <T variant="hero" tone="stage" style={{ fontSize: 64 }}>{formatDuration((now - serieInicio) / 1000)}</T>
              <T tone="stageMuted" style={{ fontSize: 17 }}>{`meta ${formatCarga(passo.meta.cargaKg, passo.ex.cargaPorLado)} × ${passo.meta.reps}`}</T>
            </Ring>
          ) : phase === 'confirmar' ? (
            <View style={{ alignSelf: 'stretch', gap: space.md }}>
              <View style={{ alignItems: 'center' }}>
                <T variant="big" tone="stage">Como foi a série?</T>
                <T tone="stageMuted" center>
                  {feitas[i]
                    ? 'Mude se quiser corrigir.'
                    : difereDaMeta
                      ? `Veio igual à última vez. Meta desta série: ${formatCarga(passo.meta.cargaKg, passo.ex.cargaPorLado)} × ${passo.meta.reps}.`
                      : 'Já veio com a meta. Mude só se foi diferente.'}
                </T>
              </View>
              <Stepper dark size="lg" value={formatKg(carga)} label={passo.ex.cargaPorLado ? 'carga de cada lado' : 'carga'} onMinus={() => setCarga(Math.max(0, +(carga - 2.5).toFixed(2)))} onPlus={() => setCarga(+(carga + 2.5).toFixed(2))} />
              <Stepper dark size="lg" value={String(reps)} label="repetições" onMinus={() => setReps(Math.max(0, reps - 1))} onPlus={() => setReps(reps + 1)} />
              <T tone="stageMuted" center>{`Tempo da série: ${formatDuration((serieFim - serieInicio) / 1000)}`}</T>
            </View>
          ) : (
            <Ring pct={0}>
              <T tone="stageMuted" style={{ fontSize: 17 }}>Meta</T>
              <T variant="display" tone="stage">{formatKg(passo.meta.cargaKg)}</T>
              {passo.ex.cargaPorLado ? <T tone="stageMuted" style={{ fontSize: 15 }}>de cada lado</T> : null}
              <T tone="stageMuted" style={{ fontSize: 17 }}>{`× ${passo.meta.reps} repetições`}</T>
              {difereDaMeta && antesAgora ? (
                <T tone="stageMuted" style={{ fontSize: 14 }}>{`última vez: ${formatCarga(antesAgora.cargaKg, passo.ex.cargaPorLado)} × ${antesAgora.reps}`}</T>
              ) : null}
            </Ring>
          )}
          {passo.ex.nota && phase === 'pronto' ? <T tone="stageMuted" center>{passo.ex.nota}</T> : null}
        </View>

        {phase !== 'confirmar' ? (
          <Row style={{ backgroundColor: c.stage2, borderRadius: radius.xl, padding: space.lg, justifyContent: 'space-between' }}>
            <Metric
              stage
              size="heading"
              value={prox ? `${formatCarga(prox.meta.cargaKg, prox.ex.cargaPorLado)} × ${prox.meta.reps}` : '—'}
              label={phase === 'descanso' ? 'Próxima série' : 'Depois desta'}
              style={{ flexDirection: 'column-reverse' }}
            />
            {ultimaFeita ? (
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <T variant="small" tone="stageMuted">Última</T>
                <T variant="heading" tone="stage">{`${formatCarga(ultimaFeita.cargaKg, ultimaFeita.porLado)} × ${ultimaFeita.reps} · ${formatDuration((ultimaFeita.fim - ultimaFeita.inicio) / 1000)}`}</T>
              </View>
            ) : null}
          </Row>
        ) : null}

        <View style={{ gap: space.xs, paddingBottom: space.sm }}>
          {phase === 'pronto' || phase === 'descanso' ? (
            <Button title="Iniciar série" onPress={iniciarSerie} />
          ) : phase === 'serie' ? (
            <Button title="Concluir série" onPress={concluirSerie} />
          ) : (
            <Button title={i + 1 >= passos.length ? 'Confirmar · terminar treino' : `Confirmar · descansar ${formatDuration(passo.descansoSeg)}`} onPress={confirmar} />
          )}
          {phase !== 'confirmar' ? (
            <Row style={{ justifyContent: 'space-between' }}>
              <Pressable
                accessibilityRole="button"
                disabled={i === 0}
                onPress={() => {
                  setI(Math.max(0, i - 1));
                  setPhase('pronto');
                }}
                style={{ opacity: i === 0 ? 0.3 : 1, paddingVertical: space.sm }}
              >
                <T tone="stageMuted" style={{ fontSize: 17 }}>← Anterior</T>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  const j = passos.findIndex((p, k) => k > i && p.exIndex !== passo.exIndex);
                  if (j === -1) encerrar();
                  else {
                    setI(j);
                    setPhase('pronto');
                  }
                }}
                style={{ paddingVertical: space.sm }}
              >
                <T tone="stageMuted" style={{ fontSize: 17 }}>Pular exercício →</T>
              </Pressable>
            </Row>
          ) : (
            <Button variant="ghost" title="Voltar à série" onPress={() => setPhase('serie')} />
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}
