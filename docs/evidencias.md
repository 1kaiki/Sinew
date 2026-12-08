# Sinew: base de evidências

Todo número que o app calcula e toda resposta da IA se apoiam nas fontes abaixo. A fonte de verdade é `functions/src/data/evidence.ts` (cópia em `mobile/src/data/evidence.ts`); este arquivo é o resumo para leitura. No app, a tela **Perfil → Como o Sinew decide** mostra a mesma lista.

## O que o app calcula e de onde vem

| Valor no app | Regra | Fonte |
| --- | --- | --- |
| Faixa de séries por músculo | 10 a 20 séries válidas por semana | schoenfeld2017-volume, bazvalle2022-volume |
| Série de músculo secundário | Conta 0,5 série | pelland2026-volume |
| Série válida | Série levada perto da falha; só ela conta no volume | robinson2024-falha, bazvalle2022-volume |
| Descanso padrão da série válida | 2 min (evita 60 s ou menos) | singer2024-descanso |
| Sugestão de aumentar carga | Quando as séries válidas passam 2+ reps do alvo | acsm2009-progressao |
| 1RM estimado | Epley, só com até 10 repetições | mayhew2008-1rm |
| Metabolismo basal | Mifflin-St Jeor | frankenfield2005-tmb |
| Gasto total | Basal × PAL 1,53 / 1,76 / 2,25 | fao2004-energia |
| Déficit (perder) | Para perder 0,7% do peso por semana | garthe2011-perda, helms2014-dieta |
| Superávit (ganhar) | +10% do gasto; ganho esperado 0,25–0,5%/semana | iraki2019-ganho |
| Proteína | 1,6 g/kg (manter/ganhar); 2,2 g/kg (perder) | morton2018-proteina, jager2017-issn-proteina, helms2014-dieta |
| Gordura | 25% das calorias | helms2014-dieta |
| Piso de calorias | 1200 kcal (mulheres) / 1500 kcal (homens) | aha2013-minimo |
| Calorias dos alimentos | Tabela TACO e, no diário, a tabela do IBGE dos alimentos consumidos no Brasil, calculadas pelo app | taco2011, ibge2011-composicao |
| Bebidas fora das tabelas (guaraná zero, energético sem açúcar) | Valores do rótulo, com aviso na tela | rotulos-bebidas |
| Produtos de marca no diário (chocolates, biscoitos, iogurtes...) | Valores do rótulo da Open Food Facts, com aviso na tela; tabelas oficiais primeiro na busca | rotulos-off |
| Medidas caseiras do diário | Peso de 1 unidade, 1 fatia, 1 colher etc. pela tabela de medidas do IBGE | ibge2011-medidas |
| Meta de água | 2,0 L (homens) / 1,6 L (mulheres) para beber (80% da ingestão adequada, o resto vem da comida), aumentada na proporção do nível de atividade acima de PAL 1,6 (regra do app); + 5 ml/kg em dia de treino; a pessoa pode mudar | efsa2010-agua, acsm2007-hidratacao |
| Proteína por refeição | Meta do dia ÷ refeições; aviso abaixo de 0,4 g/kg ou com menos de 4 refeições | schoenfeld2018-refeicao |
| Cardápio | Gramas ajustadas por refeição para bater calorias e proteína, com valores da TACO | taco2011, schoenfeld2018-refeicao |
| Ritmo alvo no ajuste semanal | −0,7% do peso/semana (perder); +0,375%/semana (ganhar, meio de 0,25–0,5%) | garthe2011-perda, helms2014-dieta, iraki2019-ganho |
| Montar meu treino | Mostra as séries válidas por semana de cada músculo, com a faixa de 10 a 20, antes de criar | schoenfeld2017-volume, pelland2026-volume |

## Regras do próprio app (sem estudo por trás)

Algumas regras são decisões de produto e estão marcadas no código como REGRA DO APP. Elas não são apresentadas como ciência.

- Meta de água para quem é mais ativo que o moderado: cresce na proporção do PAL (PAL ÷ 1,6), seguindo a ideia da EFSA de ligar água à energia gasta; nunca diminui.
- Variação de 2% no 1RM estimado médio para dizer que a carga subiu ou caiu (evita reagir a ruído).
- Incremento de 2,5 kg na sugestão de progressão (menor salto comum em academias; fica dentro dos 2–10% do ACSM para cargas acima de 25 kg).
- 7700 kcal por kg de peso perdido: modelo estático e aproximado citado em Helms 2014; por isso o app manda ajustar pelo peso real.
- Prazo para ganhar peso: usa o ponto médio de 0,25–0,5% por semana.
- Ajuste semanal da dieta: ritmo real por regressão linear das pesagens dos últimos 28 dias (mínimo de 3 pesagens em 14 dias). A diferença para o ritmo alvo vira calorias pelos 7700 kcal/kg. No máximo 250 kcal por semana e 750 no total; diferenças abaixo de 50 kcal são ignoradas (ruído da balança). Só muda a meta se o usuário aprovar.
- Gasto real pelo diário: média dos dias registrados nos últimos 14 (precisa de 5 ou mais; dias com menos da metade da meta são ignorados por estarem provavelmente incompletos). Gasto = média ingerida − variação do peso × 7700/7.
- Fonte de proteína no ajuste do cardápio: alimento com 35% ou mais das calorias vindas de proteína.
- Modelos de divisão do Montar meu treino: a escolha dos exercícios de cada modelo. As séries são do usuário.
- Séries padrão de exercício novo: 1 de aquecimento, 3 válidas, 10 repetições (o usuário muda em Ajustes).
- Projeção de carga no foco do músculo: continua a linha do 1RM estimado das últimas 8 semanas por 4 semanas, só quando está subindo. Não é promessa.

## Como a IA fica presa às fontes

1. **Contas não passam pela IA.** Calorias, macros, volume, 1RM e status dos músculos são calculados por fórmulas no código, com as fontes acima.
2. **O coach recebe a base inteira no prompt** e só pode citar ids que existem nela (o schema da resposta aceita apenas esses ids).
3. **O backend valida.** Ids desconhecidos são removidos. Resposta sem nenhuma fonte válida é marcada como "sem evidência" e o app avisa o usuário. Proposta de mudança de treino sem fonte é descartada.
4. **Fora da base, a IA não responde no chute.** Lesão, dor, doença, remédio, hormônio e suplementos (exceto creatina) recebem a resposta de que não há evidência na base e a indicação de um profissional.
5. **Cardápio:** a IA só escolhe alimentos da TACO e gramas. O backend calcula calorias e macros pela tabela e ajusta as quantidades para bater a meta.
6. **O app mostra as fontes** embaixo de cada resposta do coach e de cada meta da dieta, com link para o artigo.

## Limites honestos

- Estudos mostram médias de grupos. A resposta de cada pessoa varia, e por isso o app ajusta pelo que a pessoa registra (peso semanal, cargas, séries).
- Fórmulas de metabolismo erram mais de 10% em parte das pessoas.
- Um modelo de linguagem ainda pode errar ao resumir um estudo. As travas acima reduzem esse risco, mas não zeram. Por isso as fontes ficam sempre visíveis.
- O app não substitui médico, nutricionista ou educador físico.

## Fontes

### schoenfeld2017-volume

**Dose-response relationship between weekly resistance training volume and increases in muscle mass: a systematic review and meta-analysis**  
Schoenfeld BJ, Ogborn D, Krieger JW (2017). Journal of Sports Sciences 35(11):1073–1082. https://doi.org/10.1080/02640414.2016.1210197

- Tipo: meta-analise
- Achado: Há relação dose-resposta entre séries semanais por músculo e hipertrofia. Comparando <5, 5–9 e 10+ séries por semana, os ganhos foram progressivamente maiores, com 10+ séries no topo.
- Uso no app: Limite inferior da faixa recomendada: 10 séries válidas por músculo por semana.
- Limitações: A análise só conseguiu avaliar até cerca de 10 séries semanais por falta de estudos com volumes maiores.

### pelland2026-volume

**The Resistance Training Dose Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gains**  
Pelland JC, Remmert JF, Robinson ZP, Hinson SR, Zourdos MC (2026). Sports Medicine 56(2):481–505. https://sportrxiv.org/index.php/server/preprint/view/460

- Tipo: meta-analise
- Achado: O volume semanal se associa positivamente à hipertrofia, com retornos decrescentes. Com volume igual, a frequência semanal teve efeito desprezível na hipertrofia, mas afetou a força. Séries indiretas (músculo auxiliar) foram contadas como meia série.
- Uso no app: Séries de exercícios em que o músculo é secundário contam 0,5 no volume desse músculo. Acima de 20 séries o app avisa que o ganho extra tende a ser menor.

### bazvalle2022-volume

**A Systematic Review of The Effects of Different Resistance Training Volumes on Muscle Hypertrophy**  
Baz-Valle E, Balsalobre-Fernández C, Alix-Fages C, Santos-Concejero J (2022). Journal of Human Kinetics 81:199–210. https://doi.org/10.2478/hukin-2022-0017

- Tipo: revisao-sistematica
- Achado: Entre 12 e 20 séries semanais por grupo muscular pode ser uma recomendação padrão ótima para hipertrofia em homens jovens treinados. O volume deve contar séries próximas da falha ("hard sets").
- Uso no app: Limite superior da faixa recomendada (20 séries) e a regra de contar só séries válidas.
- Limitações: Amostra de homens jovens treinados; generalização para outros grupos é incerta.

### schoenfeld2016-frequencia

**Effects of Resistance Training Frequency on Measures of Muscle Hypertrophy: A Systematic Review and Meta-Analysis**  
Schoenfeld BJ, Ogborn D, Krieger JW (2016). Sports Medicine 46:1689–1697. https://doi.org/10.1007/s40279-016-0543-8

- Tipo: meta-analise
- Achado: Com volume igualado, treinar cada grupo muscular pelo menos 2 vezes por semana gerou mais hipertrofia que 1 vez. Não ficou claro se 3 vezes é melhor que 2.
- Uso no app: O coach pode sugerir distribuir o volume de um músculo em 2 dias da divisão.
- Limitações: Meta-análise mais recente (pelland2026-volume) sugere que, com volume igual, a frequência pesa pouco na hipertrofia.

### singer2024-descanso

**Give it a rest: a systematic review with Bayesian meta-analysis on the effect of inter-set rest interval duration on muscle hypertrophy**  
Singer A, Wolf M, Generoso L, et al., Schoenfeld BJ (2024). Frontiers in Sports and Active Living 6:1429789. https://doi.org/10.3389/fspor.2024.1429789

- Tipo: meta-analise
- Achado: Os resultados sugerem um pequeno benefício para hipertrofia ao descansar mais de 60 segundos entre séries.
- Uso no app: O app não sugere descansos de 60 s ou menos para séries válidas; o padrão de descanso da série válida é 2 min.
- Limitações: Efeito pequeno e com muita heterogeneidade entre estudos.

### robinson2024-falha

**Exploring the Dose–Response Relationship Between Estimated Resistance Training Proximity to Failure, Strength Gain, and Muscle Hypertrophy: A Series of Meta-Regressions**  
Robinson ZP, Pelland JC, Remmert JF, Refalo MC, Jukic I, Steele J, Zourdos MC (2024). Sports Medicine 54(9):2209–2231. https://doi.org/10.1007/s40279-024-02069-2

- Tipo: meta-analise
- Achado: A hipertrofia melhora quando as séries terminam mais perto da falha; o ganho de força foi parecido numa ampla faixa de repetições na reserva.
- Uso no app: Define "série válida": série levada perto da falha. Só ela conta no volume.
- Limitações: As repetições na reserva foram estimadas pelos autores a partir das descrições dos estudos.

### schoenfeld2017-carga

**Strength and Hypertrophy Adaptations Between Low- vs. High-Load Resistance Training: A Systematic Review and Meta-analysis**  
Schoenfeld BJ, Grgic J, Ogborn D, Krieger JW (2017). Journal of Strength and Conditioning Research 31(12):3508–3523. https://doi.org/10.1519/JSC.0000000000002200

- Tipo: meta-analise
- Achado: A hipertrofia foi semelhante entre cargas baixas e altas; a força máxima (1RM) aumentou mais com cargas altas.
- Uso no app: O coach pode sugerir faixas de repetições variadas para hipertrofia; para força máxima, prefere cargas altas.

### acsm2009-progressao

**American College of Sports Medicine position stand. Progression models in resistance training for healthy adults**  
American College of Sports Medicine (Ratamess NA, et al.) (2009). Medicine & Science in Sports & Exercise 41(3):687–708. https://doi.org/10.1249/MSS.0b013e3181915670

- Tipo: posicionamento
- Achado: Ao treinar com uma carga-alvo, aumentar 2–10% da carga quando a pessoa consegue fazer 1–2 repetições acima do número desejado.
- Uso no app: Regra de sugestão de aumento de carga: se as duas séries válidas passaram 2+ repetições do alvo, sugerir +2,5 kg (ou o menor incremento disponível).

### mayhew2008-1rm

**Accuracy of prediction equations for determining one repetition maximum bench press in women before and after resistance training**  
Mayhew JL, Johnson BD, LaMonte MJ, Lauber D, Kemmler W (2008). Journal of Strength and Conditioning Research 22(5):1570–1577. https://doi.org/10.1519/JSC.0b013e31817b02ad

- Tipo: estudo
- Achado: As equações de previsão de 1RM foram mais precisas quando a série teve menos de 10 repetições até a falha.
- Uso no app: O 1RM estimado (fórmula de Epley) só é calculado com séries de até 10 repetições.
- Limitações: Estudo em mulheres no supino; outras pesquisas (Reynolds 2006, LeSuer 1997) apontam o mesmo limite.

### morton2018-proteina

**A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults**  
Morton RW, Murphy KT, McKellar SR, Schoenfeld BJ, Henselmans M, Helms E, Aragon AA, Devries MC, Banfield L, Krieger JW, Phillips SM (2018). British Journal of Sports Medicine 52(6):376–384. https://doi.org/10.1136/bjsports-2017-097608

- Tipo: meta-analise
- Achado: Ingestões de proteína acima de ~1,6 g/kg/dia não contribuíram mais para os ganhos de massa livre de gordura com treino de força.
- Uso no app: Proteína para manter ou ganhar peso: 1,6 g por kg de peso corporal por dia.
- Limitações: O próprio artigo trata 1,6 g/kg como ponto médio; o intervalo de confiança chega perto de 2,2 g/kg.

### jager2017-issn-proteina

**International Society of Sports Nutrition Position Stand: protein and exercise**  
Jäger R, Kerksick CM, Campbell BI, et al. (2017). Journal of the International Society of Sports Nutrition 14:20. https://doi.org/10.1186/s12970-017-0177-8

- Tipo: posicionamento
- Achado: 1,4–2,0 g/kg/dia de proteína é suficiente para a maioria das pessoas que treinam. Ingestões maiores (2,3–3,1 g/kg/dia) podem ser necessárias para manter massa magra em déficit calórico. Por refeição: 0,25 g/kg ou 20–40 g.
- Uso no app: Justifica a proteína maior durante o déficit e a meta por refeição usada nas sugestões de cardápio.

### helms2014-dieta

**Evidence-based recommendations for natural bodybuilding contest preparation: nutrition and supplementation**  
Helms ER, Aragon AA, Fitschen PJ (2014). Journal of the International Society of Sports Nutrition 11:20. https://doi.org/10.1186/1550-2783-11-20

- Tipo: revisao
- Achado: Perder cerca de 0,5–1% do peso por semana para preservar músculo; proteína de 2,3–3,1 g/kg de massa magra; 15–30% das calorias vindas de gordura; o resto de carboidrato.
- Uso no app: Faixa de perda de peso semanal, proteína no déficit (2,2 g/kg de peso corporal, que fica dentro dessa faixa para quem tem entre cerca de 5% e 29% de gordura) e gordura em 25% das calorias.
- Limitações: Escrito para fisiculturistas naturais em preparação; a conversão de massa magra para peso corporal depende do percentual de gordura, que o app não mede.

### garthe2011-perda

**Effect of two different weight-loss rates on body composition and strength and power-related performance in elite athletes**  
Garthe I, Raastad T, Refsnes PE, Koivisto A, Sundgot-Borgen J (2011). International Journal of Sport Nutrition and Exercise Metabolism 21(2):97–104. https://pubmed.ncbi.nlm.nih.gov/21558571/

- Tipo: estudo
- Achado: Atletas que queriam ganhar massa magra e força durante a perda de peso se saíram melhor perdendo 0,7% do peso por semana do que 1,4%.
- Uso no app: Meta padrão de perda: 0,7% do peso corporal por semana.
- Limitações: Ensaio pequeno, com atletas de elite. No acompanhamento de 12 meses (Garthe et al., 2011b) a diferença entre os grupos desapareceu.

### iraki2019-ganho

**Nutrition Recommendations for Bodybuilders in the Off-Season: A Narrative Review**  
Iraki J, Fitschen P, Espinar S, Helms E (2019). Sports (Basel) 7(7):154. https://doi.org/10.3390/sports7070154

- Tipo: revisao
- Achado: Superávit de ~10–20% com meta de ganho de ~0,25–0,5% do peso por semana para iniciantes/intermediários; avançados devem ser mais conservadores. Proteína de 1,6–2,2 g/kg/dia. Ajustar pelas médias semanais de peso.
- Uso no app: Superávit de 10% (ponta conservadora) no objetivo "ganhar massa" e o acompanhamento pelo peso médio semanal.
- Limitações: Revisão narrativa, não sistemática.

### frankenfield2005-tmb

**Comparison of predictive equations for resting metabolic rate in healthy nonobese and obese adults: a systematic review**  
Frankenfield D, Roth-Yousey L, Compher C (2005). Journal of the American Dietetic Association 105(5):775–789. https://doi.org/10.1016/j.jada.2005.02.005

- Tipo: revisao-sistematica
- Achado: A equação de Mifflin-St Jeor foi a mais confiável, prevendo o metabolismo de repouso dentro de 10% do medido em mais pessoas que as outras equações.
- Uso no app: O metabolismo basal é calculado pela equação de Mifflin-St Jeor.
- Limitações: É uma estimativa; o erro individual pode passar de 10%. Por isso o app ajusta pela evolução real do peso.

### fao2004-energia

**Human energy requirements: Report of a Joint FAO/WHO/UNU Expert Consultation**  
FAO/WHO/UNU (2004). FAO Food and Nutrition Technical Report Series 1. https://www.fao.org/3/y5686e/y5686e07.htm

- Tipo: diretriz
- Achado: Nível de atividade física (PAL) de adultos: sedentário ou leve 1,40–1,69; ativo ou moderadamente ativo 1,70–1,99; vigoroso 2,00–2,40. Exemplos médios: 1,53; 1,76; 2,25.
- Uso no app: Gasto total = metabolismo basal × PAL, usando os valores médios de exemplo da FAO (1,53; 1,76; 2,25).

### aha2013-minimo

**2013 AHA/ACC/TOS Guideline for the Management of Overweight and Obesity in Adults**  
Jensen MD, Ryan DH, et al. (2013). Circulation 129(25 Suppl 2):S102–S138. https://doi.org/10.1161/01.cir.0000437739.71477.ee

- Tipo: diretriz
- Achado: Para perda de peso, uma das opções recomendadas é prescrever 1200–1500 kcal/dia para mulheres e 1500–1800 kcal/dia para homens.
- Uso no app: Piso de segurança: o app nunca define meta abaixo de 1200 kcal (mulheres) ou 1500 kcal (homens).
- Limitações: Diretriz para adultos com sobrepeso ou obesidade; o app usa só o limite inferior como piso de segurança.

### kreider2017-creatina

**International Society of Sports Nutrition position stand: safety and efficacy of creatine supplementation in exercise, sport, and medicine**  
Kreider RB, Kalman DS, Antonio J, et al. (2017). Journal of the International Society of Sports Nutrition 14:18. https://doi.org/10.1186/s12970-017-0173-z

- Tipo: posicionamento
- Achado: A suplementação de creatina aumenta a creatina muscular e melhora o desempenho em exercícios de alta intensidade; estudos de curto e longo prazo mostram que é segura e bem tolerada em pessoas saudáveis.
- Uso no app: Único suplemento que o coach pode mencionar como opção, sempre indicando consultar um profissional para dose e uso.

### schoenfeld2018-refeicao

**How much protein can the body use in a single meal for muscle-building? Implications for daily protein distribution**  
Schoenfeld BJ, Aragon AA (2018). Journal of the International Society of Sports Nutrition 15:10. https://doi.org/10.1186/s12970-018-0215-1

- Tipo: revisão
- Achado: para maximizar o anabolismo, cerca de 0,4 g/kg de proteína por refeição em pelo menos 4 refeições (mínimo de 1,6 g/kg/dia); com 2,2 g/kg/dia em 4 refeições, até 0,55 g/kg por refeição.
- Uso no app: divide a proteína do dia entre as refeições, mostra a meta de cada uma no diário e avisa quando fica abaixo de 0,4 g/kg.
- Limitações: baseada em estudos agudos de síntese proteica; o efeito da distribuição no ganho de massa a longo prazo é menos certo que o da quantidade total.

### taco2011

**Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição revisada e ampliada**  
NEPA/UNICAMP (2011). Núcleo de Estudos e Pesquisas em Alimentação, UNICAMP. https://www.cfn.org.br/index.php/biblioteca/tabela-brasileira-de-composicao-de-alimentos-4a-edicao/

- Tipo: tabela
- Achado: Composição de nutrientes de alimentos consumidos no Brasil, por 100 g.
- Uso no app: Calorias e macros de cada alimento do cardápio e do diário são calculados pelo app com os valores da TACO (e da tabela do IBGE no diário), nunca estimados pela IA.

### ibge2011-composicao

**Pesquisa de Orçamentos Familiares 2008-2009: Tabelas de Composição Nutricional dos Alimentos Consumidos no Brasil**  
IBGE, Coordenação de Trabalho e Rendimento (2011). Instituto Brasileiro de Geografia e Estatística, Rio de Janeiro. https://biblioteca.ibge.gov.br/visualizacao/livros/liv50002.pdf (planilhas em ftp.ibge.gov.br, pasta da POF 2008-2009)

- Tipo: tabela
- Achado: energia, macronutrientes e fibra por 100 g dos 1.971 alimentos e preparos relatados por brasileiros na POF 2008-2009 (pratos, pães, industrializados, frituras e outros preparos).
- Uso no app: completa a TACO no diário de alimentos (`mobile/src/data/ibge.ts`, gerado por `mobile/scripts/gerar-ibge.js` a partir da planilha original). O cardápio da IA continua só com a TACO.
- Limitações: parte dos valores foi estimada pelo IBGE a partir de outras tabelas (TACO, USDA, NDSR) e de receitas padronizadas; marcas e porções reais variam.

### ibge2011-medidas

**Pesquisa de Orçamentos Familiares 2008-2009: Tabela de Medidas Referidas para os Alimentos Consumidos no Brasil**  
IBGE, Coordenação de Trabalho e Rendimento (2011). Instituto Brasileiro de Geografia e Estatística, Rio de Janeiro. https://biblioteca.ibge.gov.br/visualizacao/livros/liv50000.pdf (planilha em ftp.ibge.gov.br, pasta da POF 2008-2009)

- Tipo: tabela
- Achado: peso em gramas das medidas caseiras relatadas na POF 2008-2009 (unidade, fatia, colher, copo, concha...) para cada alimento e preparo.
- Uso no app: anotar o diário por medida (1 ovo, 2 pães, 1 fatia de mussarela), convertida para gramas antes das contas. Gerada junto com `mobile/src/data/ibge.ts`; medidas emprestadas de outro alimento ficam de fora.
- Limitações: pesos médios; o tamanho real de uma unidade varia. A opção em gramas continua para quem pesa.

## Para adicionar uma fonte

1. Ler o artigo (não só o resumo) e confirmar autores, revista, ano e DOI.
2. Adicionar em `functions/src/data/evidence.ts` e copiar para `mobile/src/data/evidence.ts`.
3. Atualizar a constante no código com o id da fonte no comentário.
4. Atualizar esta página.

### efsa2010-agua

**Scientific Opinion on Dietary reference values for water**  
EFSA Panel on Dietetic Products, Nutrition, and Allergies (NDA) (2010). EFSA Journal 8(3):1459. https://doi.org/10.2903/j.efsa.2010.1459

- Tipo: diretriz
- Achado: ingestão adequada de água total para adultos em clima ameno e atividade moderada: 2,5 L por dia para homens e 2,0 L para mulheres, somando água, outras bebidas e a água dos alimentos. A comida responde por cerca de 20% desse total.
- Uso no app: meta de água para beber no dia de 80% da ingestão adequada (2,0 L para homens, 1,6 L para mulheres). A referência vale para atividade moderada (PAL 1,6); para quem é mais ativo, o app aumenta a meta na proporção do PAL (regra do app). A pessoa pode mudar a meta na tela de Dieta.
- Limitações: valor de referência para a população; calor, suor no treino e tamanho do corpo aumentam a necessidade. Não é limite máximo nem prescrição individual.

### rotulos-bebidas

**Informação nutricional dos rótulos (Open Food Facts)**  
Fabricantes; base aberta Open Food Facts (2026). https://world.openfoodfacts.org/product/7891991016124

- Tipo: tabela (rótulo)
- Achado: por 100 ml, guaraná Antarctica zero açúcar tem 0 kcal e 0 g de carboidrato; energético Monster Ultra sem açúcar, cerca de 3 kcal, sem gordura nem proteína.
- Uso no app: só para bebidas que não existem na TACO nem na tabela do IBGE. A tela avisa que o valor é do rótulo.
- Limitações: dado de rótulo, não de laboratório; muda com sabor, país e lote. O carboidrato do energético foi calculado pelas calorias.

### acsm2007-hidratacao

**American College of Sports Medicine position stand. Exercise and fluid replacement**  
Sawka MN, Burke LM, Eichner ER, Maughan RJ, Montain SJ, Stachenfeld NS (2007). Medicine & Science in Sports & Exercise 39(2):377–390. https://doi.org/10.1249/mss.0b013e31802ca597

- Tipo: posicionamento
- Achado: a taxa de suor varia muito. Antes do exercício, beber devagar cerca de 5 a 7 ml por kg pelo menos 4 horas antes; durante, evitar perder mais de 2% do peso em água; depois, repor o que foi perdido.
- Uso no app: em dia com treino registrado, a meta de água sobe 5 ml por kg de peso (o mínimo da faixa).
- Limitações: é o mínimo para começar o treino hidratado, não a reposição do suor, que depende da pessoa, do calor e da duração.

### rotulos-off

**Open Food Facts: produtos vendidos no Brasil**  
Fabricantes (rótulos); base aberta Open Food Facts, licença ODbL (2026). https://br.openfoodfacts.org

- Tipo: tabela (rótulo)
- Achado: tabela nutricional do rótulo, por 100 g ou 100 ml, de produtos de marca vendidos no Brasil.
- Uso no app: diário de alimentos, para produtos de marca que não existem na TACO nem na tabela do IBGE. Produtos cujas calorias não batem com os macros são descartados; a tela avisa que o valor é do rótulo. Gerado por `mobile/scripts/gerar-rotulos.js`.
- Limitações: dado enviado por voluntários a partir das embalagens; pode estar desatualizado ou com erro. Na busca, as tabelas oficiais aparecem primeiro.
