"""Gera data/mudancas-mod.json: o que o mod do NarutimateAccel2Lab mudou, personagem por personagem e golpe por golpe.

Uso: python tools/gerar_mudancas.py <pasta do NarutimateAccel2Lab>

Fontes, na pasta do Lab:
- docs/validation/AWAKENINGS_ATUAL.md: aura, R1 e golpes, com o valor da regra e o do jogo original;
- tools/simulador/regras_experimentais/kawarimi_proposta2/mudancas.json: Kawarimi por ação;
- docs/validation/CARGA_CHAKRA_PNACH_20261226.md: carga de Chakra original.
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
            ([21, 22, 46, 47], 'sempre', 'R1 corta o golpe', 'O golpe vai até o fim', 'No acerto ou na defesa, o R1 corta o golpe, troca a postura e empurra o rival'),
            ([51], 'aura', 'Quebra a defesa', 'Não quebra a defesa', 'Quebra a defesa')],
    'KSW': [([3], 'aura', 'Sai mais rápido', 'Tem a preparação do jutsu', 'Sai sem a preparação')],
    'JRW': [([21], 'sempre', 'Sai mais rápido', 'Acerta 18 quadros depois de começar', 'Acerta 12 quadros depois de começar (animação 1,5 vez mais rápida)')],
    'SIK': [([30], 'sempre', 'Golpe trocado', 'Rasteira comum', 'Solta o jutsu das sombras dele, mais fraco (5% da vida), sem gastar Chakra; no máximo 2 na tela'),
            ([26], 'aura', 'Kunai explosiva no fim', 'Golpe comum', 'Lança uma kunai explosiva, e ele recua')],
    'SIW': [([29], 'sempre', 'Projétil trocado', 'Solta kunais', 'Solta 2 balões')],
    'SAI': [([38], 'aura', 'Mais projéteis', 'Solta 6 projéteis', 'Solta 12 projéteis'),
            ([32, 33], 'aura', 'Solta tinta', 'Sem tinta', 'A tinta dele sai junto com o golpe')],
    'YMT': [([33, 34], 'aura', 'Segue o clone', 'Só o clone avança', 'Ele vai até onde o clone acertou')],
    'NRW': [([34, 35], 'aura', 'Leva até o rival', 'Ele fica no lugar', 'A shuriken carregada (segurar ○) leva ele para perto do rival quando acerta')],
    'KBW': [([0, 1], 'sempre', 'Deixa o rival lento', 'Só dano', 'O acerto deixa o rival lento'),
            ([2, 3], 'sempre', 'Jutsu trocado', 'Jutsu das Almas Mortas, com dano', 'Jutsu do sono, do Hero 3: as penas fazem o rival dormir uns 5 s, sem dano'),
            ([2, 3], 'sempre', 'Kawarimi no sono', 'O jutsu trocado não fazia dormir', 'O rival não consegue usar Kawarimi enquanto dorme')],
    'HNB': [([30, 31], 'sempre', 'Dá para cancelar', 'A animação vai até o fim', 'Cancela com kunai ou back dash até o fim da animação')],
    'SSK': [([24], 'sempre', 'Dá para cancelar', 'A animação vai até o fim', 'Cancela com back dash depois de acertar')],
    'INW': [([2, 3], 'aura', 'Envenena', 'Sem veneno', 'Envenena por 10 s, no acerto e na defesa')],
    'SKN': [([2, 3], 'sempre', 'Jutsu trocado', 'Formação Mágica de Aniquilação', 'Portão do LVL 2 (Rashomon)')],
}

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
    'Golpe emprestado': 'JRB KDM KMM TYO TYW GAR HNB SSK SKN SCO SSW TYY NRT',
    'Counter': 'ROC SIW',
    'Projétil ou item': 'DDR JRW SIK TEN TEW KHM',
    'Atrapalha o rival': 'HAK KBW SZW',
    'Teleporte': 'FOU KRW',
    'Escudo': 'ASW TMW',
    'Cura e limpeza': 'SKR SKW INO INW TNW',
    'Ajudante ou área': 'CHY NRW GAW',
    'Reforço': 'KIW',
    'Jutsu próprio': 'KKW',
    'Troca de postura': 'CYB',
}
TIPO = {c: t for t, lista in R1_TIPO.items() for c in lista.split()}
# Golpe que o R1 usa: (personagem dono do golpe, ação).
R1_GOLPE = {
    'JRB': ('JRV', 31), 'KDM': ('KDV', 3), 'KMM': ('KMV', 32), 'TYO': ('TOV', 3), 'TYW': ('TOV', 3), 'GAR': ('GAV', 31), 'HNB': ('NEJ', 3),
    'ROC': ('ROV', 3), 'SSK': ('SSV', 30), 'SKN': ('SKV', 36), 'SCO': ('SCV', 3), 'SSW': ('ITW', 3), 'TYY': ('TYV', 33), 'NRT': ('NRV', 34),
    'SIW': ('SIW', 27), 'KRW': ('KRW', 27), 'KKW': ('KKW', 21), 'DDR': ('DDR', 30),
}
# Nome curto na lista de golpes. Quem não está aqui usa o nome do golpe de R1_GOLPE.
R1_NOME = {
    'ASW': 'Escudo contra projéteis', 'TMW': 'Escudo contra projéteis', 'CYB': 'Troca de postura', 'DDR': 'Dois pássaros', 'HAK': 'Pausa no rival', 'JRW': 'Item de fogo',
    'KBW': 'Agulhas que paralisam', 'KHM': 'Item sorteado', 'TEN': 'Arremesso de item sorteado', 'TEW': 'Arremesso de item sorteado', 'INO': 'Limpar debuffs', 'SKR': 'Limpar debuffs',
    'INW': 'Limpar debuffs', 'SKW': 'Limpar debuffs', 'SIK': 'Três balões com bombas', 'CHY': 'Limpar debuffs e chamar a TS Sakura', 'SZW': 'Agulhas que trocam as direções',
    'GAW': 'Chuva de lanças de areia', 'KIW': 'Bônus em dobro', 'NRW': 'Clone do Taunt', 'TNW': 'Cura de 20%', 'FOU': 'Ida às costas do rival',
}
# Dano do R1 medido no mod, em % da vida do rival: (menor, maior, dia da medição, observação).
# Fontes no Lab: DISCOVERY_PROPOSTA_AWAKENINGS.md, awakenings_pedidos_time_20261224.json e KABUTO_KIBA_PNACH_20261226.md.
# O ataque na aura destes personagens não mudou depois da medição. Quem não está aqui nem em R1_SEM_DANO aparece como "não medido".
R1_DANO = {
    'DDR': (2.8, 11.2, '22/12', 'De perto, de 9,3% a 11,2%. De longe, 2,8%.'), 'SIK': (.6, 2.6, '22/12', 'Cada bomba tira 0,64%, e acertam de 1 a 4, conforme a distância.'),
    'TYO': (12.5, 12.5, '22/12', None), 'SKN': (10.4, 10.4, '23/12', None), 'KDM': (8.9, 10.1, '24/12', None), 'KRW': (7, 9.1, '24/12', None), 'ROC': (12.5, 12.5, '24/12', 'Dano de cada counter que pega.'),
    'GAR': (2.4, 3.9, '24/12', 'Acerta de 3 a 5 vezes. Na defesa, não tira vida.'), 'GAW': (3.6, 8.6, '24/12', 'Com o rival parado, de 7 a 12 acertos. Na defesa, de 2,9% a 3,2%.'),
    'TYY': (6.4, 6.8, '24/12', None), 'TYW': (11.8, 13.75, '24/12', None), 'SCO': (3, 6, '26/12', 'Muda com o rival: 6,0% no Asuma e 3,0% na TS Temari.'),
    'KBW': (7.3, 7.3, '26/12', None),
}
R1_SEM_DANO = 'ASW TMW CYB HAK INO SKR INW SKW SZW KIW TNW FOU'.split()
# O mesmo golpe no jogo original, para quem ainda não tem medição no mod: (dono, sequência, quantos golpes dela o R1 faz).
R1_ORIGINAL = {'JRB': ('JRV', '30-31', 2), 'KMM': ('KMV', '32-33', 1), 'HNB': ('NEJ', '3', 1), 'NRT': ('NRV', '34-35', 2), 'SSK': ('SSV', '30-31', 1), 'SSW': ('ITW', '3', 1), 'SIW': ('SIW', '27-29', 2)}
# O golpe do R1 do PTS Kiba ainda está sendo refeito (Eduardo, 26/12/2026): fica fora do site.
R1_EM_REVISAO = {'KIB': 'O golpe do R1 ainda está sendo ajustado e entra aqui quando ficar pronto.'}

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
EXTRAS = {'SCH': [('Defesa base', '1.000', '600'), ('Efeito negativo de itens', 'Não pega', 'Pega')],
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
                a, d = 'envenena', 'envenena'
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
        ficha['r1'] = {'text': limpar(curto), 'uses': int(t['Usos por aura']) if 'Usos por aura' in t else None,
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


def main():
    fonte, fichas = ler_fichas()
    dados = {c: personagem(c, f) for c, f in fichas.items()}
    for c in nomes:
        dados.setdefault(c, {'auras': [], 'effects': [], 'moves': [], 'fee': None})
    dados['SKV']['moves'] += golpe('SKV', 'Com ou sem aura', 'Dano do golpe que ativa o counter ↑○', '')
    for c, lista in A_MAO.items():
        dados[c]['moves'] += [{'acts': a, 'when': q, 'label': r, 'before': x, 'after': y} for a, q, r, x, y in lista if r]
    for (c, rotulo), extra in TROCADOS.items():
        alvo, = [m for m in dados[c]['moves'] if m['label'] == rotulo]
        alvo.update({k: v for k, v in extra.items() if k != 'damage'})
        if 'damage' in extra:
            d = extra['damage']
            alvo['damage'] = {'none': True} if d is None else dict(zip(('min', 'max', 'date', 'note'), d))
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

    for c, d in dados.items():
        for m in d['moves']:
            faltam = [i for i in m['acts'] if i not in acoes[c]]
            assert not faltam, (c, m['label'], faltam)
            m['acts'] = sorted(m['acts'])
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
    estado = 'Na regra geral de 26/12. Medido em build isolada; falta o teste em partida.'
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
            if r.get('after') != depois:
                r = {**r, 'reason': 'ajuste pedido no teste de 22/12'}
            registros.append({**r, 'before': antes, 'after': depois})
    catalogo['records'] = registros
    catalogo['source'] = f'Planilha de 18/12/2026, com o ajuste de 22/12 · conferida na main {fonte["commit"]}'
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
