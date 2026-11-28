import { router } from 'expo-router';

import { Button, Card, Header, Row, Screen, Stat, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useDietPlan } from '@/lib/db';
import { ageFrom } from '@/lib/diet';
import { formatKg } from '@/lib/format';
import { space } from '@/theme/tokens';

const OBJETIVO = { hipertrofia: 'Hipertrofia', forca: 'Força', emagrecimento: 'Emagrecer', condicionamento: 'Condicionamento' };

export default function Perfil() {
  const { user, profile, logout } = useAuth();
  const dieta = useDietPlan(user?.uid);

  return (
    <Screen>
      <Header title={profile?.nome ?? 'Perfil'} subtitle={user?.email ?? ''} />

      {profile ? (
        <Card>
          <Row>
            <Stat value={`${ageFrom(profile.nascimento)}`} label="anos" />
            <Stat value={`${profile.alturaCm} cm`} label="altura" />
            <Stat value={formatKg(profile.pesoKg)} label="peso" />
          </Row>
          <T variant="small" muted>{`Objetivo: ${OBJETIVO[profile.objetivo]} · ${profile.diasPorSemana} dias por semana`}</T>
        </Card>
      ) : null}

      <Card onPress={() => router.push('/dieta')}>
        <T variant="label" accent>Dieta</T>
        {dieta ? (
          <>
            <T variant="title">{`${dieta.caloriasMeta} kcal/dia`}</T>
            <T muted>{`${dieta.proteinaG} g proteína · ${dieta.carboG} g carbo · ${dieta.gorduraG} g gordura`}</T>
          </>
        ) : (
          <T muted>Calcule sua meta de calorias e macros e receba sugestões de refeições.</T>
        )}
      </Card>

      <Card onPress={() => router.push('/relogio')}>
        <T variant="label" muted>Relógio</T>
        <T variant="heading">Parear Amazfit</T>
        <T variant="small" muted>Gere um código e digite no app Zepp para o relógio sincronizar seus treinos.</T>
      </Card>

      <Card onPress={() => router.push('/medidas')}>
        <T variant="label" muted>Corpo</T>
        <T variant="heading">Peso e medidas</T>
      </Card>

      <Card onPress={() => router.push('/evidencias')}>
        <T variant="label" muted>Ciência</T>
        <T variant="heading">Como o Forja decide</T>
        <T variant="small" muted>As fontes científicas por trás de cada número e de cada resposta do coach.</T>
      </Card>

      <Button variant="danger" title="Sair" onPress={logout} style={{ marginTop: space.lg }} />
    </Screen>
  );
}
