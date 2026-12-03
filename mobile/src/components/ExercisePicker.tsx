import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, SectionList, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Input, Row, Segmented, T } from '@/components/ui';
import { EQUIPAMENTO_LABEL, EXERCISES, MUSCLE_LABEL } from '@/data/exercises';
import { Alert } from '@/lib/alert';
import { slug } from '@/lib/format';
import type { Equipamento, Exercise, MuscleGroup } from '@/lib/types';
import { c, radius, space, type } from '@/theme/tokens';

// Escolher exercício (biblioteca + os criados pelo usuário): busca, filtro por
// músculo e por equipamento, lista separada por músculo e criação de exercício
// novo. Usada no editor de treino e no Montar meu treino.

const GRUPOS = Object.keys(MUSCLE_LABEL) as MuscleGroup[];
const EQUIPAMENTOS = Object.keys(EQUIPAMENTO_LABEL) as Equipamento[];

type Item = Exercise & { proprio: boolean };

/** Botão-pílula dos filtros. */
function Chip({ label, ativo, onPress }: { label: string; ativo: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      onPress={onPress}
      style={{
        paddingHorizontal: 14,
        height: 34,
        borderRadius: radius.pill,
        justifyContent: 'center',
        backgroundColor: ativo ? c.text : c.surface,
        borderWidth: 1,
        borderColor: ativo ? c.text : c.border,
      }}
    >
      <T variant="small" style={{ fontWeight: '600', color: ativo ? '#FFFFFF' : c.text }}>
        {label}
      </T>
    </Pressable>
  );
}

function Chips<V extends string>({ opcoes, valor, onChange, todos }: { opcoes: { value: V; label: string }[]; valor?: V; onChange: (v?: V) => void; todos: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg }} keyboardShouldPersistTaps="handled">
      <Chip label={todos} ativo={!valor} onPress={() => onChange(undefined)} />
      {opcoes.map((o) => (
        <Chip key={o.value} label={o.label} ativo={valor === o.value} onPress={() => onChange(valor === o.value ? undefined : o.value)} />
      ))}
    </ScrollView>
  );
}

function descricao(e: Item) {
  const partes = [EQUIPAMENTO_LABEL[e.equipamento] ?? ''];
  if (e.proprio) partes.push('criado por você');
  const texto = partes.filter(Boolean).join(', ');
  return e.secundarios?.length ? `${texto}. Também ${e.secundarios.map((g) => MUSCLE_LABEL[g].toLowerCase()).join(', ')}` : texto;
}

export function ExercisePicker({
  visible,
  onClose,
  onPick,
  proprios,
  onCriar,
  onApagar,
  jaNoTreino = [],
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (e: Exercise) => void;
  proprios: Exercise[];
  onCriar: (e: Exercise) => void;
  onApagar: (id: string) => void;
  /** Ids que já estão no treino aberto (aparecem marcados). */
  jaNoTreino?: string[];
}) {
  const insets = useSafeAreaInsets();
  const [busca, setBusca] = useState('');
  const [filtroGrupo, setFiltroGrupo] = useState<MuscleGroup>();
  const [filtroEquip, setFiltroEquip] = useState<Equipamento>();
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState('');
  const [grupo, setGrupo] = useState<MuscleGroup>();
  const [equip, setEquip] = useState<Equipamento>('maquina');
  const noTreino = useMemo(() => new Set(jaNoTreino), [jaNoTreino]);

  const { secoes, total } = useMemo(() => {
    const q = slug(busca);
    const todos: Item[] = [...proprios.map((e) => ({ ...e, proprio: true })), ...EXERCISES.map((e) => ({ ...e, proprio: false }))];
    const filtrados = todos.filter(
      (e) =>
        (!filtroGrupo || e.grupo === filtroGrupo) &&
        (!filtroEquip || e.equipamento === filtroEquip) &&
        (!q || slug(e.nome).includes(q) || slug(MUSCLE_LABEL[e.grupo]).includes(q) || slug(EQUIPAMENTO_LABEL[e.equipamento] ?? '').includes(q)),
    );
    const porGrupo = GRUPOS.map((g) => ({ grupo: g, title: MUSCLE_LABEL[g], data: filtrados.filter((e) => e.grupo === g) })).filter((s) => s.data.length);
    return { secoes: porGrupo, total: filtrados.length };
  }, [busca, filtroGrupo, filtroEquip, proprios]);

  function fechar() {
    setCriando(false);
    onClose();
  }

  function abrirCriacao() {
    setNome(busca.trim());
    setGrupo(filtroGrupo);
    setEquip(filtroEquip ?? 'maquina');
    setCriando(true);
  }

  function criar() {
    if (!nome.trim() || !grupo) return;
    const ex: Exercise = { id: `meu-${slug(nome)}-${Date.now().toString(36)}`, nome: nome.trim(), grupo, equipamento: equip };
    onCriar(ex);
    setCriando(false);
    setNome('');
    setGrupo(undefined);
    onPick(ex);
  }

  function apagar(e: Item) {
    Alert.alert('Apagar exercício?', `"${e.nome}" sai da sua lista. Os treinos que já usam ele continuam iguais.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: () => onApagar(e.id) },
    ]);
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={fechar}>
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: Math.max(insets.top, space.lg) }}>
        {/* Topo */}
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: space.lg, paddingBottom: space.md }}>
          <View style={{ flex: 1 }}>
            <T variant="label" muted>
              {criando ? 'Exercício próprio' : `${total} exercícios`}
            </T>
            <T variant="title">{criando ? 'Novo exercício' : 'Escolher exercício'}</T>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={criando ? 'Voltar para a lista' : 'Fechar'}
            onPress={() => (criando ? setCriando(false) : fechar())}
            hitSlop={8}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name={criando ? 'arrow-back' : 'close'} size={22} color={c.text} />
          </Pressable>
        </Row>

        {criando ? (
          <ScrollView contentContainerStyle={{ gap: space.lg, padding: space.lg, paddingBottom: insets.bottom + space.xl }} keyboardShouldPersistTaps="handled">
            <Input label="Nome" value={nome} onChangeText={setNome} placeholder="Ex.: Supino na máquina articulada" maxLength={50} autoFocus />
            <Segmented label="Músculo principal" value={grupo} onChange={setGrupo} options={GRUPOS.map((g) => ({ value: g, label: MUSCLE_LABEL[g] }))} />
            <T variant="small" muted>
              O músculo principal define onde as séries contam no mapa do corpo.
            </T>
            <Segmented label="Equipamento" value={equip} onChange={setEquip} options={EQUIPAMENTOS.map((q) => ({ value: q, label: EQUIPAMENTO_LABEL[q] }))} />
            <Button title="Criar e adicionar" onPress={criar} disabled={!nome.trim() || !grupo} />
          </ScrollView>
        ) : (
          <>
            {/* Busca */}
            <View style={{ paddingHorizontal: space.lg, paddingBottom: space.md }}>
              <Row
                style={{
                  backgroundColor: c.surface,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: c.border,
                  height: 48,
                  paddingHorizontal: space.md,
                  gap: space.sm,
                }}
              >
                <Ionicons name="search" size={20} color={c.textFaint} />
                <TextInput
                  value={busca}
                  onChangeText={setBusca}
                  placeholder="Buscar: supino, polia, glúteo..."
                  placeholderTextColor={c.textFaint}
                  autoCorrect={false}
                  returnKeyType="search"
                  style={[type.body, { flex: 1, color: c.text, height: '100%', outlineStyle: 'none' } as object]}
                  accessibilityLabel="Buscar exercício"
                />
                {busca ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Limpar busca" onPress={() => setBusca('')} style={{ width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="close-circle" size={20} color={c.textFaint} />
                  </Pressable>
                ) : null}
              </Row>
            </View>

            {/* Filtros */}
            <View style={{ gap: space.sm, paddingBottom: space.sm }}>
              <Chips todos="Todos os músculos" valor={filtroGrupo} onChange={setFiltroGrupo} opcoes={GRUPOS.map((g) => ({ value: g, label: MUSCLE_LABEL[g] }))} />
              <Chips todos="Qualquer equipamento" valor={filtroEquip} onChange={setFiltroEquip} opcoes={EQUIPAMENTOS.map((q) => ({ value: q, label: EQUIPAMENTO_LABEL[q] }))} />
            </View>

            <SectionList
              sections={secoes}
              keyExtractor={(e) => e.id}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              stickySectionHeadersEnabled
              initialNumToRender={20}
              contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: insets.bottom + space.xl }}
              ListHeaderComponent={
                <Pressable
                  accessibilityRole="button"
                  onPress={abrirCriacao}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, marginTop: space.xs }}
                >
                  <View style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="add" size={20} color={c.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T variant="heading" accent>
                      {busca.trim() ? `Criar "${busca.trim()}"` : 'Criar exercício'}
                    </T>
                    <T variant="small" muted>
                      Para o que não estiver na lista
                    </T>
                  </View>
                </Pressable>
              }
              renderSectionHeader={({ section }) => (
                <View style={{ backgroundColor: c.bg, paddingTop: space.lg, paddingBottom: space.sm }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T variant="label" muted>{section.title}</T>
                    <T variant="small" faint>{`${section.data.length} ${section.data.length === 1 ? 'exercício' : 'exercícios'}`}</T>
                  </Row>
                </View>
              )}
              renderItem={({ item, index, section }) => {
                const ja = noTreino.has(item.id);
                const primeiro = index === 0;
                const ultimo = index === section.data.length - 1;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${item.nome}${ja ? ', já está no treino' : ''}`}
                    onPress={() => onPick(item)}
                    onLongPress={item.proprio ? () => apagar(item) : undefined}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: space.md,
                      paddingVertical: 14,
                      paddingHorizontal: space.lg,
                      backgroundColor: pressed ? c.surfaceAlt : c.surface,
                      borderTopLeftRadius: primeiro ? radius.lg : 0,
                      borderTopRightRadius: primeiro ? radius.lg : 0,
                      borderBottomLeftRadius: ultimo ? radius.lg : 0,
                      borderBottomRightRadius: ultimo ? radius.lg : 0,
                      borderBottomWidth: ultimo ? 0 : 1,
                      borderBottomColor: c.border,
                    })}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <T variant="heading" numberOfLines={2}>
                        {item.nome}
                      </T>
                      <T variant="small" muted numberOfLines={1}>
                        {ja ? 'Já está no treino' : descricao(item)}
                      </T>
                    </View>
                    {item.proprio ? (
                      <Pressable accessibilityRole="button" accessibilityLabel="Apagar exercício criado" onPress={() => apagar(item)} hitSlop={8}>
                        <Ionicons name="trash-outline" size={20} color={c.textFaint} />
                      </Pressable>
                    ) : null}
                    <View
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: ja ? c.surfaceAlt : c.accentSoft,
                      }}
                    >
                      <Ionicons name={ja ? 'checkmark' : 'add'} size={20} color={ja ? c.textMuted : c.accent} />
                    </View>
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxl }}>
                  <Ionicons name="search-outline" size={36} color={c.textFaint} />
                  <T muted center>
                    Nenhum exercício com esse filtro.
                  </T>
                  <Button small title={busca.trim() ? `Criar "${busca.trim()}"` : 'Criar exercício'} onPress={abrirCriacao} />
                </View>
              }
            />
          </>
        )}
      </View>
    </Modal>
  );
}
