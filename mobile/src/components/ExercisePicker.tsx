import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Alert } from '@/lib/alert';

import { Button, Input, Row, Segmented, T } from '@/components/ui';
import { EXERCISES, MUSCLE_LABEL } from '@/data/exercises';
import { slug } from '@/lib/format';
import type { Exercise, MuscleGroup } from '@/lib/types';
import { c, radius, space, type } from '@/theme/tokens';

// Lista de exercícios (biblioteca + os criados pelo usuário), com busca e
// criação de exercício novo. Usada no editor e no Montar meu treino.

const GRUPOS = Object.keys(MUSCLE_LABEL) as MuscleGroup[];

export function ExercisePicker({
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

