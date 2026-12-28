"""Gera data/mudancas-mod.json: o que o mod do NarutimateAccel2Lab mudou, personagem por personagem e golpe por golpe.

Uso: python tools/gerar_mudancas.py <pasta do NarutimateAccel2Lab>

Fontes, na pasta do Lab:
- docs/validation/AWAKENINGS_ATUAL.md: aura, R1 e golpes, com o valor da regra e o do jogo original;
- tools/simulador/regras_experimentais/kawarimi_proposta2/mudancas.json: Kawarimi por ação;
- docs/validation/CARGA_CHAKRA_PNACH_20261226.md: carga de Chakra original;
- docs/validation/SUGESTOES_ALAN_APLICADAS_20261227.md e ajustes_golpes/gerar.py: tempo, dano, queda e □ dos golpes (tabelas DANO, DANO_LAB, TEMPO e A_MAO);
- docs/validation/SUGESTOES_*_2_APLICADAS_20261228.md, PEDIDOS_TESTE_*_20261227.md e R1_*_PNACH_20261227.md: o que entrou depois, até 28/12.
  Ali o dano foi medido no TS Naruto, que leva 1,1 vez o de quem tem defesa 100; em DANO_LAB ele já está dividido.
O que só existe em frase nas fichas está nas tabelas abaixo (AURA_DO_JOGO, A_MAO e R1_TIPO).
O script também atualiza kawarimi-current.json, personagens.json (awakening)
e a lista de personagens de patch-notes-01.json. Os outros textos do Patch Notes são escritos à mão.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
LAB = Path(sys.argv[1])
VAL = LAB / 'docs/validation'
KAWARIMI = {0: 'normal', 1: 'janela 2x maior', 2: 'janela 3x maior', -1: 'sorteio de 1 em 3', -2: 'sorteio de 1 em 5', -3: 'sorteio de 1 em 7'}
GUIA = ' (segundo o guia do jogo; falta conferir)'

ler = lambda p: json.loads(p.read_text(encoding='utf-8'))
golpes = ler(SITE / 'data/golpes.json')
CHAKRA = golpes['action_fields'].index('chakra')
HITS = golpes['action_fields'].index('hits')
DANO_GRAVADO = golpes['action_fields'].index('damage')
acoes = {c: {int(i): a for i, a in lista.items()} for c, lista in golpes['actions'].items()}
nomes = {c['code']: c['name'] for c in golpes['characters']}


def seq(a, b=None):
    return list(range(a, (b or a) + 1))


# Golpes que já trocavam com a aura no jogo original: (ações, o que faz).
AURA_DO_JOGO = {
    'CYB': [(seq(46, 61), 'Golpe da postura do Awakening.')],
    'GUW': [([29], 'Final novo do combo ○○○○.'), ([36, 37], 'Golpe do Awakening' + GUIA + '.'), ([40], 'Golpe do Awakening' + GUIA + '.')],
    'KIW': [(seq(47, 53), 'Golpe que só sai no Awakening.')],
    'HNW': [(seq(45, 51), 'Golpe que só sai no Awakening mais fraco, de 145 pontos.')],
    'SIW': [(seq(35, 38), 'Golpe de sombra que só sai no Awakening.')],
    'TNW': [([38, 39], 'Golpe que só sai no Awakening.')],
    'ROW': [([24], 'Golpe do Awakening' + GUIA + '.'), ([39, 40, 41], 'Golpe do Awakening' + GUIA + '.')],
    'JRW': [([30, 31], 'Alcança mais longe no Awakening' + GUIA + '.')],
    'KHM': [([3], 'Invoca mais itens no Awakening' + GUIA + '.')],
    'KNW': [([3], 'Vira nuvem venenosa no Awakening' + GUIA + '.')],
    'SSW': [([27], 'Para de quicar o rival no Awakening' + GUIA + '.')],
}

# (ações, quando, título, antes, depois). Quando: 'aura' (só com o Awakening) ou 'sempre'.
A_MAO = {
    'CYB': [([26, 51], 'sempre', None, None, None),
            ([21, 22, 46, 47], 'sempre', 'R1 corta o golpe', 'O golpe vai até o fim', 'No acerto ou na defesa, um toque no R1 corta o golpe e troca a postura, sem empurrar o rival'),
            ([51], 'aura', 'Quebra a defesa', 'Não quebra a defesa', 'Quebra a defesa')],
    'KSW': [([3], 'aura', 'Sai mais rápido', 'Tem a preparação do jutsu', 'Sai sem a preparação')],
    'JRW': [([21], 'sempre', 'Sai mais rápido', 'Acerta 18 quadros depois de começar', 'Acerta 12 quadros depois de começar (animação 1,5 vez mais rápida)')],
    'SIK': [([30], 'sempre', 'Golpe trocado', 'Rasteira comum', 'Solta o jutsu das sombras dele, mais fraco (5% da vida), sem gastar Chakra; no máximo 2 na tela'),
            ([26], 'aura', 'Kunai explosiva no fim', 'Golpe comum', 'Lança uma kunai explosiva, e ele recua')],
    'SIW': [([29], 'sempre', 'Projétil trocado', 'Solta kunais', 'Solta 2 balões')],
    'SAI': [([38], 'aura', 'Mais projéteis', 'Solta 6 projéteis', 'Solta 12 projéteis'),
            ([32, 33], 'aura', 'Solta tinta', 'Sem tinta', 'A tinta dele sai junto com o golpe')],
    'NRW': [([34, 35], 'aura', 'Leva até o rival', 'Ele fica no lugar', 'A shuriken carregada (segurar ○) leva ele para perto do rival quando acerta')],
    'KBW': [([0, 1], 'sempre', 'Deixa o rival lento', 'Só dano', 'O acerto deixa o rival lento por 20 s'),
            ([2, 3], 'sempre', 'Jutsu trocado', 'Jutsu das Almas Mortas, com dano', 'Jutsu do sono, do Hero 3: as penas fazem o rival dormir 6,7 s, sem dano. Pega na defesa, e bater não acorda'),
            ([2, 3], 'sempre', 'Kawarimi no sono', 'O jutsu trocado não fazia dormir', 'O rival não consegue usar Kawarimi enquanto dorme')],
    'HNB': [([30, 31], 'sempre', 'Dá para cancelar', 'A animação vai até o fim', 'Cancela com kunai ou back dash até o fim da animação')],
    'SSK': [([24], 'sempre', 'Dá para cancelar', 'A animação vai até o fim', 'Cancela com back dash depois de acertar')],
    'INW': [([2, 3], 'aura', 'Envenena', 'Sem veneno', 'Envenena por 10 s, no acerto e na defesa')],
    'SKN': [([2, 3], 'sempre', 'Jutsu trocado', 'Formação Mágica de Aniquilação', 'Portão do LVL 2 (Rashomon), que sai em 0,18 s')],
}

# Lista de 27/12/2026. Dano: (ações, novo ÷ original da tabela do golpe). Só entra aqui o golpe em que essa conta, sobre o dano
# medido em danos-medidos.json, confere com o que o Lab mediu no mod; o site soma a sequência com ela.
DANO = {
    'ASW': [([29, 39], 2.95 / 1.5), ([34], 4.29 / 3)], 'KRW': [([34, 42], 5.79 / 5)], 'GAW': [([35], 5.79 / 5)],
    'CYB': [([34, 35], 11 / 9), ([37, 43, 61], 1.1)], 'ITW': [([24, 25, 26, 27], .69)],
    'CHY': [([39], 4.4 / 1.5), ([29, 30], 1.31), ([36, 41], 1.1)], 'ORW': [([31, 32, 33], .813)],
    'SKR': [([28, 30, 32, 29, 31, 33], 1.39), ([35], 1.326)], 'DDR': [([26], .825)], 'KNW': [([37], 4 / 6)],
}
# Dano medido pelo Lab nas duas versões, quando a conta acima não serve: (ações, antes, depois).
DANO_LAB = {
    'GUW': [([3], '12,5%', '10,0%')], 'KIW': [([33], '3,3%', '4,4%')], 'NRT': [([33, 34], '2,8% no total', '4,7% no total, até 5,0%')],
    'SAI': [([30, 31], '3,6% no total', '5,0% no total'), ([32], '3,4%', '4,5%'), ([28, 38], '1,5%', '2,9% com as seis gotas de tinta (calculado)')],
    'CYB': [([40, 41], '5,4% no total', '7,2% no total, mais a batida no chão'), ([3], 'Cada agulha tira 0,5%', 'Cada agulha tira 0,66%')],
    'CHY': [([37], '1,5%', '2,9%'), ([38], '3,0%', '5,0%'), ([3], 'Cada agulha tira 0,5%', 'Cada agulha tira 0,66%')],
    'TNW': [([44], '3,0%, mais a batida no chão', '5,3%, mais a batida no chão')], 'SZW': [([31], '2,9%', '4,5%, de perto e de longe')],
    'TMW': [([37, 39], '9,7% no total', '5,0% no total, com a batida no chão')],
}
# Tempo do começo do golpe até acertar, em segundos: (ações, quando, antes, depois).
TEMPO = {
    'SIW': [([21], 'sempre', '0,13', '0,17')], 'INW': [([3], 'sempre', '1,03', '0,83')],
    'KIW': [([21], 'sempre', '0,23', '0,20'), ([30], 'sempre', '0,57', '0,47'), ([28], 'sempre', '0,47', '0,37')],
    'SNW': [([29], 'sempre', '0,37', '0,30'), ([24], 'sempre', '0,77', '0,67'), ([31], 'sempre', '0,57', '0,30')],
    'KRW': [([28], 'sempre', '0,40', '0,30')], 'TMW': [([21], 'sempre', '0,17', '0,20'), ([0], 'sempre', '0,23', '0,27')],
    'CYB': [([34], 'sempre', '0,30', '0,27'), ([35], 'sempre', '0,37', '0,30'), ([54], 'aura', '0,23', '0,20'), ([57], 'aura', '0,27', '0,23')],
    'ITW': [([28], 'sempre', '0,17', '0,20')], 'KSW': [([21], 'sempre', '0,27', '0,20'), ([27], 'sempre', '0,40', '0,27'), ([31], 'sempre', '0,40', '0,30'), ([29], 'sempre', '0,50', '0,37')],
    'DDR': [([30], 'sempre', '0,37', '0,30'), ([0], 'sempre', '0,50', '0,40')], 'CHY': [([31], 'sempre', '0,37', '0,30'), ([0], 'sempre', '0,57', '0,47')],
    'SCO': [([21], 'sempre', '0,17', '0,20')], 'JRW': [([31], 'sempre', '0,47', '0,37'), ([28], 'sempre', '0,30', '0,23')],
    'TNW': [([44], 'sempre', '0,47', '0,37'), ([21], 'sempre', '0,30', '0,23')], 'YMT': [([21], 'sempre', '0,23', '0,20')],
    'SZW': [([35], 'sempre', '0,30', '0,23'), ([3], 'sempre', '0,73', '0,60'), ([27], 'sempre', '0,73', '0,57')],
    'ORW': [([28], 'sempre', '0,37', '0,33'), ([0], 'sempre', '0,50', '0,40')], 'KBW': [([28, 32], 'sempre', '0,23', '0,20'), ([30], 'sempre', '0,40', '0,33')],
}
SEM_Q, COM_Q = 'O □ não corta o golpe', 'O □ corta o golpe de 0,17 s depois do impacto até o fim, acertando ou não'
Q = lambda lista, antes=SEM_Q, depois=COM_Q: (lista, 'sempre', 'Cancela com □', antes, depois)
DERRUBA = lambda lista, quando='sempre': (lista, quando, 'Derruba', 'O rival não cai', 'O golpe derruba o rival')
for _c, _lista in {
    'ASW': [Q([34, 37])], 'DDR': [Q([29, 33, 34])], 'SNW': [Q([28, 36]), ([29], 'sempre', 'Alcança mais longe', 'Alcance normal', 'Os insetos chegam 1,5 vez mais longe')], 'SKR': [Q([32, 33]), ([2], 'sempre', 'Sai mais rápido', 'Velocidade normal', '25% mais rápido')],
    'SSK': [Q([32, 33]), DERRUBA([29])],
    'KSW': [Q([3], depois='O □ corta desde o começo até o fim, em 2,87 s')], 'ORW': [Q([3], depois='O □ corta de 0,87 s até o fim, em 2,67 s'), ([21], 'sempre', 'Sai mais rápido', 'Velocidade normal', 'Acerta em 0,27 s, 25% mais rápido'),
            ([31, 32, 33], 'sempre', 'Queda', 'O rival quica em todo golpe', 'Só o último derruba e quica. O 1º levanta o rival, que não consegue defender antes do 2º')],
    'HNW': [Q([3], 'O □ só corta no começo', 'O □ corta também de 1,37 s até o fim, em 2,77 s'), ([39], 'sempre', 'Empurra menos na defesa', 'Empurra longe quem defende', 'Os dois ficam bem perto depois da defesa')],
    'JRW': [Q([31], depois='O □ corta de 0,53 s em diante')], 'ITW': [Q([32], 'O □ corta do começo até 0,57 s', 'O □ só corta de 0,33 a 0,57 s')],
    'SIW': [Q([31], 'O □ corta o golpe', 'O □ não corta mais o golpe'), Q([32], 'O □ corta o golpe', 'O □ só corta no fim do golpe, depois de 0,77 s')],
    'GUW': [([21], 'sempre', 'Não emenda nele mesmo', 'O 1º ○ emendava em outro 1º ○', 'O rival tem 0,07 s para defender entre um 1º ○ e outro. ○○ e ○○○ continuam emendando')],
    'KRW': [DERRUBA([39, 44]), ([31, 32], 'sempre', 'Alcança mais longe', 'O clone acerta duas vezes até 220 de distância', 'O clone acerta duas vezes até 300 de distância'),
            ([3], 'sempre', 'Não pega quem levanta', 'Saía com o rival no chão e pegava quando ele levantava', 'Não sai com o rival deitado ou levantando: vira o ○ comum, sem gastar Chakra')],
    'GAW': [([28], 'sempre', 'Alcança mais longe', 'Até 500 de distância', 'Até 625 de distância, 25% a mais')],
    'KIW': [([30], 'aura', 'Sai mais rápido', 'Acerta em 0,57 s sem a aura', 'Acerta em 0,30 s')],
    'CYB': [DERRUBA([57], 'aura')], 'CHY': [([31], 'sempre', 'Vantagem na defesa', 'Sobra 0,17 s quando quebra a defesa', 'Sobra 0,40 s quando quebra a defesa'), ([32], 'sempre', 'Queda', 'O rival não quica', 'O rival quica')],
    'SCO': [([28], 'sempre', 'Não derruba mais', 'O golpe derruba o rival', 'Só o ↓○○ derruba')], 'KBW': [DERRUBA([33])],
    'TNW': [([39], 'aura', 'Sai mais rápido', 'Velocidade normal', '25% mais rápido depois que agarra')],
    'SZW': [DERRUBA([32]), ([29], 'sempre', 'Envenena', 'Sem veneno', 'As agulhas do ○ carregado envenenam por 0,5 s'), ([3], 'sempre', 'Veneno mais curto', 'Veneno normal', 'O veneno dura 33% menos')],
    'SAI': [([33], 'sempre', 'Tinta mais forte', 'Cada gota tira 0,25%', 'Cada gota tira 0,48%')],
}.items():
    A_MAO.setdefault(_c, []).extend(_lista)

# Mudanças de 27/12 (depois da primeira lista) e de 28/12/2026.
DANO.update({
    'TYO': [([34], 1.264)], 'HNB': [([36], 2), ([39], 1.387)], 'ANK': [([33], 1.57), ([36], 1.567)], 'FIR': [([34, 40], 2)], 'SEC': [([28], 1.373), ([29], 4 / 3)],
    'SKN': [([28], 1.435)], 'TYY': [([21, 22], 1.5), ([27], 2), ([28], 3), ([29], 2.25), ([32], 2.22), ([33], 3.5), ([35], 1.154)],
    'KHM': [([30, 32, 36, 38], 1.112)], 'KDM': [([28, 32], 1.72), ([34], 1.687), ([35, 36, 37, 38, 41, 42], 1.3)], 'JRB': [([33], 1.767), ([38], 1.192), ([39], 2.74)],
    'HAK': [([28], 2), ([32], 1.253), ([33], 1.25)],
})
DANO_LAB.update({
    'KHM': [([25], '3,0%', '5,2% solto antes e 6,6% com a carga cheia'), ([34], '2,9%', '4,7%')], 'TYY': [([36], '2,7%', '3,2%')],
})
TEMPO.update({
    'INO': [([31], 'sempre', '0,43', '0,35')], 'KIB': [([21], 'sempre', '0,23', '0,20')],
    'HNB': [([21], 'sempre', '0,20', '0,17'), ([31], 'sempre', '0,47', '0,38'), ([28], 'sempre', '0,30', '0,23'), ([32], 'aura', '0,50', '0,30')],
    'ANK': [([33], 'sempre', '0,43', '0,38'), ([21], 'sempre', '0,27', '0,23'), ([31], 'sempre', '0,47', '0,38')], 'FIR': [([31], 'sempre', '0,35', '0,30')],
    'KNK': [([30], 'sempre', '0,47', '0,37')], 'TMR': [([22], 'sempre', '0,53', '0,43'), ([29], 'sempre', '0,40', '0,33')],
    # No Zabuza, a ação 1 é o jutsu de tela e a 2, o de cena.
    'ZBZ': [([22], 'sempre', '0,53', '0,43'), ([23], 'sempre', '0,50', '0,43'), ([30], 'sempre', '0,37', '0,30'), ([28], 'sempre', '0,30', '0,27'), ([1], 'sempre', '0,70', '0,55'), ([2], 'sempre', '0,48', '0,38')],
})
CARGA = lambda x, y: ([3], 'sempre', 'Carrega mais rápido', f'A barra de segurar ○ enche em {x} s', f'A barra de segurar ○ enche em {y} s')
for _c, _lista in {
    'NRW': [CARGA('1,00', '0,73')], 'FOU': [CARGA('1,00', '0,73'), ([23], 'sempre', 'Combo sem folga', 'O rival ficava solto 0,33 s entre o 2º e o 3º ○', 'O rival não fica mais solto entre os golpes do ○○○')],
    'SKW': [CARGA('1,00', '0,73')], 'SSW': [CARGA('1,60', '1,17')], 'SSK': [CARGA('1,10', '0,83')], 'KKW': [CARGA('1,10', '0,83')],
    'TYO': [Q([27, 28], 'O □ só corta no meio do golpe')], 'INO': [DERRUBA([30])],
    'KIB': [([3], 'aura', 'Garras azuis', '8 acertos', 'Garras azuis giram em volta dele: 15 acertos')],
    'HNT': [([1], 'sempre', 'Sai de dentro dos combos', 'Nenhum combo cortava com o jutsu', 'Os combos cortam com este jutsu'), ([1], 'sempre', 'Invencível no começo', 'O golpe do rival interrompe', 'Fica invencível no primeiro 1 s')],
    'HNB': [Q([24, 25, 26]), ([27], 'sempre', 'Sai com back dash', 'A animação vai até o fim', 'O back dash corta o golpe em 0,57 s, logo depois de quebrar a defesa')],
    'ANK': [([3], 'sempre', 'Sai mais rápido', 'Velocidade normal', '25% mais rápido, no chão e no ar')],
    'FIR': [Q([34, 35])], 'SEC': [Q([28, 29])],
    'GAR': [DERRUBA([33]), ([43], 'sempre', 'Derruba', 'O rival não cai', 'O golpe derruba o rival e joga na parede')],
    'KMM': [Q([33], 'O □ corta de 0,37 s em diante', 'O □ só corta de 0,63 s até o fim, depois do terceiro acerto')],
    'SKN': [DERRUBA([29]), (seq(24, 27), 'sempre', 'Combo sem folga', 'O rival se soltava entre o 3º ○ e o último golpe', 'O último golpe entra, também em quem defende')],
    'SKV': [([35], 'sempre', 'Agarra quem defende', 'A defesa segura o agarrão', 'Agarra também quem defende')],
    'ZBZ': [Q([39, 40]), Q([1], depois='O □ corta desde o começo')],
    'HAK': [DERRUBA([29]), Q([31]), ([21], 'sempre', 'Não emenda nele mesmo', 'O 1º ○ emendava em outro 1º ○', 'O rival fica livre antes do próximo 1º ○. O ○○ continua emendando'),
            ([27], 'sempre', 'Sai mais rápido', 'Velocidade normal', '25% mais rápido'), ([2], 'sempre', 'Sai mais rápido', 'Velocidade normal', '15% mais rápido')],
    'DDR': [([22], 'sempre', 'Pássaro mais fraco', 'O pássaro rebate todos os projéteis', 'O pássaro rebate 3 projéteis e explode no 4º'),
            ([22], 'sempre', 'Demora mais a defender', 'Parando no ○○, defende em 0,63 s', 'Parando no ○○, defende em 1,07 s')],
    'SCO': [([26], 'sempre', 'Aceita Kawarimi', 'A fumaça não deixava o rival escapar', 'O rival pode escapar da fumaça, e sai sem veneno')],
    'SIW': [([46], 'sempre', 'Aceita Kawarimi', 'Da 2ª sombra em diante, o rival não escapava', 'O rival pode escapar de todas as sombras')],
}.items():
    A_MAO.setdefault(_c, []).extend(_lista)

# A barra de segurar ○ usa a mesma rotina nestes jutsus também. Tempos calculados pela tabela de cada jutsu, sem medir no jogo.
for _acao, _antes, _depois, _codigos in [(3, '1,03', '0,77', 'NRT NRV JRW NEW'), (1, '1,03', '0,77', 'HKG'), (3, '1,13', '0,87', 'SSV ASW GAV'),
                                         (3, '1,27', '0,93', 'DDR'), (3, '1,50', '1,13', 'KDV'), (3, '2,03', '1,50', 'NWV')]:
    for _c in _codigos.split():
        A_MAO.setdefault(_c, []).append(([_acao], *CARGA(f'cerca de {_antes}', f'cerca de {_depois}')[1:4], f'A barra de segurar ○ enche em cerca de {_depois} s (calculado)'))

# Golpes trocados: nome novo e dano no mod, no formato de R1_DANO (None = sem dano). tag = etiqueta própria na lista.
# Dano do PTS Shikamaru e do Sakon/Ukon: awakenings_pedidos_time_20261224.json. Kawarimi no sono: Eduardo, 26/12/2026.
TROCADOS = {
    ('KBW', 'Jutsu trocado'): {'name': 'Jutsu do sono', 'damage': None},
    ('KBW', 'Kawarimi no sono'): {'tag': 'Mod: Sem Kawarimi durante o sono'},
    ('SKN', 'Jutsu trocado'): {'name': 'Portão Rashomon', 'damage': (12.5, 12.5, '24/12', None)},
    ('SIK', 'Jutsu trocado'): {'name': 'Mergulho de Sombra Explosivo Aprimorado', 'damage': (10, 10, '24/12', None)},
    ('SIK', 'Golpe trocado'): {'name': 'Mergulho de Sombra Explosivo, mais fraco', 'damage': (5.5, 5.9, '24/12', 'Dano de cada armadilha.')},
}

REMOVIDOS = {
    'DDR': (seq(42, 45), 'Modo pássaro', 'O Awakening não transforma mais o Deidara em pássaro, então este golpe não sai no mod.'),
    'TYW': (seq(43, 55), 'Modo gigante', 'O TS Chouji não vira mais gigante no Awakening, então este golpe não sai no mod.'),
    'GAW': (seq(44, 47), 'Modo flutuante', 'O TS Gaara não flutua mais no Awakening, então este golpe não sai no mod.'),
}

# Tipo do R1, para o filtro da página do R1.
R1_TIPO = {
    'Golpe emprestado': 'JRB KDM KMM TYO TYW GAR SSK SKN SCO SSW TYY NRT',
    'Counter': 'ROC SIW',
    'Projétil ou item': 'ASW DDR SAI SIK SNW TEN TEW KHM',
    'Golpe próprio': 'JRW KIB ROW ZBZ HNB FIR',
    'Atrapalha o rival': 'HAK KBW SZW',
    'Teleporte': 'FOU KRW',
    'Escudo': 'TMW',
    'Cura e limpeza': 'SKR SKW INO INW TNW',
    'Ajudante ou área': 'CHY NRW GAW YMT',
    'Reforço': 'KIW',
    'Jutsu próprio': 'KKW',
    'Troca de postura': 'CYB',
}
TIPO = {c: t for t, lista in R1_TIPO.items() for c in lista.split()}
# Golpe que o R1 usa: (personagem dono do golpe, ação).
R1_GOLPE = {
    'JRB': ('JRV', 31), 'KDM': ('KDV', 3), 'KMM': ('KMV', 32), 'TYO': ('TOV', 3), 'TYW': ('TOV', 3), 'GAR': ('GAV', 31), 'HNB': ('HNB', 33), 'KIB': ('KIB', 27), 'ROW': ('ROW', 3), 'ZBZ': ('ZBZ', 27), 'FIR': ('FIR', 27),
    'ROC': ('ROV', 3), 'SSK': ('SSV', 30), 'SKN': ('SKV', 36), 'SCO': ('SCV', 3), 'SSW': ('ITW', 3), 'TYY': ('TYV', 33), 'NRT': ('NRV', 34),
    'SIW': ('SIW', 27), 'KRW': ('KRW', 27), 'KKW': ('KKW', 21), 'DDR': ('DDR', 30), 'JRW': ('JRW', 27), 'SZW': ('SZW', 27),
}
# Nome curto na lista de golpes. Quem não está aqui usa o nome do golpe de R1_GOLPE.
R1_NOME = {
    'ASW': 'Item especial dele', 'SAI': 'Ratos, pássaros e tinta', 'SNW': 'Insetos que tiram Chakra', 'YMT': 'Espinhos de madeira', 'ROW': 'Dynamic Entry', 'TMW': 'Escudo contra projéteis', 'CYB': 'Troca de postura', 'DDR': 'Dois pássaros', 'HAK': 'Pausa no rival',
    'KBW': 'Agulhas que paralisam', 'KHM': 'Item sorteado', 'TEN': 'Arremesso de item sorteado', 'TEW': 'Arremesso de item sorteado', 'INO': 'Limpar debuffs', 'SKR': 'Limpar debuffs',
    'INW': 'Limpar debuffs', 'SKW': 'Limpar debuffs', 'SIK': 'Três balões com bombas', 'CHY': 'Limpar debuffs e chamar a TS Sakura',
    'GAW': 'Chuva de lanças de areia', 'KIW': 'Bônus em dobro', 'NRW': 'Clone do Taunt', 'TNW': 'Cura de 20%', 'FOU': 'Ida às costas do rival',
}
# Dano do R1 medido no mod, em % da vida do rival: (menor, maior, dia da medição, observação).
# Fontes no Lab: DISCOVERY_PROPOSTA_AWAKENINGS.md, awakenings_pedidos_time_20261224.json e KABUTO_KIBA_PNACH_20261226.md.
# O ataque na aura destes personagens não mudou depois da medição. Quem não está aqui nem em R1_SEM_DANO aparece como "não medido".
R1_DANO = {
    'DDR': (2.8, 11.2, '22/12', 'De perto, de 9,3% a 11,2%. De longe, 2,8%.'), 'SIK': (.6, 2.6, '22/12', 'Cada bomba tira 0,64%, e acertam de 1 a 4, conforme a distância.'),
    'TYO': (12.5, 12.5, '22/12', None), 'SKN': (10.4, 10.4, '23/12', None), 'KDM': (8.9, 10.1, '24/12', None), 'KRW': (7, 9.1, '24/12', None), 'ROC': (12.5, 12.5, '24/12', 'Dano de cada counter que pega.'),
    'GAR': (2.4, 3.9, '24/12', 'Acerta de 3 a 5 vezes. Na defesa, não tira vida.'), 'GAW': (9, 10, '27/12', 'Dano de cada chuva.'),
    'TYY': (6.4, 6.8, '24/12', None), 'TYW': (11.8, 13.75, '24/12', None), 'SCO': (3, 6, '26/12', 'Muda com o rival: 6,0% no Asuma e 3,0% na TS Temari.'),
    'KBW': (5.2, 11.5, '26/12', 'No meio da tela, 5,2%. No canto, até 11,5%.'), 'ASW': (5, 5, '27/12', 'Tira o mesmo de quem defende.'), 'JRW': (7.2, 7.2, '27/12', 'Na defesa, não tira vida.'),
    'SAI': (2.8, 2.8, '27/12', 'Na defesa, 1,9%.'), 'SZW': (5.5, 5.5, '27/12', 'Na defesa, 2,75%. No uso que acaba com a aura, 3,75%.'),
    'KIB': (3, 3.3, '28/12', None), 'YMT': (5.5, 5.5, '27/12', None), 'ROW': (6.6, 6.6, '27/12', 'Mais 2,2% da batida na parede. Na defesa, 3,3%.'),
    'ZBZ': (11.7, 11.7, '27/12', 'Na defesa, 2,9%. No uso que acaba com a aura, 5,8%.'), 'HNB': (12.2, 12.2, '27/12', 'Mais 2,2% da batida na parede. Na defesa, só quebra.'),
    'FIR': (10.3, 10.3, '27/12', 'Mais 2,2% da batida na parede. No uso que acaba com a aura, 6,9%.'),
}
# O que o registro mediu e a ficha não diz.
R1_EXTRA = {'SNW': 'Acerta também quem defende e tira 3,1 pontos de Chakra em 5 s.', 'JRW': 'Cada golpe leva 1,7 s.'}
R1_SEM_DANO = 'TMW CYB HAK INO SKR INW SKW KIW TNW FOU'.split()
# O mesmo golpe no jogo original, para quem ainda não tem medição no mod: (dono, sequência, quantos golpes dela o R1 faz).
R1_ORIGINAL = {'JRB': ('JRV', '30-31', 2), 'KMM': ('KMV', '32-33', 1), 'NRT': ('NRV', '34-35', 2), 'SSK': ('SSV', '30-31', 1), 'SSW': ('ITW', '3', 1), 'SIW': ('SIW', '27-29', 2)}
# R1 que a equipe ainda está ajustando: {código: texto}. Fica fora do site até fechar.
R1_EM_REVISAO = {}

# Quem usa no mod a aura de outro: o original vem da aura própria no ELF japonês (efeitos 65, 84 e 59), não da emprestada.
AURA_PROPRIA = {
    'DDR': {'Ataque': '+50%', 'Dano que leva': '-25%', 'Velocidade': 'normal', 'Altura do pulo': '+25%', 'Lançamento': 'normal', 'Chakra ao longo da aura': '-1 barra', 'Transformação': 'vira pássaro'},
    'TYW': {'Ataque': '+60%', 'Dano que leva': '-25%', 'Velocidade': 'normal', 'Lançamento': '+50%', 'Tamanho do corpo': '3 vezes maior', 'Chakra ao longo da aura': '-1 barra', 'Repele projéteis': 'o tempo todo', 'Transformação': 'vira gigante'},
    'GAW': {'Ataque': '+50%', 'Dano que leva': '-25%', 'Velocidade': 'normal', 'Altura do pulo': '+25%', 'Lançamento': '+25%', 'Dano através da defesa': 'nada', 'Chakra ao longo da aura': '-1 barra', 'Transformação': 'flutua'},
}
SEM_AURA_NO_JOGO = {'GAR', 'SCO'}
UM_SO = 'ANK CYB FOU GUW HNB HNT KHM KRW ROW SAI SEC SSW SZW TNW YMT'.split()

TRANSFORMA = 'JRB KDM KMM TYO GAR NRT NRW ROC SSK SKN SCO TYY'.split()
CUSTO_KAWARIMI = {'GUW': 1.25, 'TMW': 1.25, 'ROW': 1.25, 'SIW': 1.25, 'KMM': 1.35, 'ITW': 1.5, 'INW': 1.5}
EXTRAS = {'SIK': [('Shuriken do chão', 'Acerta em 0,77 s', 'Acerta em 0,63 s')], 'TYO': [('Volta do x-dash', 'Normal', '25% menor')], 'KDM': [('Dano da kunai comum', 'Normal', '31% maior')],
          'GAR': [('Corrida', 'Velocidade 357', 'Velocidade 414'), ('Força do pulo', '13,5', '13,75')],
          'SCH': [('Defesa base', '1.000', '600'), ('Efeito negativo de itens', 'Não pega', 'Pega')],
          'TEN': [('Kunai comum na barra', 'Não havia barra', 'Enche como um golpe')], 'TEW': [('Kunai comum na barra', 'Não havia barra', 'Enche como um golpe')]}

pct = lambda x: f'{x:+.0f}%'.replace('+0%', '0%').replace('-0%', '0%')
br = lambda x: f'{x:g}'.replace('.', ',')


def valor(texto):
    """'×1,5 (+50%)' -> 1.5; texto sem número -> None."""
    m = re.match(r'×([\d,]+)', texto)
    return float(m[1].replace(',', '.')) if m else None


def mult(texto):
    v = valor(texto)
    return texto if v is None else 'normal' if v == 1 else pct((v - 1) * 100)


def atributos(aura):
    saida = []
    for nome, (depois, antes) in aura.items():
        rotulo = {'Lançamento do rival': 'Lançamento', 'Dano que passa pela defesa': 'Dano através da defesa', 'Vida ao longo da aura': 'Vida ao longo da aura'}.get(nome, nome)
        if nome in ('Ataque', 'Dano que leva', 'Velocidade', 'Altura do pulo', 'Lançamento do rival', 'Avanço do pulo', 'Recarga de Chakra'):
            a, d = mult(antes), mult(depois)
        elif nome in ('Dano que passa pela defesa', 'Vida ao longo da aura', 'Vida ao ligar'):
            limpa = lambda t: 'nada' if t in ('0%', 'nada') else t
            a, d = limpa(antes), limpa(depois)
        elif nome == 'Chakra infinito':
            a, d = antes, depois
        elif nome in ('Chakra ao ligar', 'Chakra ao longo da aura', 'Chakra ao acabar'):
            barra = lambda t: 'nada' if not re.fullmatch(r'-?\d+', t) else ('enche' if t == '15' else 'zera' if t == '-15' else ('+' if int(t) > 0 else '') + br(int(t) / 5) + ' barra')
            a, d = barra(antes), barra(depois)
            if nome == 'Chakra ao longo da aura' and depois == '15':
                d = '+3 barras'
        elif nome == 'Tamanho do corpo':
            a, d = antes.split(',')[0] + ',' + antes.split(',')[1] if ',' in antes else antes, depois.split(', só')[0]
        elif nome in ('Escudo em volta do corpo', 'Repele projéteis', 'Chakra tirado do rival por golpe', 'Câmera lenta', 'Veneno em cada golpe'):
            if nome == 'Veneno em cada golpe':
                a, d = 'envenena por 2 s', 'envenena por 1 s'
            else:
                a, d = (depois if antes == 'igual' else antes), depois
        else:
            continue
        if a == d and a in ('normal', 'nada', 'não'):
            continue
        saida.append([rotulo, a, d])
    return saida


def acts(texto):
    return [int(n) for grupo in re.findall(r'\(ACTs? ([\d, ]+)\)', texto) for n in grupo.split(',')]


def chakra(codigo, act):
    a = acoes[codigo].get(act)
    return a[CHAKRA] if a else 0


def custo(codigo, lista, conta, quando='aura'):
    grupos = []
    for par in ([0, 1], [2, 3]):
        ids = [i for i in lista if i in par and i in acoes[codigo]]
        antes = max((chakra(codigo, i) for i in ids), default=0)
        if antes:
            novo = {'acts': ids, 'when': quando, 'label': 'Custo de Chakra', 'before': br(round(antes, 2)), 'after': br(round(conta(antes), 2))}
            if grupos and grupos[0]['before'] == novo['before']:
                grupos[0]['acts'] += ids
            else:
                grupos.append(novo)
    return grupos


def golpe(codigo, grupo, prop, texto):
    """Linha das tabelas 'Golpes na aura' e 'Com ou sem aura' -> marcas por golpe."""
    quando = 'aura' if grupo == 'Golpes na aura' else 'sempre'
    ids = acts(texto)
    um = lambda rotulo, antes, depois, lista=None: [{'acts': ids if lista is None else lista, 'when': quando, 'label': rotulo, 'before': antes, 'after': depois}]
    if prop == 'Quebra a defesa' and codigo == 'SCH':
        return [{'acts': ids, 'when': 'sempre', 'label': 'Quebra só na aura', 'before': 'Quebra a defesa sempre', 'after': 'Só quebra a defesa com o Awakening ligado'}]
    if prop == 'Quebra a defesa':
        return um(prop, 'Não quebra a defesa', prop)
    if prop == 'Agarra também quem defende':
        return um('Agarra quem defende', 'A defesa segura o agarrão', 'Agarra também quem defende')
    if prop == 'Repele projéteis' and ids:
        return um(prop, 'Kunais e itens acertam', 'Kunais e itens quicam durante o golpe')
    if prop == '1 de Chakra a menos':
        return custo(codigo, ids, lambda x: x - 1)
    if prop == 'Chakra pela metade':
        return custo(codigo, ids, lambda x: x / 2)
    if prop == 'Custa 1 de Chakra':
        return custo(codigo, ids, lambda x: 1)
    if prop == 'Armadura':
        if 'no golpe do R1' in texto:
            return []
        regra = texto.rsplit(': ', 1)[-1]
        if 'todo golpe e jutsu' in texto:
            ids = [i for i in acoes[codigo] if (i < 4 or 21 <= i <= 62) and i not in REMOVIDOS.get(codigo, ([],))[0]]
        return um('Armadura', 'Qualquer golpe interrompe', regra[0].upper() + regra[1:], ids)
    if prop.startswith('Cada acerto vira dois'):
        return um('Dois acertos', 'Um acerto', 'Cada acerto vira dois, com o dano dividido entre eles')
    if prop.startswith('Kawarimi do rival em 1 de cada'):
        return um('Kawarimi na aura', 'Regra normal do golpe', 'Sorteio de ' + prop.split('em ')[1].replace('1 de cada', '1 em'))
    if prop.startswith('Junta os acertos') and codigo == 'FIR':
        return um('Menos acertos', f'Até {max(acoes[codigo][i][HITS] for i in ids)} acertos', 'Três acertos, em 0,27, 0,37 e 0,47 s, com o dano todo')
    if prop.startswith('Velocidade do →○') or prop.startswith('Avanço do →○'):
        return []  # está em TEMPO
    if prop.startswith('Acerta uma vez só'):
        return um('Um acerto só', f'Até {max(acoes[codigo][i][HITS] for i in ids)} acertos', 'Um acerto, com o dano todo')
    if prop == 'Rival não usa Kawarimi':
        quando = 'sempre'  # a ficha diz "com ou sem aura"
        return um('Sem Kawarimi', 'O rival pode usar Kawarimi', 'O rival não consegue usar Kawarimi')
    if prop == 'Acerta quem está caído':
        return um('Acerta caído', 'Não acerta quem está caído', 'Acerta também quem está caído')
    if prop.startswith('Dano do golpe que ativa o counter'):
        return um('Counter com dano', 'Quem usa não leva o dano do golpe', 'Quem usa leva 80% do dano do golpe que ativou o counter', [COUNTER[codigo]])
    if prop.startswith('Janela do counter de jutsu'):
        ids = [{'NEW': 1, 'HNB': 3, 'SIW': 0}[codigo]]
        return um('Counter mais rápido', 'Do quadro 10 ao 24' if codigo == 'HNB' else 'Demora a valer', 'Do quadro 1 ao 28' if codigo == 'HNB' else 'Vale desde o 1º quadro', ids)
    if prop.startswith('Custo dos jutsus counter'):
        return um('Custo de Chakra', '3, mesmo errando', '3, só se o counter pegar', [{'NEW': 1, 'HNB': 3}[codigo]])
    if prop.startswith('Dano na defesa dobrado'):
        return um('Dano na defesa', '50% do dano passa', 'O dobro do dano passa pela defesa', [3, 38])
    if prop == '↓↓○ trocado' and codigo == 'SIK':
        return um('Jutsu trocado', 'Mergulho de Sombra Explosivo', 'O jutsu do TS Shikamaru, Mergulho de Sombra Explosivo Aprimorado', [3])
    TRATADOS.add(prop)
    return []


COUNTER = {'SIK': 27, 'SIW': 27, 'INO': 28, 'SCH': 27, 'SKV': 28}
TRATADOS = set()


def ler_fichas():
    texto = (VAL / 'AWAKENINGS_ATUAL.md').read_text(encoding='utf-8')
    commit = subprocess.run(['git', '-C', str(LAB), 'log', '-1', '--format=%h %cs'], capture_output=True, text=True, check=True).stdout.split()
    regra = re.search(r'\*\*Regra geral:\*\* (\d+) comandos, SHA-256 \(LF\) `(\w+)`', texto)
    fonte = {'commit': commit[0], 'date': commit[1], 'commands': int(regra[1]), 'sha256': regra[2]}
    partidas = {}
    for linha in texto.split('## Resumo')[1].split('## Fichas')[0].splitlines():
        celulas = [c.strip() for c in linha.strip('|').split('|')]
        if len(celulas) == 8:
            partidas[celulas[0]] = celulas[3]
    fichas = {}
    for bloco in re.split(r'\n### ', texto.split('## Fichas')[1])[1:]:
        titulo, corpo = bloco.split('\n', 1)
        nome, codigo = re.fullmatch(r'(.+) \((\w{3})\)', titulo.strip()).groups()
        frases, nivel = {}, None
        for rotulo, frase in re.findall(r'^- \*\*(.+?):\*\* (.+)$', corpo, re.M):
            nivel = re.match(r'\*\*(Mais \w+)\.\*\* ', frase)
            frases.setdefault(rotulo, []).append((nivel[1] if nivel else None, re.sub(r'^\*\*Mais \w+\.\*\* ', '', frase)))
        tabelas = []
        for aba in corpo.split('<details>')[1:]:
            linhas = [[c.strip() for c in l.strip().strip('|').split(' | ')] for l in aba.splitlines() if l.startswith('| ') and not l.startswith('| Grupo')]
            tabelas.append([l for l in linhas if len(l) >= 4])
        fichas[codigo] = {'nome': nome, 'frases': frases, 'tabelas': tabelas, 'partida': partidas}
    return fonte, fichas


def limpar(frase):
    return re.sub(r' \((código|guia)\)', lambda m: {'código': '', 'guia': GUIA}[m[1]], frase)


def personagem(codigo, f):
    niveis = ['Mais fraco', 'Mais forte'] if len(f['tabelas']) == 2 else [None]
    ficha = {'auras': [], 'effects': [], 'moves': []}
    for nivel, linhas in zip(niveis, f['tabelas']):
        g = lambda grupo: {l[1]: (l[2], l[3]) for l in linhas if l[0] == grupo}
        barra, aura = g('Barra'), g('Aura')
        livre = 'livre' in barra['Pontos para ligar'][0]
        original = aura['Duração na ficha do jogo'][1]
        partida = f['partida'].get(f['nome'] + (f' ({nivel.lower()})' if nivel else ''))
        lista = atributos(aura)
        if codigo == 'TYW':
            lista = [[n, a, '1,25 vez maior'] if n == 'Tamanho do corpo' else [n, a, d] for n, a, d in lista]
        if codigo in AURA_PROPRIA:
            agora = {n: d for n, _, d in lista}
            zero = lambda n: 'normal' if n in ('Ataque', 'Dano que leva', 'Velocidade', 'Altura do pulo', 'Lançamento') else 'nada'
            lista = [[n, a, agora.pop(n, 'não' if n == 'Transformação' else zero(n))] for n, a in AURA_PROPRIA[codigo].items()]
            assert not agora, agora
        if codigo in SEM_AURA_NO_JOGO:
            lista = [[n, '—', d] for n, a, d in lista if d not in ('normal', 'nada', 'não')]
        if codigo == 'TYO':
            lista = [[n, '1,5 vez maior', '1,5 vez maior'] if n == 'Tamanho do corpo' else [n, a, d] for n, a, d in lista]
        ficha['auras'].append({'label': nivel, 'effect': int(re.match(r'\d+', barra['Efeito da aura'][0])[0]), 'free': livre,
                               'cost': None if livre else int(barra['Pontos para ligar'][0]), 'duration': None if livre else int(re.match(r'\d+', barra['Duração'][0])[0]),
                               'duration0': None if codigo in SEM_AURA_NO_JOGO else 'sem fim' if 'sem fim' in original else original.split(' (')[0], 'perFight': None if livre else partida,
                               'limit': None if barra['Máximo por luta'][0] == 'sem limite' else int(barra['Máximo por luta'][0]), 'attrs': lista})
    for rotulo in ('Efeitos', 'Golpes e jutsus', 'Com ou sem aura', 'Vida', 'Chakra'):
        for nivel, frase in f['frases'].get(rotulo, []):
            ficha['effects'].append({'group': rotulo, 'level': nivel, 'text': limpar(frase)})
    taxa = f['frases']['Custo de usar'][0][1].rstrip('.')
    ficha['fee'] = None if taxa == 'Nenhum' else taxa
    r1 = f['frases']['R1'][0][1]
    if codigo in R1_EM_REVISAO:
        ficha['r1'] = {'text': R1_EM_REVISAO[codigo], 'uses': None, 'spend': None, 'type': 'Em revisão', 'review': True}
    elif r1 != 'Não tem.':
        t = {l[1]: l[2] for l in f['tabelas'][0] if l[0] == 'R1'}
        curto = re.sub(r' (Até \d+ usos por aura; cada um gasta .+?\)\.|\d+ usos por aura, sem gastar a barra\.|1 uso, que gasta a aura toda\.)', '', r1)
        ficha['r1'] = {'text': limpar(curto) + (' ' + R1_EXTRA[codigo] if codigo in R1_EXTRA else ''), 'uses': int(t['Usos por aura']) if 'Usos por aura' in t else None,
                       'spend': t.get('Cada uso gasta', '').replace('até ', '') or None, 'type': TIPO[codigo], 'review': False}
        if codigo in R1_GOLPE:
            dono, act = R1_GOLPE[codigo]
            ficha['r1']['move'] = {'code': dono, 'act': act}
        ficha['r1']['name'] = R1_NOME.get(codigo)
        assert ficha['r1']['name'] or 'move' in ficha['r1'], codigo
        if codigo in R1_SEM_DANO:
            ficha['r1']['damage'] = {'none': True}
        elif codigo in R1_DANO:
            menor, maior, dia, nota = R1_DANO[codigo]
            ficha['r1']['damage'] = {'min': menor, 'max': maior, 'date': dia, 'note': nota}
        if codigo in R1_ORIGINAL:
            dono, chave, golpes = R1_ORIGINAL[codigo]
            ficha['r1']['original'] = {'code': dono, 'key': chave, 'stages': golpes}
    for linhas in f['tabelas']:
        for l in linhas:
            if l[0] in ('Golpes na aura', 'Com ou sem aura'):
                ficha['moves'] += [m for m in golpe(codigo, l[0], l[1], l[2]) if m['acts'] and m not in ficha['moves']]
    return ficha


def ajustes(dados):
    """Tempo e dano da lista de 27/12."""
    num = lambda t: float(t.replace(',', '.'))
    for c, lista in TEMPO.items():
        dados[c]['moves'] += [{'acts': a, 'when': q, 'label': 'Sai mais rápido' if num(y) < num(x) else 'Sai mais devagar', 'before': f'Acerta em {x} s', 'after': f'Acerta em {y} s'} for a, q, x, y in lista]
    medidos = ler(SITE / 'data/danos-medidos.json')['moves']
    pc = lambda v: f'{int(v * 100 + .5 + 1e-6) / 100:.2f}%'.replace('.', ',')  # arredonda como o site
    for c, lista in DANO.items():
        dados[c]['scale'] = {}
        for ids, fator in lista:
            grupos = {}
            for i in ids:
                dados[c]['scale'][i] = round(fator, 4)
                valores = [m[0][chave.split('-').index(str(i))][1] for chave, m in sorted(medidos[c].items(), key=lambda x: len(x[0])) if str(i) in chave.split('-')]
                antes = valores[0] if valores else acoes[c][i][DANO_GRAVADO] * 100
                grupos.setdefault((pc(antes) + ' neste golpe', pc(antes * fator)), []).append(i)
            dados[c]['moves'] += [{'acts': a, 'when': 'sempre', 'label': 'Dano', 'before': x, 'after': y} for (x, y), a in grupos.items()]
    for c, lista in DANO_LAB.items():
        dados[c]['moves'] += [{'acts': a, 'when': 'sempre', 'label': 'Dano', 'before': x, 'after': y, 'lab': True} for a, x, y in lista]


def main():
    fonte, fichas = ler_fichas()
    dados = {c: personagem(c, f) for c, f in fichas.items()}
    for c in nomes:
        dados.setdefault(c, {'auras': [], 'effects': [], 'moves': [], 'fee': None})
    dados['SKV']['moves'] += golpe('SKV', 'Com ou sem aura', 'Dano do golpe que ativa o counter ↑○', '')
    for c, lista in A_MAO.items():
        dados[c]['moves'] += [{'acts': a, 'when': q, 'label': r, 'before': x, 'after': y} for a, q, r, x, y in lista if r]
    ajustes(dados)
    for (c, rotulo), extra in TROCADOS.items():
        alvo, = [m for m in dados[c]['moves'] if m['label'] == rotulo]
        alvo.update({k: v for k, v in extra.items() if k != 'damage'})
        if 'damage' in extra:
            d = extra['damage']
            alvo['damage'] = {'none': True} if d is None else dict(zip(('min', 'max', 'date', 'note'), d))
    # O label continua o mesmo, porque regra.js filtra por ele; a etiqueta é só para o Moveset.
    for ficha in dados.values():
        for m in ficha['moves']:
            if m['label'] == 'Carrega mais rápido':
                m['tag'] = 'Mod: Charge Speed'
    for c, lista in AURA_DO_JOGO.items():
        dados[c]['moves'] += [{'acts': a, 'when': 'aura', 'label': 'Golpe do Awakening', 'before': t, 'after': 'Igual ao original', 'native': True} for a, t in lista]
    for c, (a, r, t) in REMOVIDOS.items():
        dados[c]['moves'].append({'acts': a, 'when': 'aura', 'label': 'Fora do mod', 'before': r + ' do Awakening', 'after': t, 'removed': True})
    carga = {}
    for linha in (VAL / 'CARGA_CHAKRA_PNACH_20261226.md').read_text(encoding='utf-8').split('## Quem mudou')[1].split('## Medidas')[0].splitlines():
        m = re.match(r'\| ([\d,]+) \| ([\d,]+) \| (.+) \|', linha)
        if m:
            carga.update({c: (m[1], m[2]) for c in re.findall(r'`(\w{3})`', m[3])})
    assert len(carga) == 42, len(carga)
    for c, d in dados.items():
        base = [['Quantos Awakenings', '2', '1']] if c in UM_SO else []
        base += [['Custo do Kawarimi', '1 de Chakra', br(CUSTO_KAWARIMI[c]) + ' de Chakra']] if c in CUSTO_KAWARIMI else []
        if c in carga:
            base.append(['Encher o Chakra todo', carga[c][1] + ' s', '10 s'])
        if c in TRANSFORMA:
            base.append(['Transformar pelo Ougi', 'Não devolve Chakra', 'Devolve 1 barra de Chakra'])
        d['base'] = base + [list(x) for x in EXTRAS.get(c, [])]

    mudancas = ler(LAB / 'tools/simulador/regras_experimentais/kawarimi_proposta2/mudancas.json')
    kaw, comandos, motivo = {}, {}, {}
    for m in mudancas['mudancas']:
        kaw.setdefault(m['codigo'], {})[m['acao']] = [KAWARIMI[m['original']], KAWARIMI[m['novo']]]
        comandos[m['codigo'], m['acao']] = m['golpes']
    for m in mudancas['bits_sem_kawarimi']:
        atual = kaw.setdefault(m['codigo'], {}).get(m['acao'], ['impossível', 'normal'])
        kaw[m['codigo']][m['acao']] = ['impossível', atual[1]]
        comandos.setdefault((m['codigo'], m['acao']), m['golpes'])

    kaw['KNW'][3] = ['impossível', 'normal']  # ajustes_golpes, 27/12
    comandos['KNW', 3] = ['↓↓○']

    for c, d in dados.items():
        for m in d['moves']:
            faltam = [i for i in m['acts'] if i not in acoes[c]]
            assert not faltam, (c, m['label'], faltam)
            m['acts'] = sorted(m['acts'])
        d['moves'].sort(key=lambda m: m['label'] != 'Dano')  # o dano vem primeiro nas etiquetas
        for r in [d.get('r1') or {}]:
            if 'move' in r:
                assert r['move']['act'] in acoes[r['move']['code']], (c, r)
    saida = {'source': fonte, 'characters': dados, 'kawarimi': kaw}
    grava(SITE / 'data/mudancas-mod.json', saida, compacto=True)
    print('linhas sem marca de golpe:', sorted(TRATADOS))
    atualizar(fonte, dados, kaw, comandos)


def grava(caminho, dados, compacto=False):
    texto = json.dumps(dados, ensure_ascii=False, separators=(',', ':')) if compacto else json.dumps(dados, ensure_ascii=False, indent=1)
    caminho.write_text(texto + '\n', encoding='utf-8', newline='\n')


def comando(codigo, lista):
    """Comandos das ações, sem repetir: '○○→○'."""
    vistos = []
    for i in lista:
        ar = any(m[1] == 'aereo' and i in m[5] for m in golpes['moves'] if m[0] == codigo)
        texto = (acoes[codigo][i][2] or '').replace('+', '').replace(' ', '') + (' no ar' if ar else '')
        if texto.strip() and texto not in vistos:
            vistos.append(texto)
    return ', '.join(vistos[:6]) + (f' e mais {len(vistos) - 6}' if len(vistos) > 6 else '')


def lista_patch(codigo, d, kaw):
    estado = 'Na regra geral de 28/12. Medido em build isolada; falta o teste em partida.'
    linhas = []
    por = lambda rotulo, antes, depois, nota=None: linhas.append({'label': rotulo, 'before': antes, 'after': depois, 'status': estado, **({'note': nota} if nota else {})})
    for a in d['auras']:
        nome = 'Awakening' + (f' ({a["label"].lower()})' if a['label'] else '')
        if a['free']:
            por(nome, 'Gatilho do jogo', 'R1 liga e desliga quando quiser')
        else:
            por(nome, f'Gatilho do jogo · {a["duration0"]}' if a['duration0'] else 'Não tinha', f'R1 com a barra em {a["cost"]} pontos · {a["duration"]} s', f'No máximo {a["limit"]} por luta.' if a['limit'] else None)
        for n, x, y in a['attrs']:
            if x != y:
                por((n if 'aura' in n or 'ligar' in n or 'acabar' in n else f'{n} na aura') + (f' ({a["label"].lower()})' if a['label'] else ''), x, y)
    if d.get('fee') and not d['fee'].startswith('Perde'):
        por('Custo de usar o Awakening', 'Não tinha', d['fee'])
    r1 = d.get('r1')
    if r1 and not r1['review'] and not (codigo == 'CYB'):
        por('R1 durante a aura', 'Não fazia nada', r1['text'], (f'{r1["uses"]} uso{"s" if r1["uses"] > 1 else ""} por aura.' if r1['uses'] else None))
    for m in d['moves']:
        if not m.get('native'):
            c = comando(codigo, m['acts'])
            por(m['label'] + (f' · {c}' if c and len(m['acts']) < 20 else '') + (' (na aura)' if m['when'] == 'aura' and not m.get('removed') else ''), m['before'], m['after'])
    for n, x, y in d['base']:
        por(n, x, y)
    if kaw:
        grupos = {}
        for antes, depois in kaw.values():
            grupos[antes, depois] = grupos.get((antes, depois), 0) + 1
        por('Kawarimi por golpe', 'Regra original', '; '.join(f'{n} de "{a}" para "{b}"' for (a, b), n in sorted(grupos.items(), key=lambda x: -x[1])), f'{len(kaw)} ações mudaram. O Moveset mostra a mudança em cada golpe.')
    return linhas


def atualizar(fonte, dados, kaw, comandos):
    dia = '/'.join(reversed(fonte['date'].split('-')))
    origem = f'Naruto Lab · main · {dia} · {fonte["commit"]}'
    perfis = {}
    for c, d in dados.items():
        if d['auras']:
            perfis[c] = {'capacity': max((a['cost'] or 0) for a in d['auras']) or None, 'free': d['auras'][0]['free'], 'auras': d['auras'],
                         'effects': d['effects'], 'fee': d['fee'], 'r1': d.get('r1'), 'base': d['base']}

    catalogo = ler(SITE / 'data/kawarimi-current.json')
    velhos = {(r['code'], r['act']): r for r in catalogo['records']}
    registros = []
    for c in sorted(kaw):
        for act, (antes, depois) in sorted(kaw[c].items()):
            r = velhos.get((c, act)) or {'code': c, 'character': nomes[c], 'act': act, 'reason': '', 'command': ' · '.join(comandos[c, act]), 'status': 'Configurado; teste em jogo pendente'}
            if (c, act) == ('KNW', 3):
                r = {**r, 'reason': 'Kawarimi liberado em 27/12', 'after': depois}
            if r.get('after') != depois:
                r = {**r, 'reason': 'ajuste pedido no teste de 22/12'}
            registros.append({**r, 'before': antes, 'after': depois})
    catalogo['records'] = registros
    catalogo['source'] = f'Planilha de 18/12/2026, com os ajustes de 22 e 27/12 · conferida na main {fonte["commit"]}'
    grava(SITE / 'data/kawarimi-current.json', catalogo, compacto=True)
    print('kawarimi:', len(registros), 'ações; mudaram:', [(r['code'], r['act']) for r in registros if r['reason'].startswith('ajuste pedido')])

    notas = ler(SITE / 'data/patch-notes-01.json')
    for p in notas['characters']:
        p['changes'] = lista_patch(p['code'], dados[p['code']], kaw.get(p['code'], {}))
    grava(SITE / 'data/patch-notes-01.json', notas, compacto=True)

    elenco = ler(SITE / 'data/personagens.json')
    elenco['source'] = origem
    for p in elenco['records']:
        if p['code'] == 'SCH':
            p['defense_patch'] = 0.6
        p['awakening'] = {k: perfis[p['code']][k] for k in ('capacity', 'free', 'auras')} if p['code'] in perfis else None
    grava(SITE / 'data/personagens.json', elenco, compacto=True)


if __name__ == '__main__':
    main()
