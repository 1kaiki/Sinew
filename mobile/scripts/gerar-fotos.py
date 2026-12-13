"""Gera as fotos dos exercícios em tom "aço" (preto -> azul-claro).

Fonte: free-exercise-db (github.com/yuhonas/free-exercise-db), a mesma base
do catálogo, em domínio público (Unlicense). Cada exercício do Sinew aponta
para a foto do exercício igual na base; quando não existe um igual, fica
sem foto (None) em vez de mostrar uma foto de outro movimento.

Saída:
  public/exercicios/<id>.jpg   (servido pelo Firebase Hosting)
  src/data/fotos.ts            (lista dos ids que têm foto)

Uso (precisa do Pillow: pip install pillow):
  cd mobile && python scripts/gerar-fotos.py
"""

import io
import os
import re
import sys
import urllib.request

from PIL import Image, ImageOps

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
SAIDA = os.path.join(RAIZ, 'public', 'exercicios')
TS = os.path.join(RAIZ, 'src', 'data', 'fotos.ts')
BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/'

LARGURA = 640
QUALIDADE = 72
ESCURO = (5, 8, 18)  # quase preto, puxado para o azul
CLARO = (189, 204, 255)  # azul-claro do tema (perto de #B7C6FF)

# id do Sinew -> pasta na free-exercise-db (":1" usa a segunda foto,
# quando ela mostra melhor o movimento). None = sem foto igual.
FOTOS = {
    # Peito
    'supino-reto-maquina': 'Machine_Bench_Press',
    'supino-inclinado-maquina': 'Leverage_Incline_Chest_Press',
    'supino-reto-barra': 'Barbell_Bench_Press_-_Medium_Grip',
    'supino-inclinado-halter': 'Incline_Dumbbell_Press',
    'crucifixo-maquina': 'Butterfly',
    'crossover': 'Cable_Crossover',
    'supino-reto-halter': 'Dumbbell_Bench_Press',
    'supino-reto-halter-neutra': 'Dumbbell_Bench_Press_with_Neutral_Grip',
    'supino-inclinado-barra': 'Barbell_Incline_Bench_Press_-_Medium_Grip',
    'supino-declinado-barra': 'Decline_Barbell_Bench_Press',
    'supino-declinado-halter': 'Decline_Dumbbell_Bench_Press',
    'supino-declinado-maquina': 'Leverage_Decline_Chest_Press',
    'supino-reto-smith': 'Smith_Machine_Bench_Press',
    'supino-inclinado-smith': 'Smith_Machine_Incline_Bench_Press',
    'supino-declinado-smith': 'Smith_Machine_Decline_Press',
    'supino-reto-articulado': 'Leverage_Chest_Press',
    'supino-inclinado-articulado': 'Leverage_Incline_Chest_Press',
    'supino-polia': 'Cable_Chest_Press',
    'supino-inclinado-polia': 'Incline_Cable_Chest_Press',
    'crucifixo-reto-halter': 'Dumbbell_Flyes',
    'crucifixo-inclinado-halter': 'Incline_Dumbbell_Flyes',
    'crucifixo-declinado-halter': 'Decline_Dumbbell_Flyes',
    'crucifixo-polia-banco': 'Flat_Bench_Cable_Flyes',
    'crucifixo-inclinado-polia': 'Incline_Cable_Flye',
    'crossover-polia-baixa': 'Low_Cable_Crossover',
    'crossover-polia-alta': 'Cable_Crossover',
    'crossover-unilateral': 'Single-Arm_Cable_Crossover',
    'paralelas-peito': 'Dips_-_Chest_Version',
    'flexao': 'Pushups',
    'flexao-aberta': 'Push-Up_Wide',
    'flexao-pes-elevados': 'Push-Ups_With_Feet_Elevated',
    'flexao-inclinada': 'Incline_Push-Up',
    'pullover-halter': 'Bent-Arm_Dumbbell_Pullover',
    'svend-press': 'Svend_Press',
    # Costas
    'puxada-alta-aberta': 'Wide-Grip_Lat_Pulldown',
    'puxada-sagital': 'Full_Range-Of-Motion_Lat_Pulldown',
    'remada-baixa-aberta': 'Seated_Cable_Rows',
    'remada-maquina': 'Leverage_Iso_Row',
    'remada-curvada': 'Bent_Over_Barbell_Row',
    'pulldown': 'Straight-Arm_Pulldown',
    'pulldown-corda': 'Rope_Straight-Arm_Pulldown',
    'barra-fixa-pronada': 'Pullups',
    'barra-fixa-supinada': 'Chin-Up',
    'barra-fixa-neutra': 'V-Bar_Pullup',
    'barra-fixa-assistida': 'Band_Assisted_Pull-Up',
    'puxada-alta-supinada': 'Underhand_Cable_Pulldowns',
    'puxada-alta-triangulo': 'V-Bar_Pulldown',
    'puxada-unilateral': 'One_Arm_Lat_Pulldown',
    'puxada-articulada': 'Leverage_High_Row',
    'puxada-nuca': 'Wide-Grip_Pulldown_Behind_The_Neck',
    'remada-baixa-triangulo': 'Seated_Cable_Rows',
    'remada-unilateral-polia': 'Seated_One-arm_Cable_Pulley_Rows',
    'remada-unilateral-halter': 'One-Arm_Dumbbell_Row',
    'remada-curvada-halter': 'Bent_Over_Two-Dumbbell_Row',
    'remada-curvada-supinada': 'Reverse_Grip_Bent-Over_Rows',
    'remada-pendlay': 'Bent_Over_Barbell_Row',
    'remada-curvada-smith': 'Smith_Machine_Bent_Over_Row',
    'remada-cavalinho': 'T-Bar_Row_with_Handle',
    'remada-cavalinho-apoio': 'Lying_T-Bar_Row',
    'remada-articulada': 'Leverage_Iso_Row',
    'remada-articulada-alta': 'Leverage_High_Row',
    'remada-apoio-halter': 'Dumbbell_Incline_Row',
    'remada-invertida': 'Inverted_Row',
    'pullover-maquina': None,
    'levantamento-terra': 'Barbell_Deadlift',
    'rack-pull': 'Rack_Pulls',
    'hiperextensao': 'Hyperextensions_Back_Extensions',
    'encolhimento-barra': 'Barbell_Shrug',
    'encolhimento-halter': 'Dumbbell_Shrug',
    'encolhimento-smith': 'Smith_Machine_Behind_the_Back_Shrug',
    'encolhimento-maquina': 'Leverage_Shrug',
    # Ombro
    'desenvolvimento-maquina': 'Machine_Shoulder_Military_Press',
    'desenvolvimento-halter': 'Dumbbell_Shoulder_Press',
    'elevacao-lateral-halter': 'Side_Lateral_Raise:1',
    'elevacao-lateral-polia': 'Cable_Seated_Lateral_Raise',
    'crucifixo-inverso': 'Reverse_Machine_Flyes',
    'face-pull': 'Face_Pull',
    'desenvolvimento-militar': 'Standing_Military_Press',
    'desenvolvimento-barra-sentado': 'Seated_Barbell_Military_Press',
    'desenvolvimento-nuca': 'Standing_Barbell_Press_Behind_Neck',
    'desenvolvimento-smith': 'Smith_Machine_Overhead_Shoulder_Press',
    'desenvolvimento-arnold': 'Arnold_Dumbbell_Press',
    'desenvolvimento-articulado': 'Leverage_Shoulder_Press',
    'desenvolvimento-landmine': None,
    'elevacao-frontal-halter': 'Front_Dumbbell_Raise',
    'elevacao-frontal-barra': 'Standing_Front_Barbell_Raise_Over_Head',
    'elevacao-frontal-polia': 'Front_Cable_Raise',
    'elevacao-frontal-anilha': 'Front_Plate_Raise',
    'elevacao-lateral-maquina': None,
    'elevacao-lateral-sentado': 'Seated_Side_Lateral_Raise',
    'elevacao-lateral-inclinado': 'One-Arm_Incline_Lateral_Raise',
    'remada-alta-barra': 'Upright_Barbell_Row',
    'remada-alta-polia': 'Upright_Cable_Row',
    'remada-alta-halter': 'Standing_Dumbbell_Upright_Row',
    'crucifixo-inverso-halter': 'Seated_Bent-Over_Rear_Delt_Raise',
    'crucifixo-inverso-polia': 'Cable_Rear_Delt_Fly',
    'remada-alta-posterior': 'Barbell_Rear_Delt_Row',
    'rotacao-externa-polia': 'External_Rotation_with_Cable',
    'rotacao-externa-halter': 'External_Rotation',
    'rotacao-interna-polia': 'Cable_Internal_Rotation',
    'flexao-pike': None,
    # Bíceps
    'rosca-alternada-halter': 'Dumbbell_Alternate_Bicep_Curl',
    'rosca-direta-polia': 'Standing_Biceps_Cable_Curl',
    'rosca-martelo': 'Hammer_Curls',
    'rosca-scott': 'Machine_Preacher_Curls',
    'rosca-direta-barra': 'Barbell_Curl',
    'rosca-direta-w': 'EZ-Bar_Curl',
    'rosca-direta-halter': 'Dumbbell_Bicep_Curl',
    'rosca-concentrada': 'Concentration_Curls',
    'rosca-scott-barra': 'Preacher_Curl',
    'rosca-scott-halter': 'One_Arm_Dumbbell_Preacher_Curl',
    'rosca-inclinada': 'Incline_Dumbbell_Curl',
    'rosca-spider': 'Spider_Curl',
    'rosca-martelo-corda': 'Cable_Hammer_Curls_-_Rope_Attachment',
    'rosca-unilateral-polia': 'Standing_One-Arm_Cable_Curl',
    'rosca-bayesian': None,
    'rosca-alta-polia': 'High_Cable_Curls',
    'rosca-maquina': 'Machine_Bicep_Curl',
    'rosca-zottman': 'Zottman_Curl',
    'rosca-martelo-cruzada': 'Cross_Body_Hammer_Curl',
    # Tríceps
    'triceps-triangulo-polia': 'Triceps_Pushdown_-_V-Bar_Attachment',
    'triceps-paralela-maquina': 'Dip_Machine',
    'triceps-frances': 'Triceps_Overhead_Extension_with_Rope',
    'triceps-corda': 'Triceps_Pushdown_-_Rope_Attachment',
    'triceps-barra-reta': 'Triceps_Pushdown',
    'triceps-barra-v': 'Triceps_Pushdown_-_V-Bar_Attachment',
    'triceps-inverso': 'Reverse_Grip_Triceps_Pushdown',
    'triceps-unilateral-polia': 'Cable_One_Arm_Tricep_Extension',
    'triceps-frances-halter': 'Standing_Dumbbell_Triceps_Extension',
    'triceps-testa-barra': 'EZ-Bar_Skullcrusher',
    'triceps-testa-halter': 'Lying_Dumbbell_Tricep_Extension',
    'triceps-testa-polia': 'Cable_Lying_Triceps_Extension',
    'triceps-coice-halter': 'Tricep_Dumbbell_Kickback',
    'triceps-coice-polia': None,
    'triceps-maquina': 'Machine_Triceps_Extension',
    'paralelas': 'Dips_-_Triceps_Version',
    'mergulho-banco': 'Bench_Dips',
    'supino-fechado': 'Close-Grip_Barbell_Bench_Press',
    'supino-fechado-smith': 'Smith_Machine_Close-Grip_Bench_Press',
    'flexao-diamante': 'Push-Ups_-_Close_Triceps_Position',
    # Antebraço
    'rosca-inversa': 'Reverse_Barbell_Curl',
    'rosca-punho': 'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench',
    'rosca-punho-inversa': 'Palms-Down_Wrist_Curl_Over_A_Bench',
    'rosca-punho-halter': 'Palms-Up_Dumbbell_Wrist_Curl_Over_A_Bench',
    'caminhada-fazendeiro': 'Farmers_Walk',
    # Pernas
    'cadeira-extensora': 'Leg_Extensions',
    'agachamento-maquina': None,
    'leg-press-45': 'Leg_Press',
    'agachamento-livre': 'Barbell_Squat',
    'agachamento-frontal': 'Front_Barbell_Squat',
    'agachamento-smith': 'Smith_Machine_Squat',
    'agachamento-hack': 'Hack_Squat',
    'agachamento-pendulo': None,
    'agachamento-goblet': 'Goblet_Squat',
    'agachamento-sumo': 'Plie_Dumbbell_Squat',
    'agachamento-bulgaro': 'Split_Squat_with_Dumbbells',
    'agachamento-peso-corporal': 'Bodyweight_Squat',
    'sissy-squat': 'Weighted_Sissy_Squat',
    'afundo-halter': 'Dumbbell_Lunges',
    'afundo-barra': 'Barbell_Lunge',
    'afundo-smith': 'Smith_Single-Leg_Split_Squat',
    'recuo': 'Dumbbell_Rear_Lunge',
    'passada': 'Dumbbell_Lunges',
    'subida-banco': 'Dumbbell_Step_Ups',
    'leg-press-horizontal': None,
    'leg-press-unilateral': None,
    'cadeira-extensora-unilateral': 'Single-Leg_Leg_Extension',
    'terra-trap-bar': 'Trap_Bar_Deadlift',
    'cadeira-flexora': 'Seated_Leg_Curl',
    'mesa-flexora': 'Lying_Leg_Curls',
    'stiff': 'Stiff-Legged_Barbell_Deadlift',
    'stiff-halter': 'Stiff-Legged_Dumbbell_Deadlift',
    'stiff-smith': 'Smith_Machine_Stiff-Legged_Deadlift',
    'stiff-unilateral': None,
    'terra-romeno': 'Romanian_Deadlift',
    'terra-sumo': 'Sumo_Deadlift',
    'good-morning': 'Good_Morning',
    'flexora-em-pe': 'Standing_Leg_Curl',
    'flexao-nordica': 'Natural_Glute_Ham_Raise',
    'glute-ham-raise': 'Glute_Ham_Raise',
    'abdutora': 'Thigh_Abductor',
    'elevacao-pelvica': 'Barbell_Hip_Thrust',
    'elevacao-pelvica-maquina': None,
    'elevacao-pelvica-smith': 'Smith_Machine_Hip_Raise',
    'ponte-gluteo': 'Butt_Lift_Bridge',
    'ponte-gluteo-unilateral': 'Single_Leg_Glute_Bridge',
    'gluteo-polia': 'One-Legged_Cable_Kickback',
    'gluteo-maquina': None,
    'gluteo-quatro-apoios': 'Glute_Kickback',
    'abducao-polia': None,
    'abducao-elastico': None,
    'pull-through': 'Pull_Through',
    'kettlebell-swing': 'One-Arm_Kettlebell_Swings',
    'adutora': 'Thigh_Adductor',
    'aducao-polia': 'Cable_Hip_Adduction',
    'copenhagen': None,
    'panturrilha-sentado': 'Seated_Calf_Raise',
    'panturrilha-leg-45': 'Calf_Press_On_The_Leg_Press_Machine',
    'panturrilha-em-pe': 'Standing_Calf_Raises',
    'panturrilha-smith': 'Smith_Machine_Calf_Raise',
    'panturrilha-halter': 'Standing_Dumbbell_Calf_Raise',
    'panturrilha-burrinho': 'Donkey_Calf_Raises',
    'panturrilha-step': 'Rocking_Standing_Calf_Raise',
    # Abdômen
    'abdominal-maquina': 'Ab_Crunch_Machine',
    'prancha': 'Plank',
    'abdominal-supra': 'Crunches',
    'abdominal-infra': 'Reverse_Crunch',
    'abdominal-declinado': 'Decline_Crunch',
    'abdominal-obliquo': 'Oblique_Crunches_-_On_The_Floor',
    'abdominal-remador': 'Seated_Leg_Tucks',
    'abdominal-bicicleta': 'Air_Bike',
    'abdominal-canivete': 'Jackknife_Sit-Up',
    'abdominal-polia': 'Cable_Crunch',
    'elevacao-pernas-barra': 'Hanging_Leg_Raise',
    'elevacao-joelhos-paralelas': 'Knee_Hip_Raise_On_Parallel_Bars',
    'elevacao-pernas-banco': 'Flat_Bench_Lying_Leg_Raise',
    'roda-abdominal': 'Ab_Roller',
    'prancha-lateral': 'Side_Bridge',
    'pallof-press': 'Pallof_Press',
    'lenhador-polia': 'Standing_Cable_Wood_Chop',
    'rotacao-russa': 'Russian_Twist',
    'flexao-lateral-halter': 'Dumbbell_Side_Bend',
    'dead-bug': 'Dead_Bug',
}


def ids_do_catalogo():
    with open(os.path.join(RAIZ, 'src', 'data', 'exercises.ts'), encoding='utf-8') as f:
        return re.findall(r"\be\('([^']+)'", f.read())


def tom_aco(img):
    """Preto e branco com contraste, depois pintado de escuro a azul-claro."""
    cinza = ImageOps.grayscale(img)
    cinza = cinza.point(lambda v: int(255 * (v / 255) ** 1.35))
    return ImageOps.colorize(cinza, black=ESCURO, white=CLARO)


def main():
    catalogo = ids_do_catalogo()
    faltam = [i for i in catalogo if i not in FOTOS]
    sobram = [i for i in FOTOS if i not in catalogo]
    if faltam or sobram:
        print('Exercícios sem entrada em FOTOS:', faltam)
        print('Entradas que não existem no catálogo:', sobram)
        sys.exit(1)

    os.makedirs(SAIDA, exist_ok=True)
    com_foto = []
    for ex_id in catalogo:
        alvo = FOTOS[ex_id]
        if not alvo:
            continue
        pasta, _, n = alvo.partition(':')
        destino = os.path.join(SAIDA, ex_id + '.jpg')
        if not os.path.exists(destino):
            with urllib.request.urlopen(BASE + pasta + '/' + (n or '0') + '.jpg', timeout=30) as r:
                img = Image.open(io.BytesIO(r.read())).convert('RGB')
            img = tom_aco(img)
            img = img.resize((LARGURA, round(img.height * LARGURA / img.width)), Image.LANCZOS)
            img.save(destino, 'JPEG', quality=QUALIDADE, optimize=True, progressive=True)
        com_foto.append(ex_id)

    with open(TS, 'w', encoding='utf-8', newline='\n') as f:
        f.write('// Gerado por scripts/gerar-fotos.py. Não edite à mão.\n')
        f.write('// Exercícios com foto em public/exercicios/<id>.jpg (free-exercise-db,\n')
        f.write('// domínio público, em tom azul-aço).\n\n')
        f.write('export const COM_FOTO: ReadonlySet<string> = new Set([\n')
        for ex_id in com_foto:
            f.write("  '" + ex_id + "',\n")
        f.write(']);\n')
    print(len(com_foto), 'de', len(catalogo), 'exercícios com foto')


if __name__ == '__main__':
    main()
