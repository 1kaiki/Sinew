import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { ANTHROPIC_API_KEY, text } from './ai';
import { computeDiet } from './diet';
import type { DietPlan } from './types';

const SYSTEM = `Você é o assistente de alimentação do app Forja. Português do Brasil, direto e prático.
- Monte sugestões de refeições com comida comum no Brasil, fácil de achar e barata.
- Respeite a meta de calorias e macros que vier no pedido (somatório do dia perto da meta, proteína principalmente).
- Respeite as restrições do usuário.
- Formato: uma linha por refeição, com quantidades aproximadas e as kcal estimadas. No fim, 2 dicas curtas.
- Não faça diagnóstico, não fale de remédios ou suplementos além de whey e creatina, e não prometa resultados.`;

export const dietSuggest = onCall({ secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 120 }, async (req) => {
  if (!req.auth?.uid) throw new HttpsError('unauthenticated', 'Faça login.');
  const p = req.data?.plan as DietPlan | undefined;
  if (!p) throw new HttpsError('invalid-argument', 'Plano ausente.');

  // As metas são recalculadas aqui; o cliente não decide as calorias.
  const plan = computeDiet({
    sexo: p.sexo,
    idade: Number(p.idade),
    alturaCm: Number(p.alturaCm),
    pesoKg: Number(p.pesoKg),
    pesoMetaKg: Number(p.pesoMetaKg),
    objetivo: p.objetivo,
    atividade: p.atividade,
    refeicoesPorDia: Number(p.refeicoesPorDia),
    restricoes: String(p.restricoes ?? '').slice(0, 300),
  });

  const sugestoes = await text({
    system: SYSTEM,
    prompt: `Meta diária: ${plan.caloriasMeta} kcal, ${plan.proteinaG} g de proteína, ${plan.carboG} g de carboidrato, ${plan.gorduraG} g de gordura.
Refeições por dia: ${plan.refeicoesPorDia}.
Objetivo: ${plan.objetivo} (peso atual ${plan.pesoKg} kg, meta ${plan.pesoMetaKg} kg).
Restrições: ${plan.restricoes || 'nenhuma'}.
Monte um dia de exemplo.`,
  });
  return { sugestoes };
});
