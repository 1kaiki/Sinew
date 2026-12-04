import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Divider, Grupo, Linha, Metric, Row, Screen, Stage, T } from '@/components/ui';
import { Alert } from '@/lib/alert';
import { useAuth } from '@/lib/auth';
import { saveProfilePhoto, useBodyMetrics, useDevices, useDietPlan, useSessions } from '@/lib/db';
import { ageFrom } from '@/lib/diet';
import { diaRelativo, tempoDesde } from '@/lib/format';
import { escolherFotoDePerfil } from '@/lib/foto';
import { weekStreak } from '@/lib/stats';
import { c, space } from '@/theme/tokens';

// Perfil (docs/telas/12-Perfil.png).

const OBJETIVO = { hipertrofia: 'Hipertrofia', forca: 'Força', emagrecimento: 'Emagrecer', condicionamento: 'Condicionamento' };
const NIVEL = { iniciante: 'iniciante', intermediario: 'intermediário', avancado: 'avançado' };

export default function Perfil() {
  const { user, profile, logout } = useAuth();
  const dieta = useDietPlan(user?.uid);
  const { items: sessions } = useSessions(user?.uid, 120);
  const { items: medidas } = useBodyMetrics(user?.uid);
  const { items: devices } = useDevices(user?.uid);
  const relogio = devices[0];
  const peso = medidas[0]?.pesoKg ?? profile?.pesoKg;
  const nome = profile?.nome ?? 'Você';
  const [trocandoFoto, setTrocandoFoto] = useState(false);

  async function trocarFoto() {
    if (!user || trocandoFoto) return;
    setTrocandoFoto(true);
    try {
      const foto = await escolherFotoDePerfil();
      if (foto) await saveProfilePhoto(user.uid, foto);
    } catch (e) {
      Alert.alert('Não deu pra trocar a foto', String((e as Error).message ?? e));
    } finally {
      setTrocandoFoto(false);
    }
  }

  function removerFoto() {
    if (!user) return;
    Alert.alert('Remover foto?', 'Volta a aparecer a inicial do seu nome.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => saveProfilePhoto(user.uid, null).catch(() => {}) },
    ]);
  }

  return (
    <Screen>
      <Stage style={{ padding: space.xl, marginTop: space.lg, gap: space.lg }}>
        <Row style={{ gap: space.lg }}>
          <Avatar nome={nome} foto={profile?.foto} tamanho={72} cheio editavel onPress={trocarFoto} />
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="title" tone="stage">{nome}</T>
            {profile ? (
              <T tone="stageMuted" style={{ fontSize: 16 }}>{`${OBJETIVO[profile.objetivo]}, ${NIVEL[profile.nivel]}, ${profile.diasPorSemana} treinos por semana`}</T>
            ) : null}
            {trocandoFoto ? (
              <T variant="small" tone="stageMuted">Salvando foto…</T>
            ) : profile?.foto ? (
              <Pressable accessibilityRole="button" onPress={removerFoto} hitSlop={6}>
                <T variant="small" style={{ color: '#8FA6FF', fontWeight: '600' }}>Remover foto</T>
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" onPress={trocarFoto} hitSlop={6}>
                <T variant="small" style={{ color: '#8FA6FF', fontWeight: '600' }}>Adicionar foto</T>
              </Pressable>
            )}
          </View>
        </Row>
        <Divider dark />
        {profile ? (
          <Row style={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <Metric stage value={String(ageFrom(profile.nascimento))} label="anos" />
            <Metric stage value={String(profile.alturaCm)} label="cm" />
            <Metric stage value={String(peso).replace('.', ',')} label="kg" />
            <Metric stage value={String(weekStreak(sessions))} label={'semanas\nseguidas'} />
          </Row>
        ) : null}
      </Stage>

      <Grupo>
        <Linha
          icon="nutrition-outline"
          titulo="Dieta"
          sub={dieta ? `${dieta.caloriasMeta.toLocaleString('pt-BR')} kcal e ${dieta.proteinaG} g de proteína por dia` : 'Calcule sua meta de calorias e macros'}
          onPress={() => router.push('/perfil/dieta')}
        />
        <Linha
          icon="analytics-outline"
          titulo="Peso e medidas"
          sub={medidas[0] ? `${String(medidas[0].pesoKg).replace('.', ',')} kg, registrado ${diaRelativo(medidas[0].data)}` : 'Registre seu peso'}
          onPress={() => router.push('/perfil/medidas')}
        />
        <Linha
          icon="watch-outline"
          titulo="Relógio"
          sub={relogio ? `Pareado, ${relogio.ultimoSync ? `sincronizado ${tempoDesde(relogio.ultimoSync)}` : 'ainda sem sincronizar'}` : 'Parear seu smartwatch'}
          onPress={() => router.push('/relogio')}
        />
      </Grupo>

      <Grupo>
        <Linha icon="options-outline" titulo="Ajustes" sub="Seus dados, objetivo e séries padrão" onPress={() => router.push('/ajustes')} />
        <Linha icon="lock-closed-outline" titulo="Conta e privacidade" sub="E-mail, senha, exportar ou apagar dados" onPress={() => router.push('/conta')} />
      </Grupo>

      <Grupo>
        <Linha icon="log-out-outline" cor={c.bad} titulo="Sair da conta" sub={user?.email ?? undefined} onPress={logout} />
      </Grupo>
    </Screen>
  );
}
