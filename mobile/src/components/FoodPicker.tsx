import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';

import { Button, Row, T } from '@/components/ui';
import { CATEGORIAS, searchFoods, type Food } from '@/data/taco';
import { foodMacros } from '@/lib/diet';
import { c, radius, space, type } from '@/theme/tokens';

// Busca na TACO inteira (591 alimentos com energia analisada) e escolhe a quantidade.
// As calorias aparecem já calculadas antes de adicionar.

const CHIPS = [50, 100, 150, 200, 300];
const fmt = (n: number) => n.toLocaleString('pt-BR');

export function FoodPicker({
  visible,
  titulo,
  onClose,
  onAdd,
}: {
  visible: boolean;
  titulo: string;
  onClose: () => void;
  onAdd: (f: Food, gramas: number) => void;
}) {
  const [busca, setBusca] = useState('');
  const [escolhido, setEscolhido] = useState<Food | null>(null);
  const [gramas, setGramas] = useState('100');
  const lista = useMemo(() => searchFoods(busca), [busca]);
  const g = Number(gramas.replace(',', '.'));
  const ok = g > 0 && g <= 2000;
  const m = escolhido && ok ? foodMacros(escolhido, g) : null;

  function fechar() {
    setEscolhido(null);
    setBusca('');
    setGramas('100');
    onClose();
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={fechar}>
      <View style={{ flex: 1, backgroundColor: c.bg, padding: space.lg, gap: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <T variant="small" muted>{titulo}</T>
            <T variant="title" style={{ fontSize: 26 }}>{escolhido ? 'Quanto?' : 'Adicionar alimento'}</T>
          </View>
          <Button variant="ghost" small title={escolhido ? 'Voltar' : 'Fechar'} onPress={() => (escolhido ? setEscolhido(null) : fechar())} />
        </Row>

        {escolhido ? (
          <View style={{ gap: space.lg }}>
            <View style={{ gap: 2 }}>
              <T variant="heading" style={{ fontSize: 20 }}>{escolhido.nome}</T>
              <T muted variant="small">{`${CATEGORIAS[escolhido.cat]}. Em 100 g: ${fmt(escolhido.kcal)} kcal e ${escolhido.proteinaG} g de proteína.`}</T>
            </View>
            <Row style={{ flexWrap: 'wrap', gap: space.sm }}>
              {CHIPS.map((v) => (
                <Pressable
                  key={v}
                  onPress={() => setGramas(String(v))}
                  style={{ paddingHorizontal: space.lg, height: 44, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: g === v ? c.accent : c.surface, borderWidth: 1, borderColor: g === v ? c.accent : c.border }}
                >
                  <T variant="heading" style={{ color: g === v ? c.onAccent : c.text }}>{`${v} g`}</T>
                </Pressable>
              ))}
            </Row>
            <TextInput
              value={gramas}
              onChangeText={setGramas}
              keyboardType="decimal-pad"
              accessibilityLabel="Gramas"
              style={[type.display, { fontSize: 44, color: c.text, backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, paddingHorizontal: space.lg, height: 80 }]}
            />
            {m ? (
              <Row style={{ justifyContent: 'space-between' }}>
                <T variant="big">{`${fmt(m.kcal)} kcal`}</T>
                <T muted variant="small" style={{ flex: 1, textAlign: 'right' }}>{`${m.proteinaG} g proteína, ${m.carboG} g carbo, ${m.gorduraG} g gordura`}</T>
              </Row>
            ) : null}
            <Button
              title="Adicionar"
              disabled={!ok}
              onPress={() => {
                onAdd(escolhido, Math.round(g));
                fechar();
              }}
            />
            <T variant="small" faint>Valores da Tabela Brasileira de Composição de Alimentos (TACO, Unicamp).</T>
          </View>
        ) : (
          <>
            <TextInput
              value={busca}
              onChangeText={setBusca}
              autoFocus
              placeholder="Ex.: frango grelhado, banana, arroz"
              placeholderTextColor={c.textFaint}
              style={[type.body, { fontSize: 17, color: c.text, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: radius.lg, height: 52, paddingHorizontal: space.lg }]}
            />
            {!busca ? <T variant="small" muted>Mais usados</T> : null}
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: space.xxl }}>
              {lista.map((f) => (
                <Pressable key={f.tacoId} onPress={() => setEscolhido(f)} style={({ pressed }) => ({ paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: c.border, opacity: pressed ? 0.6 : 1 })}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T style={{ flex: 1, fontSize: 16 }}>{f.nome}</T>
                    <T muted variant="small">{`${fmt(f.kcal)} kcal/100 g`}</T>
                  </Row>
                </Pressable>
              ))}
              {lista.length === 0 ? <T muted>Nada com esse nome na TACO. Tente outra palavra (ex.: "carne" em vez de "bife").</T> : null}
            </ScrollView>
          </>
        )}
      </View>
    </Modal>
  );
}
