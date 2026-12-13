import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState, type ComponentProps } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, IconeBotao, Row, T } from '@/components/ui';
import { CATEGORIAS, type Food } from '@/data/taco';
import { buscarAlimentos, textoPorcao, type Alimento } from '@/lib/alimentos';
import { foodMacros } from '@/lib/diet';
import { c, radius, space, type } from '@/theme/tokens';

// Adicionar alimento ao diário. Duas etapas:
// 1. Busca na TACO e na tabela do IBGE dos alimentos consumidos no Brasil
//    (lib/alimentos.ts, uns 2.000 itens), com filtro por categoria. Cada linha mostra as calorias de 100 g.
// 2. Quantidade: por medida caseira (1 ovo, 2 pães, 1 fatia; tabela de medidas
//    do IBGE) ou em gramas, com as calorias e macros já calculados
//    (foodMacros) antes de adicionar.

const ATALHOS_G = [50, 100, 150, 200, 300];
const ATALHOS_QTD = [0.5, 1, 2, 3, 4];
const ATALHOS_ML = [200, 300, 350, 500, 1000];
const fmt = (n: number) => n.toLocaleString('pt-BR');
const fmtG = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
/** Mesmas cores das barras de macros da Dieta. */
const COR = { proteina: c.accent, carbo: '#8FA6FF', gordura: '#F5B54A' };

type Icone = ComponentProps<typeof Ionicons>['name'];
const ICONE: Record<number, Icone> = {
  1: 'basket-outline',
  2: 'leaf-outline',
  3: 'nutrition-outline',
  4: 'color-fill-outline',
  5: 'fish-outline',
  6: 'restaurant-outline',
  7: 'cafe-outline',
  8: 'wine-outline',
  9: 'egg-outline',
  10: 'ice-cream-outline',
  11: 'flask-outline',
  12: 'cube-outline',
  13: 'pizza-outline',
  14: 'ellipse-outline',
  15: 'ellipse-outline',
};

/** "Frango, peito, sem pele, grelhado" vira "Frango" + "peito, sem pele, grelhado". */
function partes(nome: string) {
  const i = nome.indexOf(',');
  return i < 0 ? { titulo: nome, detalhe: '' } : { titulo: nome.slice(0, i), detalhe: nome.slice(i + 1).trim() };
}

function Selo({ cat, tamanho = 44 }: { cat: number; tamanho?: number }) {
  return (
    <View style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={ICONE[cat] ?? 'restaurant-outline'} size={tamanho * 0.48} color={c.accentText} />
    </View>
  );
}

function Chip({ label, ativo, onPress, compacto }: { label: string; ativo: boolean; onPress: () => void; compacto?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      onPress={onPress}
      style={({ pressed }) => ({
        height: 40,
        paddingHorizontal: compacto ? space.md : space.lg,
        borderRadius: radius.pill,
        justifyContent: 'center',
        backgroundColor: ativo ? c.text : c.surface,
        borderWidth: 1,
        borderColor: ativo ? c.text : c.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <T variant="small" style={{ fontWeight: '600', color: ativo ? c.surface : c.text }}>{label}</T>
    </Pressable>
  );
}

/** Uma barra de macro: quanto da energia do alimento vem dela. */
function Macro({ nome, g, kcalPorG, total, cor }: { nome: string; g: number; kcalPorG: number; total: number; cor: string }) {
  const pct = total > 0 ? Math.min(1, (g * kcalPorG) / total) : 0;
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <T variant="big" style={{ fontSize: 20 }}>{`${fmt(g)} g`}</T>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
        <View style={{ width: `${pct * 100}%`, height: 6, borderRadius: 3, backgroundColor: cor }} />
      </View>
      <T variant="small" muted>{nome}</T>
    </View>
  );
}

export function FoodPicker({
  visible,
  titulo,
  faltaKcal,
  onClose,
  onAdd,
}: {
  visible: boolean;
  /** Nome da refeição (ex.: "Café da manhã"). */
  titulo: string;
  /** Quanto falta para a meta do dia, para mostrar como fica depois de adicionar. */
  faltaKcal?: number;
  onClose: () => void;
  /** porcao: como foi anotado, quando foi por medida (ex.: "2 unidades"). */
  onAdd: (f: Food, gramas: number, porcao?: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [busca, setBusca] = useState('');
  const [cat, setCat] = useState<number>();
  const [escolhido, setEscolhido] = useState<Alimento | null>(null);
  /** Índice da medida escolhida em escolhido.medidas; -1 = gramas. */
  const [medida, setMedida] = useState(-1);
  const [valor, setValor] = useState('100');

  const lista = useMemo(() => buscarAlimentos(busca, { cat, max: 80 }), [busca, cat]);
  const categorias = useMemo(() => Object.entries(CATEGORIAS).map(([k, v]) => ({ id: Number(k), nome: v })), []);

  const med = escolhido && medida >= 0 ? escolhido.medidas[medida] : undefined;
  const qtd = Number(valor.replace(',', '.'));
  const g = med ? Math.round(qtd * med.gramas) : qtd;
  const ok = qtd > 0 && g > 0 && g <= 3000;
  const m = escolhido && ok ? foodMacros(escolhido, g) : null;
  const porcao = med && ok ? textoPorcao(qtd, med) : undefined;

  function escolher(f: Alimento) {
    setEscolhido(f);
    // Começa pela primeira medida (1 unidade, 1 fatia...) quando o alimento tem.
    setMedida(f.medidas.length ? 0 : -1);
    setValor(f.medidas.length ? '1' : '100');
  }

  function trocarMedida(i: number) {
    setMedida(i);
    setValor(i >= 0 ? '1' : String(med ? Math.round(qtd * med.gramas) || 100 : g || 100));
  }

  function fechar() {
    setEscolhido(null);
    setBusca('');
    setCat(undefined);
    setMedida(-1);
    setValor('100');
    onClose();
  }

  function somar(sinal: 1 | -1) {
    if (med) {
      // Meia em meia medida: ½, 1, 1,5, 2...
      const novo = Math.max(0.5, Math.round(((qtd || 0) + sinal * 0.5) * 2) / 2);
      setValor(String(novo).replace('.', ','));
    } else {
      const atual = ok ? g : 0;
      setValor(String(Math.max(5, Math.round((atual + sinal * 10) / 5) * 5)));
    }
  }

  const nome = escolhido ? partes(escolhido.nome) : null;
  /** Bebida em ml, comida em g (1 ml = 1 g para bebida, REGRA DO APP). */
  const u = escolhido?.liquido ? 'ml' : 'g';
  const atalhos = escolhido?.liquido ? ATALHOS_ML : ATALHOS_G;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={fechar}>
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: Math.max(insets.top, space.lg) }}>
        {/* Topo */}
        <Row style={{ paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.sm }}>
          {escolhido ? (
            <View style={{ marginLeft: -10 }}>
              <IconeBotao icon="chevron-back" label="Voltar para a busca" cor={c.text} tamanho={26} onPress={() => setEscolhido(null)} />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <T variant="small" muted>{titulo}</T>
            <T variant="title" style={{ fontSize: 26 }}>{escolhido ? (escolhido.liquido ? 'Quanto você bebeu?' : 'Quanto você comeu?') : 'Adicionar alimento'}</T>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            onPress={fechar}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="close" size={22} color={c.text} />
          </Pressable>
        </Row>

        {escolhido && nome ? (
          <>
            <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.lg, paddingBottom: space.xl }} keyboardShouldPersistTaps="handled">
              {/* Alimento */}
              <Row style={{ gap: space.md }}>
                <Selo cat={escolhido.cat} tamanho={52} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="big">{nome.titulo}</T>
                  {nome.detalhe ? <T muted>{nome.detalhe}</T> : null}
                </View>
              </Row>

              {/* Como medir */}
              {escolhido.medidas.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.lg }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg }}>
                  {[...escolhido.medidas.map((x, i) => ({ i, nome: x.nome, sub: `${fmtG(x.gramas)} ${u}` })), { i: -1, nome: escolhido.liquido ? 'mililitros' : 'gramas', sub: escolhido.liquido ? 'digitar' : 'na balança' }].map((x) => {
                    const ativo = medida === x.i;
                    return (
                      <Pressable
                        key={x.i}
                        accessibilityRole="button"
                        accessibilityState={{ selected: ativo }}
                        onPress={() => trocarMedida(x.i)}
                        style={({ pressed }) => ({
                          minHeight: 56,
                          paddingHorizontal: space.lg,
                          paddingVertical: space.sm,
                          borderRadius: radius.lg,
                          justifyContent: 'center',
                          backgroundColor: ativo ? c.accent : c.surface,
                          borderWidth: 1,
                          borderColor: ativo ? c.accent : c.border,
                          opacity: pressed ? 0.7 : 1,
                        })}
                      >
                        <T variant="heading" style={{ fontSize: 15, color: ativo ? c.onAccent : c.text }}>{x.nome}</T>
                        <T variant="small" style={{ color: ativo ? '#DCE4FF' : c.textMuted }}>{x.sub}</T>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}

              {/* Quantidade */}
              <View style={{ backgroundColor: c.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: c.border, padding: space.lg, gap: space.lg }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={med ? 'Meia medida a menos' : `Menos 10 ${u}`}
                    onPress={() => somar(-1)}
                    style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
                  >
                    <Ionicons name="remove" size={26} color={c.text} />
                  </Pressable>
                  <View style={{ flex: 1, alignItems: 'center' }}>
                    <Row style={{ gap: 4, alignItems: 'baseline' }}>
                      <TextInput
                        value={valor}
                        onChangeText={(t) => setValor(t.replace(/[^0-9,.]/g, '').slice(0, 5))}
                        keyboardType="decimal-pad"
                        selectTextOnFocus
                        accessibilityLabel={med ? `Quantidade de ${med.plural}` : escolhido.liquido ? 'Mililitros' : 'Gramas'}
                        style={[type.hero, { fontSize: 56, lineHeight: 64, color: c.text, textAlign: 'center', width: Math.max(1, valor.length) * 34 + 6, padding: 0 }]}
                      />
                      {med ? null : <T variant="big" muted>{u}</T>}
                    </Row>
                    <T muted center>{med ? `${qtd > 1 ? med.plural : med.nome}${ok ? `, ${fmtG(g)} ${u}` : ''}` : escolhido.liquido ? 'mililitros' : 'gramas'}</T>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={med ? 'Meia medida a mais' : `Mais 10 ${u}`}
                    onPress={() => somar(1)}
                    style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
                  >
                    <Ionicons name="add" size={26} color={c.text} />
                  </Pressable>
                </Row>
                <Row style={{ gap: 6, justifyContent: 'space-between' }}>
                  {(med ? ATALHOS_QTD : atalhos).map((v) => (
                    <Chip
                      key={v}
                      compacto
                      label={med ? (v === 0.5 ? '½' : String(v)) : `${v} ${u}`}
                      ativo={med ? qtd === v : g === v}
                      onPress={() => setValor(String(v).replace('.', ','))}
                    />
                  ))}
                </Row>
              </View>

              {/* Resultado */}
              {m ? (
                <View style={{ backgroundColor: c.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: c.border, padding: space.lg, gap: space.lg }}>
                  <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
                    <View>
                      <T variant="display" style={{ fontSize: 40 }}>{fmt(m.kcal)}</T>
                      <T muted>kcal nessa quantidade</T>
                    </View>
                    {faltaKcal !== undefined ? (
                      <View style={{ alignItems: 'flex-end', maxWidth: 150 }}>
                        <T variant="heading" style={{ color: faltaKcal - m.kcal >= 0 ? c.text : c.bad }}>{fmt(Math.abs(Math.round(faltaKcal - m.kcal)))}</T>
                        <T variant="small" muted style={{ textAlign: 'right' }}>{faltaKcal - m.kcal >= 0 ? 'kcal ainda faltam hoje' : 'kcal acima da meta de hoje'}</T>
                      </View>
                    ) : null}
                  </Row>
                  <Row style={{ gap: space.lg, alignItems: 'flex-start' }}>
                    <Macro nome="Proteína" g={m.proteinaG} kcalPorG={4} total={m.kcal} cor={COR.proteina} />
                    <Macro nome="Carboidrato" g={m.carboG} kcalPorG={4} total={m.kcal} cor={COR.carbo} />
                    <Macro nome="Gordura" g={m.gorduraG} kcalPorG={9} total={m.kcal} cor={COR.gordura} />
                  </Row>
                </View>
              ) : (
                <T muted center>{med ? `Digite quantas você ${escolhido.liquido ? 'bebeu' : 'comeu'}.` : `Digite uma quantidade entre 1 e 3.000 ${u}.`}</T>
              )}

              <T variant="small" faint center>{`Em 100 ${u}: ${fmt(escolhido.kcal)} kcal. ${escolhido.fonte === 'rotulo' ? 'Valores do rótulo do fabricante; podem mudar com o sabor e o lote.' : `Valores ${escolhido.fonte === 'ibge' ? 'da tabela do IBGE dos alimentos consumidos no Brasil (POF 2008-2009)' : 'da Tabela Brasileira de Composição de Alimentos (TACO, Unicamp)'}.`}`}</T>
            </ScrollView>

            <View style={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: Math.max(insets.bottom, space.lg), borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.bg }}>
              <Button
                title={m ? `Adicionar ${porcao ?? `${fmt(Math.round(g))} ${u}`}` : 'Adicionar'}
                disabled={!ok}
                onPress={() => {
                  onAdd(escolhido, Math.round(g), porcao);
                  fechar();
                }}
              />
            </View>
          </>
        ) : (
          <>
            {/* Busca */}
            <View style={{ paddingHorizontal: space.lg, paddingBottom: space.md }}>
              <Row style={{ backgroundColor: c.surface, borderRadius: radius.pill, borderWidth: 1, borderColor: c.border, paddingLeft: space.lg, paddingRight: 4, height: 52, gap: space.sm }}>
                <Ionicons name="search" size={20} color={c.textMuted} />
                <TextInput
                  value={busca}
                  onChangeText={setBusca}
                  autoFocus
                  placeholder="Frango, banana, arroz…"
                  placeholderTextColor={c.textFaint}
                  accessibilityLabel="Buscar alimento"
                  style={[type.body, { flex: 1, fontSize: 17, color: c.text, height: 50, minWidth: 0 }]}
                />
                {busca ? <IconeBotao icon="close-circle" label="Limpar busca" cor={c.textFaint} onPress={() => setBusca('')} /> : null}
              </Row>
            </View>

            {/* Categorias */}
            <View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.md }} keyboardShouldPersistTaps="handled">
                <Chip label="Todos" ativo={!cat} onPress={() => setCat(undefined)} />
                {categorias.map((k) => (
                  <Chip key={k.id} label={k.nome} ativo={cat === k.id} onPress={() => setCat(cat === k.id ? undefined : k.id)} />
                ))}
              </ScrollView>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: insets.bottom + space.xxl, gap: space.sm }}>
              <T variant="label" muted style={{ marginBottom: 2 }}>
                {busca.trim() ? `${lista.length} ${lista.length === 1 ? 'resultado' : 'resultados'}` : cat ? CATEGORIAS[cat] : 'Mais comuns'}
              </T>
              {lista.length ? (
                <View style={{ backgroundColor: c.surface, borderRadius: radius.card, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>
                  {lista.map((f, k) => {
                    const p = partes(f.nome);
                    return (
                      <Pressable
                        key={f.tacoId}
                        accessibilityRole="button"
                        accessibilityLabel={f.nome}
                        onPress={() => escolher(f)}
                        style={({ pressed }) => ({
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: space.md,
                          paddingHorizontal: space.md,
                          paddingVertical: space.md,
                          borderTopWidth: k === 0 ? 0 : 1,
                          borderTopColor: c.border,
                          backgroundColor: pressed ? c.surfaceAlt : 'transparent',
                        })}
                      >
                        <Selo cat={f.cat} />
                        <View style={{ flex: 1, gap: 1 }}>
                          <T variant="heading" numberOfLines={1}>{p.titulo}</T>
                          {p.detalhe ? <T variant="small" muted numberOfLines={1}>{p.detalhe}</T> : null}
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <T variant="heading">{`${fmt(Math.round(f.medidas[0] ? (f.kcal * f.medidas[0].gramas) / 100 : f.kcal))} kcal`}</T>
                          <T variant="small" faint>{f.medidas[0] ? `por ${f.medidas[0].nome}` : 'em 100 g'}</T>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <View style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xxl }}>
                  <Ionicons name="search" size={32} color={c.textFaint} />
                  <T variant="heading" center>Nada com esse nome</T>
                  <T muted center>Tente uma palavra mais geral, como "pão" ou "frango".</T>
                </View>
              )}
            </ScrollView>
          </>
        )}
      </View>
    </Modal>
  );
}
