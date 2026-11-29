import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';

import { BodyPair } from '@/components/BodyMap';
import { BackHeader, Button, Card, Input, Row, Screen, Segmented, Stage, Stepper, T } from '@/components/ui';
import { EXERCISES, MUSCLE_LABEL } from '@/data/exercises';
import { useAuth } from '@/lib/auth';
import { routineParts } from '@/lib/body';
import { deleteCustomExercise, deleteRoutine, saveCustomExercise, saveRoutine, useCustomExercises, useRoutines } from '@/lib/db';
import { formatDuration, formatKg, slug } from '@/lib/format';
import type { Exercise, MuscleGroup, Routine, RoutineExercise } from '@/lib/types';
import { body, c, radius, space, type } from '@/theme/tokens';

// Editor de um dia da divisão (docs/telas/10-Editor.png). "novo" cria um
// treino em branco. O corpo no topo mostra o que o treino trabalha e muda
// conforme os exercícios.

/** Descanso padrão da série válida: acima de 60 s (singer2024-descanso). */
const DESCANSO_VALIDA_PADRAO = 120;
/** Descanso padrão do aquecimento. REGRA DO APP (o estudo trata de séries válidas). */
const DESCANSO_PREP_PADRAO = 60;

const GRUPOS = Object.keys(MUSCLE_LABEL) as MuscleGroup[];

function ExercisePicker({
  visible,
  onClose,
  onPick,
  proprios,
  onCriar,
  onApagar,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (e: Exercise) => void;
  proprios: Exercise[];
  onCriar: (e: Exercise) => void;
  onApagar: (id: string) => void;
}) {
  const [busca, setBusca] = useState('');
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState('');
  const [grupo, setGrupo] = useState<MuscleGroup>();
  const lista = useMemo(() => {
    const q = slug(busca);
    const todos = [...proprios.map((e) => ({ ...e, proprio: true })), ...EXERCISES.map((e) => ({ ...e, proprio: false }))];
    return todos.filter((e) => !q || slug(e.nome).includes(q) || slug(MUSCLE_LABEL[e.grupo]).includes(q));
  }, [busca, proprios]);

  function criar() {
    if (!nome.trim() || !grupo) return;
    const ex: Exercise = { id: `meu-${slug(nome)}-${Date.now().toString(36)}`, nome: nome.trim(), grupo, equipamento: 'maquina' };
    onCriar(ex);
    setCriando(false);
    setNome('');
    setGrupo(undefined);
    onPick(ex);
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.bg, padding: space.lg, gap: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="title">{criando ? 'Novo exercício' : 'Exercícios'}</T>
          <Button variant="ghost" small title={criando ? 'Voltar' : 'Fechar'} onPress={() => (criando ? setCriando(false) : onClose())} />
        </Row>
        {criando ? (
          <ScrollView contentContainerStyle={{ gap: space.md }} keyboardShouldPersistTaps="handled">
            <Input label="Nome" value={nome} onChangeText={setNome} placeholder="Ex.: Supino na máquina articulada" maxLength={50} />
            <Segmented label="Músculo principal" value={grupo} onChange={setGrupo} options={GRUPOS.map((g) => ({ value: g, label: MUSCLE_LABEL[g] }))} />
            <T variant="small" muted>O músculo principal define onde as séries contam no mapa do corpo.</T>
            <Button title="Criar e adicionar" onPress={criar} disabled={!nome.trim() || !grupo} />
          </ScrollView>
        ) : (
          <>
            <TextInput
              value={busca}
              onChangeText={setBusca}
              placeholder="Buscar por nome ou músculo"
              placeholderTextColor={c.textFaint}
              style={[type.body, { color: c.text, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: radius.lg, height: 48, paddingHorizontal: space.lg }]}
            />
            <Pressable accessibilityRole="button" onPress={() => setCriando(true)} style={{ paddingVertical: space.sm }}>
              <T variant="heading" accent>+ Criar exercício que não está na lista</T>
            </Pressable>
            <ScrollView contentContainerStyle={{ gap: space.xs }} keyboardShouldPersistTaps="handled">
              {lista.map((e) => (
                <Row key={e.id} style={{ borderBottomWidth: 1, borderBottomColor: c.border }}>
                  <Pressable onPress={() => onPick(e)} style={{ flex: 1, paddingVertical: space.md }}>
                    <T variant="heading">{e.nome}</T>
                    <T variant="small" muted>{`${MUSCLE_LABEL[e.grupo]}${e.proprio ? ' · criado por você' : ''}`}</T>
                  </Pressable>
                  {e.proprio ? (
                    <Ionicons
                      name="trash-outline"
                      size={20}
                      color={c.bad}
                      accessibilityLabel="Apagar exercício criado"
                      onPress={() =>
                        Alert.alert('Apagar exercício?', `"${e.nome}" sai da sua lista. Os treinos que já usam ele continuam iguais.`, [
                          { text: 'Cancelar', style: 'cancel' },
                          { text: 'Apagar', style: 'destructive', onPress: () => onApagar(e.id) },
                        ])
                      }
                    />
                  ) : null}
                </Row>
              ))}
              {lista.length === 0 ? <T muted>Nenhum exercício com esse nome. Crie um acima.</T> : null}
            </ScrollView>
          </>
        )}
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
            const base = `${routine.nome} (cópia)`.slice(0, 12);
            let id = slug(base);
            let n = 2;
            while (routines.some((r) => r.id === id)) id = `${slug(base)}-${n++}`;
            saveRoutine(user.uid, { ...routine, id, nome: base, ordem: routines.length }).catch(() => {});
            router.replace(`/treino/${id}`);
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
        onCriar={(ex) => user && saveCustomExercise(user.uid, ex).catch(() => {})}
        onApagar={(id) => user && deleteCustomExercise(user.uid, id).catch(() => {})}
        onClose={() => setPicker(false)}
        onPick={(ex) => {
          setPicker(false);
          const exercicios = [
            ...routine.exercicios,
            {
              exerciseId: ex.id,
              nome: ex.nome,
              grupo: ex.grupo,
              seriesPrep: profile?.seriesPrepPadrao ?? 1,
              seriesValidas: profile?.seriesValidasPadrao ?? 3,
              descansoPrepSeg: profile?.descansoPrepSeg ?? DESCANSO_PREP_PADRAO,
              descansoValidaSeg: profile?.descansoValidaSeg ?? DESCANSO_VALIDA_PADRAO,
              cargaAlvoKg: 0,
              repsAlvo: profile?.repsPadrao ?? 10,
            },
          ];
          setRoutine({ ...routine, exercicios });
          setAberto(exercicios.length - 1);
        }}
      />
    </Screen>
  );
}
