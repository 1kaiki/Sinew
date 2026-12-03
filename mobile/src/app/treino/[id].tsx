import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/lib/alert';

import { BodyPair } from '@/components/BodyMap';
import { ExercisePicker } from '@/components/ExercisePicker';
import { BackHeader, Button, Card, Input, Row, Screen, Segmented, Stage, Stepper, T } from '@/components/ui';
import { EXERCISES, MUSCLE_LABEL } from '@/data/exercises';
import { useAuth } from '@/lib/auth';
import { routineParts } from '@/lib/body';
import { deleteCustomExercise, deleteRoutine, saveCustomExercise, saveRoutine, useCustomExercises, useRoutines } from '@/lib/db';
import { formatDuration, formatKg, slug } from '@/lib/format';
import { aplicarPadrao, comMetas, copiaDeTreino, exercicioNovo, mesmoPadrao, mudarMeta, mudarSeries, padraoEmOutroTreino, resumoMetas } from '@/lib/routines';
import { seriesAlvo } from '@/lib/stats';
import type { Exercise, MuscleGroup, Routine, RoutineExercise } from '@/lib/types';
import { body, c, radius, space, type } from '@/theme/tokens';

// Editor de um dia da divisão (docs/telas/10-Editor.png). "novo" cria um
// treino em branco. O corpo no topo mostra o que o treino trabalha e muda
// conforme os exercícios.


function Campo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ flex: 1, gap: space.xs }}>
      <T variant="field" muted>{label}</T>
      {children}
    </View>
  );
}

const menos = (v: number, step: number, min = 0) => Math.max(min, +(v - step).toFixed(2));
const mais = (v: number, step: number) => +(v + step).toFixed(2);

/** Aviso no cartão aberto quando o mesmo exercício está em outro treino. */
function PadraoOutroTreino({ ex, outro, onUsar }: { ex: RoutineExercise; outro?: { treino: Routine; ex: RoutineExercise }; onUsar: (m: RoutineExercise) => void }) {
  if (!outro) return null;
  const igual = mesmoPadrao(ex, outro.ex);
  const m = outro.ex;
  return (
    <Row style={{ backgroundColor: c.accentSoft, borderRadius: radius.lg, paddingVertical: space.sm, paddingHorizontal: space.md, gap: space.sm }}>
      <Ionicons name={igual ? 'link' : 'git-compare-outline'} size={18} color={c.accent} />
      <View style={{ flex: 1 }}>
        <T variant="small" style={{ fontWeight: '600' }}>{igual ? `Mesmo padrão do ${outro.treino.nome}` : `No ${outro.treino.nome}`}</T>
        {igual ? null : <T variant="small" muted>{`${m.seriesPrep} de aquecimento e ${m.seriesValidas} válidas, ${resumoMetas(m)}`}</T>}
      </View>
      {igual ? null : <Button small title="Usar o mesmo" onPress={() => onUsar(m)} />}
    </Row>
  );
}

/**
 * Carga e repetições de cada série, uma linha por série: o aquecimento costuma
 * ser mais leve e as válidas podem subir de carga (pirâmide) ou cair.
 */
function MetasDasSeries({ ex, onChange }: { ex: RoutineExercise; onChange: (ex: RoutineExercise) => void }) {
  const metas = seriesAlvo(ex);
  const primeiraValida = metas.findIndex((m) => m.tipo === 'valida');
  const variam = metas.some((m, k) => m.tipo === 'valida' && (m.cargaKg !== metas[primeiraValida].cargaKg || m.reps !== metas[primeiraValida].reps));
  let nPrep = 0;
  let nValida = 0;
  return (
    <View style={{ gap: space.md }}>
      <T variant="field" muted>{ex.cargaPorLado ? 'Carga de cada lado e repetições de cada série' : 'Carga e repetições de cada série'}</T>
      {metas.map((m, k) => {
        const n = m.tipo === 'prep' ? ++nPrep : ++nValida;
        return (
          <View key={k} style={{ gap: space.xs }}>
            <T variant="small" style={{ fontWeight: '700', color: m.tipo === 'prep' ? c.textMuted : c.accent }}>
              {m.tipo === 'prep' ? `Aquecimento ${n}` : `Válida ${n}`}
            </T>
            <Row style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Stepper
                  value={formatKg(m.cargaKg)}
                  onMinus={() => onChange(mudarMeta(ex, k, { cargaKg: menos(m.cargaKg, 2.5) }))}
                  onPlus={() => onChange(mudarMeta(ex, k, { cargaKg: mais(m.cargaKg, 2.5) }))}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Stepper
                  value={`${m.reps} reps`}
                  onMinus={() => onChange(mudarMeta(ex, k, { reps: menos(m.reps, 1, 1) }))}
                  onPlus={() => onChange(mudarMeta(ex, k, { reps: mais(m.reps, 1) }))}
                />
              </View>
            </Row>
          </View>
        );
      })}
      {primeiraValida >= 0 && ex.seriesValidas > 1 && variam ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onChange(comMetas(ex, metas.map((m) => (m.tipo === 'valida' ? { ...metas[primeiraValida] } : m))))}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <T variant="small" accent style={{ fontWeight: '600' }}>Igualar as válidas à primeira</T>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function EditRoutine() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, profile } = useAuth();
  const { items: routines, loading } = useRoutines(user?.uid);
  const { items: proprios } = useCustomExercises(user?.uid);
  const [routine, setRoutine] = useState<Routine | null>(null);
  const [aberto, setAberto] = useState(0);
  const [picker, setPicker] = useState(false);

  useEffect(() => {
    if (routine || loading) return;
    const found = routines.find((r) => r.id === id);
    setRoutine(found ?? { id: '', nome: '', descricao: '', ordem: routines.length, exercicios: [] });
  }, [routines, loading, id, routine]);

  if (!routine) return <Screen><BackHeader title="Editar treino" /><T muted>Carregando…</T></Screen>;

  const update = (i: number, patch: Partial<RoutineExercise>) =>
    setRoutine({ ...routine, exercicios: routine.exercicios.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
  const move = (i: number, d: number) => {
    const ex = [...routine.exercicios];
    const j = i + d;
    if (j < 0 || j >= ex.length) return;
    [ex[i], ex[j]] = [ex[j], ex[i]];
    setRoutine({ ...routine, exercicios: ex });
    setAberto(j);
  };

  function save() {
    if (!user || !routine) return;
    const nome = routine.nome.trim();
    // Treino novo ganha um id a partir do nome; se já existir outro com o
    // mesmo id, acrescenta um sufixo para não sobrescrever.
    let finalId = routine.id;
    if (!finalId) {
      const base = slug(nome) || 'treino';
      finalId = base;
      let n = 2;
      while (routines.some((r) => r.id === finalId)) finalId = `${base}-${n++}`;
    }
    saveRoutine(user.uid, { ...routine, nome, id: finalId }).catch((e) =>
      Alert.alert('Não deu pra salvar', String((e as Error).message ?? e)),
    );
    router.back();
  }

  return (
    <Screen>
      <BackHeader title={routine.id ? 'Editar treino' : 'Novo treino'} right={<Button small title="Salvar" onPress={save} disabled={!routine.nome.trim()} />} />

      <Stage style={{ paddingVertical: space.lg }}>
        <Row style={{ alignItems: 'flex-start' }}>
          <BodyPair
            sexo={profile?.sexo}
            scale={0.26}
            gap={0}
            front={routineParts(routine.exercicios, 'front', body.stage)}
            back={routineParts(routine.exercicios, 'back', body.stage)}
          />
          <View style={{ flex: 1, gap: space.sm }}>
            <TextInput
              value={routine.nome}
              onChangeText={(nome) => setRoutine({ ...routine, nome })}
              placeholder="Nome (até 12 letras)"
              placeholderTextColor={c.stageMuted}
              maxLength={12}
              accessibilityLabel="Nome do treino"
              style={[type.heading, { fontSize: 22, fontWeight: '800', color: c.stageText, backgroundColor: c.stage2, borderRadius: radius.lg, height: 52, paddingHorizontal: space.md, minWidth: 0 }]}
            />
            <TextInput
              value={routine.descricao ?? ''}
              onChangeText={(descricao) => setRoutine({ ...routine, descricao })}
              placeholder="Descrição (ex.: peito e costas)"
              placeholderTextColor={c.stageMuted}
              accessibilityLabel="Descrição do treino"
              style={[type.body, { minWidth: 0, color: c.stageText, backgroundColor: c.stage2, borderRadius: radius.lg, height: 44, paddingHorizontal: space.md }]}
            />
            <T variant="small" tone="stageMuted">O corpo mostra o que este treino trabalha. Atualiza conforme você muda os exercícios.</T>
          </View>
        </Row>
      </Stage>

      {routine.exercicios.map((e, i) => {
        const open = i === aberto;
        const badge = (
          <View style={{ width: 36, height: 36, borderRadius: radius.sm + 2, backgroundColor: open ? c.accent : c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
            <T variant="heading" style={{ color: open ? c.onAccent : c.text }}>{String(i + 1)}</T>
          </View>
        );
        if (!open) {
          return (
            <Card key={`${e.exerciseId}-${i}`} onPress={() => setAberto(i)}>
              <Row>
                {badge}
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="heading" numberOfLines={1}>{e.nome}</T>
                  <T muted numberOfLines={2}>{`${e.seriesPrep}+${e.seriesValidas} séries, ${resumoMetas(e)}`}</T>
                </View>
                <Ionicons name="chevron-down" size={22} color={c.textMuted} />
              </Row>
            </Card>
          );
        }
        return (
          <Card key={`${e.exerciseId}-${i}`} highlight style={{ gap: space.md }}>
            <Row>
              {badge}
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="heading" numberOfLines={2}>{e.nome}</T>
                <T muted>{MUSCLE_LABEL[e.grupo]}</T>
              </View>
              <Row style={{ gap: space.lg }}>
                <Ionicons name="arrow-up" accessibilityLabel="Subir" size={22} color={i === 0 ? c.border : c.textMuted} onPress={() => move(i, -1)} />
                <Ionicons name="arrow-down" accessibilityLabel="Descer" size={22} color={i === routine.exercicios.length - 1 ? c.border : c.textMuted} onPress={() => move(i, 1)} />
                <Ionicons
                  name="close"
                  accessibilityLabel="Remover exercício"
                  size={24}
                  color={c.bad}
                  onPress={() => {
                    setRoutine({ ...routine, exercicios: routine.exercicios.filter((_, j) => j !== i) });
                    setAberto(Math.max(0, i - 1));
                  }}
                />
              </Row>
            </Row>
            <PadraoOutroTreino ex={e} outro={padraoEmOutroTreino(routines, routine.id, e.exerciseId)} onUsar={(m) => update(i, aplicarPadrao(e, m))} />
            <Row style={{ alignItems: 'flex-start' }}>
              <Campo label="Aquecimento">
                <Stepper value={String(e.seriesPrep)} onMinus={() => update(i, mudarSeries(e, menos(e.seriesPrep, 1), e.seriesValidas))} onPlus={() => update(i, mudarSeries(e, mais(e.seriesPrep, 1), e.seriesValidas))} />
              </Campo>
              <Campo label="Válidas">
                <Stepper value={String(e.seriesValidas)} onMinus={() => update(i, mudarSeries(e, e.seriesPrep, menos(e.seriesValidas, 1, 1)))} onPlus={() => update(i, mudarSeries(e, e.seriesPrep, mais(e.seriesValidas, 1)))} />
              </Campo>
            </Row>
            <Segmented
              label="Como você anota a carga"
              value={e.cargaPorLado ? 'lado' : 'total'}
              onChange={(v) => update(i, { cargaPorLado: v === 'lado' ? true : undefined })}
              options={[
                { value: 'total', label: 'Total' },
                { value: 'lado', label: 'Por lado' },
              ]}
            />
            {e.cargaPorLado ? (
              <T variant="small" muted>{`Ex.: ${formatKg(e.cargaAlvoKg || 20)} de cada lado. Volume e 1RM contam o dobro (${formatKg((e.cargaAlvoKg || 20) * 2)}).`}</T>
            ) : null}
            <MetasDasSeries ex={e} onChange={(novo) => update(i, novo)} />
            <Row style={{ alignItems: 'flex-start' }}>
              <Campo label="Descanso aquec.">
                <Stepper value={formatDuration(e.descansoPrepSeg)} onMinus={() => update(i, { descansoPrepSeg: menos(e.descansoPrepSeg, 15) })} onPlus={() => update(i, { descansoPrepSeg: mais(e.descansoPrepSeg, 15) })} />
              </Campo>
              <Campo label="Descanso válida">
                <Stepper value={formatDuration(e.descansoValidaSeg)} onMinus={() => update(i, { descansoValidaSeg: menos(e.descansoValidaSeg, 15) })} onPlus={() => update(i, { descansoValidaSeg: mais(e.descansoValidaSeg, 15) })} />
              </Campo>
            </Row>
            <Input
              label="Observação (aparece no treino)"
              value={e.nota ?? ''}
              onChangeText={(nota) => update(i, { nota: nota || undefined })}
              placeholder="Ex.: banco no furo 4, pegada fechada"
              maxLength={80}
            />
          </Card>
        );
      })}

      <Pressable
        accessibilityRole="button"
        onPress={() => setPicker(true)}
        style={({ pressed }) => ({ borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.border, borderRadius: radius.card, height: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, opacity: pressed ? 0.7 : 1 })}
      >
        <T variant="heading" accent>+ Adicionar exercício</T>
      </Pressable>

      {routine.id ? (
        <Button
          variant="secondary"
          title="Duplicar treino"
          onPress={() => {
            if (!user) return;
            const copia = copiaDeTreino(routine, routines);
            saveRoutine(user.uid, copia).catch(() => {});
            router.replace(`/treino/${copia.id}`);
          }}
        />
      ) : null}

      {routine.id ? (
        <Button
          variant="danger"
          title="Excluir treino"
          onPress={() =>
            Alert.alert('Excluir treino?', 'O histórico das sessões continua salvo.', [
              { text: 'Cancelar', style: 'cancel' },
              {
                text: 'Excluir',
                style: 'destructive',
                onPress: () => {
                  if (user) deleteRoutine(user.uid, routine.id).catch(() => {});
                  router.back();
                },
              },
            ])
          }
        />
      ) : null}

      <ExercisePicker
        visible={picker}
        proprios={proprios}
        jaNoTreino={routine.exercicios.map((x) => x.exerciseId)}
        onCriar={(ex) => user && saveCustomExercise(user.uid, ex).catch(() => {})}
        onApagar={(id) => user && deleteCustomExercise(user.uid, id).catch(() => {})}
        onClose={() => setPicker(false)}
        onPick={(ex) => {
          setPicker(false);
          // Padrões do usuário; se já está em outro treino, começa igual a lá.
          const exercicios = [...routine.exercicios, exercicioNovo(ex, profile, routines, routine.id)];
          setRoutine({ ...routine, exercicios });
          setAberto(exercicios.length - 1);
        }}
      />
    </Screen>
  );
}
