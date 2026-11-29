import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';

import { BodyPair } from '@/components/BodyMap';
import { BackHeader, Button, Card, Row, Screen, Stage, Stepper, T } from '@/components/ui';
import { EXERCISES, MUSCLE_LABEL } from '@/data/exercises';
import { useAuth } from '@/lib/auth';
import { routineParts } from '@/lib/body';
import { deleteRoutine, saveRoutine, useRoutines } from '@/lib/db';
import { formatDuration, formatKg, slug } from '@/lib/format';
import type { Exercise, Routine, RoutineExercise } from '@/lib/types';
import { body, c, radius, space, type } from '@/theme/tokens';

// Editor de um dia da divisão (docs/telas/10-Editor.png). "novo" cria um
// treino em branco. O corpo no topo mostra o que o treino trabalha e muda
// conforme os exercícios.

/** Descanso padrão da série válida: acima de 60 s (singer2024-descanso). */
const DESCANSO_VALIDA_PADRAO = 120;
/** Descanso padrão do aquecimento. REGRA DO APP (o estudo trata de séries válidas). */
const DESCANSO_PREP_PADRAO = 60;

function ExercisePicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (e: Exercise) => void }) {
  const [busca, setBusca] = useState('');
  const lista = useMemo(() => {
    const q = slug(busca);
    return EXERCISES.filter((e) => !q || slug(e.nome).includes(q) || slug(MUSCLE_LABEL[e.grupo]).includes(q));
  }, [busca]);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.bg, padding: space.lg, gap: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="title">Exercícios</T>
          <Button variant="ghost" small title="Fechar" onPress={onClose} />
        </Row>
        <TextInput
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar por nome ou músculo"
          placeholderTextColor={c.textFaint}
          style={[type.body, { color: c.text, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: radius.lg, height: 48, paddingHorizontal: space.lg }]}
        />
        <ScrollView contentContainerStyle={{ gap: space.xs }} keyboardShouldPersistTaps="handled">
          {lista.map((e) => (
            <Pressable key={e.id} onPress={() => onPick(e)} style={{ paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: c.border }}>
              <T variant="heading">{e.nome}</T>
              <T variant="small" muted>{MUSCLE_LABEL[e.grupo]}</T>
            </Pressable>
          ))}
          {lista.length === 0 ? <T muted>Nenhum exercício com esse nome.</T> : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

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

export default function EditRoutine() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, profile } = useAuth();
  const { items: routines, loading } = useRoutines(user?.uid);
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
            <Row style={{ gap: space.sm }}>
              <TextInput
                value={routine.nome}
                onChangeText={(nome) => setRoutine({ ...routine, nome })}
                placeholder="Nome"
                placeholderTextColor={c.stageMuted}
                maxLength={12}
                accessibilityLabel="Nome do treino"
                style={[type.heading, { fontSize: 22, fontWeight: '800', color: c.stageText, backgroundColor: c.stage2, borderRadius: radius.lg, height: 52, paddingHorizontal: space.md, width: 84 }]}
              />
              <TextInput
                value={routine.descricao ?? ''}
                onChangeText={(descricao) => setRoutine({ ...routine, descricao })}
                placeholder="Descrição"
                placeholderTextColor={c.stageMuted}
                accessibilityLabel="Descrição do treino"
                style={[type.body, { flex: 1, minWidth: 0, color: c.stageText, backgroundColor: c.stage2, borderRadius: radius.lg, height: 52, paddingHorizontal: space.md }]}
              />
            </Row>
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
                  <T muted>{`${MUSCLE_LABEL[e.grupo]} · ${e.seriesPrep}+${e.seriesValidas} séries · ${formatKg(e.cargaAlvoKg)} × ${e.repsAlvo}`}</T>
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
            <Row style={{ alignItems: 'flex-start' }}>
              <Campo label="Aquecimento">
                <Stepper value={String(e.seriesPrep)} onMinus={() => update(i, { seriesPrep: menos(e.seriesPrep, 1) })} onPlus={() => update(i, { seriesPrep: mais(e.seriesPrep, 1) })} />
              </Campo>
              <Campo label="Válidas">
                <Stepper value={String(e.seriesValidas)} onMinus={() => update(i, { seriesValidas: menos(e.seriesValidas, 1, 1) })} onPlus={() => update(i, { seriesValidas: mais(e.seriesValidas, 1) })} />
              </Campo>
            </Row>
            <Row style={{ alignItems: 'flex-start' }}>
              <Campo label="Carga">
                <Stepper value={formatKg(e.cargaAlvoKg)} onMinus={() => update(i, { cargaAlvoKg: menos(e.cargaAlvoKg, 2.5) })} onPlus={() => update(i, { cargaAlvoKg: mais(e.cargaAlvoKg, 2.5) })} />
              </Campo>
              <Campo label="Repetições">
                <Stepper value={String(e.repsAlvo)} onMinus={() => update(i, { repsAlvo: menos(e.repsAlvo, 1, 1) })} onPlus={() => update(i, { repsAlvo: mais(e.repsAlvo, 1) })} />
              </Campo>
            </Row>
            <Row style={{ alignItems: 'flex-start' }}>
              <Campo label="Descanso aquec.">
                <Stepper value={formatDuration(e.descansoPrepSeg)} onMinus={() => update(i, { descansoPrepSeg: menos(e.descansoPrepSeg, 15) })} onPlus={() => update(i, { descansoPrepSeg: mais(e.descansoPrepSeg, 15) })} />
              </Campo>
              <Campo label="Descanso válida">
                <Stepper value={formatDuration(e.descansoValidaSeg)} onMinus={() => update(i, { descansoValidaSeg: menos(e.descansoValidaSeg, 15) })} onPlus={() => update(i, { descansoValidaSeg: mais(e.descansoValidaSeg, 15) })} />
              </Campo>
            </Row>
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
        onClose={() => setPicker(false)}
        onPick={(ex) => {
          setPicker(false);
          const exercicios = [
            ...routine.exercicios,
            {
              exerciseId: ex.id,
              nome: ex.nome,
              grupo: ex.grupo,
              seriesPrep: 2,
              seriesValidas: 2,
              descansoPrepSeg: profile?.descansoPrepSeg ?? DESCANSO_PREP_PADRAO,
              descansoValidaSeg: profile?.descansoValidaSeg ?? DESCANSO_VALIDA_PADRAO,
              cargaAlvoKg: 0,
              repsAlvo: 10,
            },
          ];
          setRoutine({ ...routine, exercicios });
          setAberto(exercicios.length - 1);
        }}
      />
    </Screen>
  );
}
