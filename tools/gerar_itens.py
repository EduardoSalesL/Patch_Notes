"""Gera data/itens-jogo.json, assets/itens/*.png e assets/botoes/*.png, usados por itens.html.

Tudo sai da versão japonesa do jogo (SLPS-25837). O script só lê a pasta do jogo:
- DATA/Data/BATTLEGAUGE.CCS: texturas TEX_xselect (ícones de item, L1, R1, L2 e R2) e TEX_xosubotan (○ △ □ ×);
- SLPS_258.37 (ELF): registro dos itens (0x5B04F0), nomes (0x5B03F0), recorte dos ícones (0x5B0A60)
  e item especial de cada personagem (0x5B04A0) e listas do sorteio do cenário (0x5B3C10, 0x5B3C40, 0x6047A8);
- PRG/BTL.bin (carregado em 0x6B3F00): projéteis (0x89C910), efeitos dos itens especiais (0x898EF0)
  e pesos do sorteio do cenário (0x890CC0, 0x890D10, 0x891060).
Os textos em português e o que cada item faz depois de lançado vêm da leitura do código e estão em NORMAIS e ESPECIAIS.

Uso (precisa de numpy e Pillow):
    python tools/gerar_itens.py PASTA_DO_JOGO_ABERTO [CAMINHO_DO_BATTLEGAUGE.CCS]
"""
import gzip
import json
import pathlib
import re
import struct
import sys

import numpy as np
from PIL import Image

from ampliar_icones import melhora

SITE = pathlib.Path(__file__).resolve().parent.parent
BTL_BASE = 0x6B3F00


# ---------- texturas do CCS
def texturas(caminho):
    d = caminho.read_bytes()
    if d[:2] == b'\x1f\x8b':
        d = gzip.decompress(d)
    # Lista de objetos: logo após o cabeçalho 0xCCCC0002.
    p = next(o for o in range(0, len(d) - 8, 4) if struct.unpack_from('<I', d, o)[0] == 0xCCCC0002) + 8
    arquivos, objetos = struct.unpack_from('<II', d, p)
    p += 8 + arquivos * 32
    nomes = [d[p + i * 32:p + i * 32 + 30].split(b'\0')[0].decode('latin1') for i in range(objetos)]
    paletas, imagens = {}, {}
    for o in range(0, len(d) - 40, 4):
        tipo = struct.unpack_from('<I', d, o)[0]
        if tipo not in (0xCCCC0300, 0xCCCC0400):
            continue
        i = struct.unpack_from('<I', d, o + 8)[0]
        if i >= objetos:
            continue
        if tipo == 0xCCCC0400:
            cores = struct.unpack_from('<I', d, o + 24)[0]
            pal = np.frombuffer(d, np.uint8, cores * 4, o + 28).reshape(-1, 4).astype(int)
            pal[:, 3] = np.minimum(255, pal[:, 3] * 255 // 128)  # no PS2, 0x80 é opaco
            paletas[i] = pal.astype(np.uint8)
        else:
            tamanho = struct.unpack_from('<I', d, o + 32)[0] * 4
            imagens[i] = (struct.unpack_from('<I', d, o + 12)[0], d[o + 21], 1 << d[o + 24], 1 << d[o + 25],
                          np.frombuffer(d, np.uint8, tamanho, o + 36))
    saida = {}
    for i, (paleta, formato, largura, altura, dados) in imagens.items():
        if formato == 0x14:  # 4 bits por ponto
            dados = np.stack([dados & 15, dados >> 4], 1).ravel()
        if len(dados) == largura * altura:
            saida[nomes[i]] = Image.fromarray(paletas[paleta][dados.reshape(altura, largura)[::-1]], 'RGBA')
    return saida


# ---------- memória do jogo
class Memoria:
    def __init__(self, pasta):
        elf = (pasta / 'SLPS_258.37').read_bytes()
        inicio, = struct.unpack_from('<I', elf, 28)
        quantos, = struct.unpack_from('<H', elf, 44)
        self.partes = [(BTL_BASE, (pasta / 'PRG' / 'BTL.bin').read_bytes())]
        for i in range(quantos):
            tipo, desloc, va, _, tamanho = struct.unpack_from('<5I', elf, inicio + 32 * i)
            if tipo == 1:
                self.partes.append((va, elf[desloc:desloc + tamanho]))

    def ler(self, formato, va):
        n = struct.calcsize('<' + formato)
        for base, dados in self.partes:
            if base <= va and va + n <= base + len(dados):
                return struct.unpack_from('<' + formato, dados, va - base)
        raise ValueError(hex(va))

    def texto(self, va):
        for base, dados in self.partes:
            if base <= va < base + len(dados):
                return dados[va - base:va - base + 64].split(b'\0')[0].decode('cp932')
        raise ValueError(hex(va))


# ---------- o que a leitura do código mostrou
# grupo, nome, resumo, detalhes. Com nome descritivo (sem registro no jogo): 'sem_nome'.
# golpes: (projétil, texto, quantidade máxima de acertos ou None). O dano por acerto é lido do projétil.
# tempo: duração escrita no código, quando troca a do efeito.
# partes: divide o dano do projétil entre as peças. dano: troca o valor da tabela pelo que o código escreve.
NORMAIS = {
    2: dict(grupo='cura', nome='Sopa doce de feijão', sem_nome=True, resumo='Recupera 10% da vida.'),
    13: dict(grupo='cura', nome='Kit médico', resumo='Recupera 2% da vida e tira os efeitos ruins.',
             detalhes=['Remove defesa reduzida, lentidão, veneno e Chakra selado.']),
    3: dict(grupo='cura', nome='Bola de cristal', sem_nome=True, resumo='Enche 5 de 15 unidades de Chakra, um terço da barra.'),
    4: dict(grupo='cura', nome='Bola de Chakra', sem_nome=True, resumo='Enche 0,75 de 15 unidades de Chakra, 5% da barra.'),
    12: dict(grupo='cura', nome='Pílula de energia', resumo='Enche a barra e deixa o Chakra infinito por um tempo.', efeitos=[11]),
    7: dict(grupo='melhora', nome='Pílula de soldado', resumo='Aumenta o ataque em 50%.', efeitos=[2]),
    11: dict(grupo='melhora', nome='Pílula casco de tartaruga', resumo='Corta pela metade o dano recebido.', efeitos=[3],
             medicao='No Recomp, o mesmo golpe tirou 15,75 de vida sem o efeito e 7,875 com ele.'),
    6: dict(grupo='melhora', nome='Sapatos de jōnin', resumo='Aumenta a velocidade e o pulo.', efeitos=[5, 12],
            detalhes=['São dois efeitos separados: o do pulo dura mais que o da velocidade.']),
    8: dict(grupo='melhora', nome='Pergaminho de ocultação da Vila da Nuvem', resumo='Deixa invisível e protege de projéteis.', efeitos=[8]),
    10: dict(grupo='melhora', nome='Boneco do Kakashi', resumo='Faz Kawarimi automático por um tempo.', efeitos=[9]),
    9: dict(grupo='utilidade', nome='Pergaminho do passo relâmpago', resumo='Leva para trás do adversário.',
            medicao='No Recomp, o personagem passou para o outro lado do adversário, sem causar dano.'),
    14: dict(grupo='utilidade', nome='Bolsa de itens', resumo='Dá um item de arremesso, ou o item especial do personagem.',
             detalhes=['Personagens da fase clássica recebem um destes, com a mesma chance: peso, kunai explosiva, bomba de fumaça venenosa, estrepes ou selo explosivo.',
                       'Personagens do Shippuden recebem o próprio item especial.'],
             ),
    35: dict(grupo='ataque', nome='Shuriken moinho de vento', resumo='Shuriken grande que acerta várias vezes.', golpes=[(4, 'Cada acerto', None)],
             medicao='No Recomp, foram 4 acertos de 15 de vida no Rock Lee.'),
    43: dict(grupo='ataque', nome='Shuriken das mil sombras', resumo='Três rajadas de 5 shurikens.', golpes=[(27, 'Cada shuriken', 15)]),
    44: dict(grupo='ataque', nome='Kunai de estilhaço', resumo='Abre no ar e solta 5 kunais.', golpes=[(43, 'Cada kunai', 5)], partes=5,
             medicao='No Recomp, 4 das 5 kunais acertaram e tiraram 12,24 de vida no Rock Lee.'),
    39: dict(grupo='ataque', nome='Estrepes', resumo='Espalha 10 estrepes no chão.', golpes=[(19, 'Cada estrepe', 10)]),
    37: dict(grupo='ataque', nome='Kunai explosiva', resumo='Explode no impacto ou quando o tempo acaba.', golpes=[(24, 'Explosão', 1)],
             medicao='No Recomp, a explosão tirou 90 de vida do Rock Lee. A batida que veio depois tirou mais 18, e esse valor não está na tabela do item.'),
    40: dict(grupo='ataque', nome='Selo explosivo', resumo='Fica no chão e abre explosões em sequência para os dois lados.', golpes=[(41, 'Cada explosão', None)],
             detalhes=['São 9 explosões: uma no centro, 4 acima dela e 4 ao longo do chão.', 'Também atinge quem colocou o selo.'],
             medicao='No Recomp, tirou 90 de vida do Rock Lee e 100 de quem usou.'),
    46: dict(grupo='ataque', nome='Selo detonador', resumo='Gruda no adversário e explode depois de 3 segundos.', golpes=[(46, 'Explosão', 1)],
             detalhes=['A contagem de 89 ticks aparece em cima do personagem.']),
    47: dict(grupo='ataque', nome='Óleo de sapo', resumo='Quebra no chão e abre uma área de fogo.', golpes=[(68, 'Fogo', 1)],
             detalhes=['Também atinge quem jogou.'], medicao='No Recomp, tirou 90 de vida do Rock Lee e 100 de quem usou.'),
    38: dict(grupo='enfraquece', nome='Bomba de fumaça venenosa', resumo='Acerta de leve e solta uma nuvem de veneno.', golpes=[(12, 'Impacto', 1)], efeitos=[7],
             detalhes=['Quem só encosta na nuvem fica envenenado por 5 segundos (150 ticks).']),
    49: dict(grupo='enfraquece', nome='Bola paralisante', resumo='Acerta de leve e paralisa.', golpes=[(133, 'Impacto', 1)], efeitos=[1]),
    36: dict(grupo='enfraquece', nome='Peso da força de vontade', resumo='Deixa o adversário lento.', efeitos=[6]),
    42: dict(grupo='enfraquece', nome='Selo maldito quebra-armadura', resumo='O adversário recebe 50% a mais de dano.', efeitos=[4]),
    41: dict(grupo='enfraquece', nome='Selo de pontos de pressão', sem_nome=True, resumo='Sela o Chakra do adversário.', efeitos=[10]),
    48: dict(grupo='utilidade', nome='Bola de aposta', resumo='Sorteia um de seis resultados quando cai.', golpes=[(40, 'Cada explosão', None)], sorteio=True,
             detalhes=['Cada nuvem envenena por 5 segundos (150 ticks).']),
}
ESPECIAIS = {
    81: dict(grupo='ataque', nome='Shuriken moinho de vento tripla', resumo='A shuriken se divide em três.', golpes=[(125, 'Cada acerto', None)]),
    82: dict(grupo='melhora', nome='Kit médico de Sakura', resumo='Aumenta ataque e velocidade.'),
    83: dict(grupo='melhora', nome='Armadura de areia', resumo='A areia protege da maioria dos itens.',
             duvida='O jogo marca um efeito próprio (nº 60). A proteção vem da descrição da FAQ e falta conferir em luta.'),
    84: dict(grupo='enfraquece', nome='Bomba de veneno em área', resumo='Acerta de leve e abre 5 nuvens de veneno lado a lado.', golpes=[(161, 'Impacto', 1)],
             detalhes=['Quem só encosta na nuvem fica envenenado por 5 segundos (150 ticks).']),
    85: dict(grupo='melhora', nome='Saco de pílulas de Temari', resumo='Aumenta velocidade e pulo.'),
    86: dict(grupo='melhora', nome='Kit médico de Chiyo', resumo='Aumenta ataque e velocidade.'),
    87: dict(grupo='ataque', nome='Rajada de kunais envenenadas', resumo='Três rajadas de 5 kunais com veneno.', golpes=[(137, 'Cada kunai', 15)]),
    88: dict(grupo='ataque', nome='Pássaros de argila', resumo='Solta três pássaros em leque.', golpes=[(139, 'Cada pássaro', 3)],
             duvida='O registro marca só 0,25% por pássaro. Falta medir em luta se a explosão soma dano.'),
    89: dict(grupo='melhora', nome='Saco de pílulas de Neji', resumo='Aumenta a velocidade.'),
    90: dict(grupo='ataque', nome='Chuva de shurikens', resumo='Lança 20 armas em leque.', golpes=[(130, 'Cada arma', 20)]),
    91: dict(grupo='enfraquece', nome='Tijolos de treino', resumo='Quem joga fica mais rápido. Quem é atingido fica lento.'),
    92: dict(grupo='ataque', nome='Balões de kunai', resumo='Seis balões que soltam 6 kunais cada.', golpes=[(50, 'Cada kunai', 36)], partes=6, dano=0.035,
             duvida='O máximo supõe que todas as kunais acertem, o que o espalhamento aleatório torna improvável.'),
    93: dict(grupo='cura', nome='Livro de Kakashi', resumo='Recupera 10% da vida e 2,5 de 15 unidades de Chakra.'),
    94: dict(grupo='ataque', nome='Kunais ramificadas', resumo='Três rajadas de 5 kunais.', golpes=[(163, 'Cada kunai', 15)]),
    95: dict(grupo='melhora', nome='Saco de pílulas de Kisame', resumo='Aumenta o ataque.'),
    96: dict(grupo='melhora', nome='Saco de pílulas de Naruto', resumo='Aumenta a defesa.'),
    97: dict(grupo='ataque', nome='Chama de Sasori', resumo='Um único disparo forte.', golpes=[(147, 'Impacto', 1)]),
    98: dict(grupo='ataque', nome='Explosão de senbons', resumo='Espalha 20 senbons.', golpes=[(143, 'Cada senbon', 20)], tempo={7: 80}, efeitos=[7]),
    99: dict(grupo='melhora', nome='Saco de pílulas de Chiyo', resumo='Aumenta ataque, defesa e velocidade.'),
    100: dict(grupo='melhora', nome='Saco de pílulas de Kiba', resumo='Aumenta o ataque.'),
    101: dict(grupo='enfraquece', nome='Insetos de Shino', resumo='Os insetos deixam o adversário lento.', efeitos=[13], tempo={13: 150}),
    102: dict(grupo='melhora', nome='Kit médico de Hinata', resumo='Aumenta ataque e defesa.'),
    103: dict(grupo='cura', nome='Tigela de lámen', resumo='Recupera 10% da vida.'),
    104: dict(grupo='melhora', nome='Kit médico de Ino', resumo='Aumenta a defesa.'),
    105: dict(grupo='ataque', nome='Pote de óleo de Jiraiya', resumo='Quebra no chão e abre uma área de fogo.', golpes=[(155, 'Fogo', 1)]),
    106: dict(grupo='utilidade', nome='Bolas de aposta de Tsunade', resumo='Funciona como a bola de aposta e vem com 3 unidades.', golpes=[(40, 'Cada explosão', None)], sorteio=True,
              detalhes=['Cada nuvem envenena por 5 segundos (150 ticks).']),
    107: dict(grupo='ataque', nome='Tonton', resumo='A porquinha corre para a frente e derruba.',
              duvida='O registro marca dano 0. Falta medir em luta se o tombo tira vida.'),
    108: dict(grupo='ataque', nome='Lâmina de Chakra', resumo='Um único arremesso rápido.', golpes=[(173, 'Impacto', 1)]),
    109: dict(grupo='melhora', nome='Pergaminho de Kurenai', resumo='Kawarimi automático e invisibilidade.'),
    110: dict(grupo='ataque', nome='Cobras venenosas', resumo='Solta 10 cobras que envenenam.', golpes=[(157, 'Cada cobra', 10)], tempo={7: 85}),
    111: dict(grupo='enfraquece', nome='Bola misteriosa', resumo='Acerta de leve e sorteia uma nuvem.', golpes=[(176, 'Impacto', 1)],
              resultados=[[45, 'Defesa reduzida e lentidão por 5 s'], [30, 'Nuvem de veneno por 5 s'], [20, 'Paralisia por 3 s'], [5, 'Outra paralisia, por 2 s']]),
    112: dict(grupo='melhora', nome='Saco de pílulas de Yamato', resumo='Aumenta a defesa.'),
    113: dict(grupo='melhora', nome='Livro de Sai', resumo='Recupera 5% da vida e aumenta o ataque.'),
    114: dict(grupo='melhora', nome='Saco de pílulas de Sasuke', resumo='Aumenta defesa e velocidade.'),
}
# Bola de aposta: peso de cada resultado em 0x604DF0, na ordem do código (0x7473D0).
APOSTA = ['5 explosões', '3 nuvens de veneno', 'Nada', '1 explosão', '1 nuvem de veneno', '3 explosões empilhadas']
# Efeitos numerados do jogo. Fator lido na tabela já publicada em data/efeitos-itens.json.
EFEITOS = {
    0: ('Paralisia', 'Restringe as ações. Apertar botões faz passar antes. O nome exato ainda não foi confirmado.', False),
    1: ('Paralisia', 'Restringe as ações. Apertar botões faz passar antes.', False),
    2: ('Ataque', 'Ataque × 1,5.', True), 3: ('Defesa', 'Dano recebido × 0,5.', True), 4: ('Defesa reduzida', 'Dano recebido × 1,5.', False),
    5: ('Velocidade', 'Velocidade × 1,25.', True), 6: ('Lentidão', 'Velocidade × 0,75.', False), 7: ('Veneno', 'Tira vida aos poucos.', False),
    8: ('Invisibilidade', 'Some da tela e ignora projéteis.', True), 9: ('Kawarimi automático', 'Esquiva sozinho dos golpes.', True),
    10: ('Chakra selado', 'Não recupera Chakra.', False), 11: ('Chakra infinito', 'A barra fica cheia.', True),
    12: ('Pulo', 'Pulo × 1,5.', True), 13: ('Lentidão', 'Lentidão causada pelos insetos de Shino.', False),
    60: ('Armadura de areia', 'Protege da maioria dos itens. Só Gaara usa.', True),
}
BOTOES = {'circulo': (0, 0), 'triangulo': (0, 24), 'quadrado': (0, 48), 'xis': (0, 72)}
GATILHOS = {'l1': (191, 221), 'r1': (224, 221), 'l2': (191, 238), 'r2': (224, 238)}


# ---------- sorteio dos itens do cenário (0x3AE890)
# O jogo tira um número de 0 a 99 e fica com a primeira lista cujo peso somado é maior ou igual a ele.
# Por causa do "igual", a primeira lista ganha 1 ponto e a última perde 1. Depois, cada posição da lista tem a mesma chance.
LISTAS = {1: (0x5B3C10, 12), 2: (0x5B3C40, 15), 3: (0x6047A8, 1)}


def sorteio(jogo):
    pesos = {jogo.ler('6i', va) for va in (0x890CC0, 0x890D10, 0x891060)}
    assert len(pesos) == 1  # todos os objetos do cenário usam os mesmos pesos
    pesos, = pesos
    chance, soma, anterior = {}, 0, -1
    for lista, peso in zip(pesos[::2], pesos[1::2]):
        soma += peso
        limite = min(soma, 99)
        va, quantos = LISTAS[lista]
        for i in jogo.ler(f'{quantos}i', va):
            chance[i] = chance.get(i, 0) + (limite - anterior) / quantos
        anterior = limite
    assert abs(sum(chance.values()) - 100) < 1e-9
    return {i: round(c, 4) for i, c in chance.items()}


def main():
    pasta = pathlib.Path(sys.argv[1])
    ccs = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else pasta / 'DATA' / 'Data' / 'BATTLEGAUGE.CCS'
    jogo, folha = Memoria(pasta), texturas(ccs)
    personagens = {p['id']: p for p in json.loads((SITE / 'data' / 'personagens.json').read_text('utf-8'))['records']}
    originais = {jogo.ler('I', 0x5B03F0 + 8 * i)[0]: re.sub(r'<ruby([^|>]*)\|[^>]*>', r'\1', jogo.texto(jogo.ler('I', 0x5B03F4 + 8 * i)[0])) for i in range(22)}
    registros = json.loads((SITE / 'data' / 'efeitos-itens.json').read_text('utf-8'))['records']
    duracao = {e['id']: e['ticks'] for e in registros}
    regra = {e['id']: e['rule'] for e in registros}
    pesos = jogo.ler('6B', 0x604DF0)

    drop = sorteio(jogo)

    icones, botoes = SITE / 'assets' / 'itens', SITE / 'assets' / 'botoes'
    for destino in (icones, botoes):
        (destino / 'original').mkdir(parents=True, exist_ok=True)

    def grava(desenho, destino, nome):  # original do jogo e versão ampliada que o site mostra
        desenho.save(destino / 'original' / (nome + '.png'), optimize=True)
        melhora(desenho).save(destino / (nome + '.png'), optimize=True)

    for nome, (x, y) in BOTOES.items():
        grava(folha['TEX_xosubotan'].crop((x, y, x + 24, y + 24)), botoes, nome)
        grava(folha['TEX_xosubotan'].crop((x + 24, y, x + 48, y + 24)), botoes, nome + '-apertado')
    for nome, (x, y) in GATILHOS.items():
        grava(folha['TEX_xselect'].crop((x, y, x + 30, y + 17)), botoes, nome)

    dono, troca = {}, {}
    for i in range(57, 94):
        especial, comum = jogo.ler('2B', 0x5B04A0 + 2 * (i - 57))
        if i in personagens:
            dono.setdefault(especial, []).append(personagens[i]['code'])
            troca[especial] = comum
    efeito_especial = {}
    for i in range(19):
        campos = jogo.ler('10i', 0x898EF0 + 0x28 * i)
        efeito_especial[campos[0]] = campos

    def percentual(fracao):
        return round(fracao * 100, 3)

    def monta(i, texto, especial):
        tipo, _, marcas, valor = jogo.ler('BBHf', 0x5B04F0 + 12 * i)
        x, y, largura, altura = jogo.ler('4H', 0x5B0A60 + 12 * i + 2)
        desenho = folha['TEX_xselect'].crop((x, y, x + largura, y + altura))
        if i == 4:  # a bola de Chakra é desenhada como luz: o preto da textura não aparece no jogo
            pontos = np.array(desenho)
            pontos[..., 3] = pontos[..., :3].max(2)
            desenho = Image.fromarray(pontos, 'RGBA')
        grava(desenho, icones, str(i))
        item = {'id': i, 'nome': texto['nome'], 'original': originais.get(i), 'grupo': texto['grupo'],
                'uso': 'bolsa' if marcas & 0x80 else 'pegar', 'resumo': texto['resumo'], 'detalhes': texto.get('detalhes', [])}
        golpes = []
        for projetil, rotulo, maximo in texto.get('golpes', []):
            dano = texto.get('dano', jogo.ler('f', 0x89C910 + 0x68 * projetil + 0xC)[0]) / texto.get('partes', 1)
            golpes.append({'rotulo': rotulo, 'dano': percentual(dano), 'maximo': maximo, 'projetil': projetil})
        item['golpes'] = golpes
        lista = [(e, duracao[e]) for e in texto.get('efeitos', [])]
        if especial:
            campos = efeito_especial.get(i, (i, 0, -1))
            for e in campos[2::2]:  # pares (efeito, símbolo) até -1, todos com a duração do item
                if e == -1:
                    break
                lista.append((e, campos[1]))
            alvo, = jogo.ler('h', 0x5B04F0 + 12 * i + 8)
            if alvo >= 0:
                lista.append((alvo, duracao[alvo]))
        item['efeitos'] = [{'id': e, 'ticks': texto.get('tempo', {}).get(e, t)} for e, t in lista]
        if texto.get('sorteio'):
            item['resultados'] = [[p, r] for p, r in zip(pesos, APOSTA)]
        if texto.get('resultados'):
            item['resultados'] = texto['resultados']
        for campo in ('medicao', 'duvida'):
            if texto.get(campo):
                item[campo] = texto[campo]
        if texto.get('sem_nome') or especial:
            item['descritivo'] = True
        if especial:
            item['personagens'] = dono.get(i, [])
            item['troca'] = troca.get(i) or None
            item['drop'] = drop[14] + drop.get(item['troca'], 0)  # a bolsa e, em seis personagens, o item comum que vira especial
        else:
            item['drop'] = drop.get(i, 0)
        return item

    # O texto fala em cura e Chakra: confere com o registro.
    for i, esperado in {2: 10, 13: 2, 3: 5, 4: 0.75, 93: 10, 103: 10, 113: 5}.items():
        assert jogo.ler('f', 0x5B04F0 + 12 * i + 4)[0] == esperado, i
    dados = {'fonte': 'Versão japonesa, SLPS-25837', 'itens': [monta(i, t, False) for i, t in NORMAIS.items()],
             'especiais': [monta(i, t, True) for i, t in ESPECIAIS.items()],
             'efeitos': [{'id': i, 'nome': nome, 'texto': descricao, 'bom': bom, 'ticks': duracao.get(i), 'regra': regra.get(i, 'Fixa')}
                         for i, (nome, descricao, bom) in EFEITOS.items()]}
    (SITE / 'data' / 'itens-jogo.json').write_text(json.dumps(dados, ensure_ascii=False, indent=1) + '\n', 'utf-8')


if __name__ == '__main__':
    main()
