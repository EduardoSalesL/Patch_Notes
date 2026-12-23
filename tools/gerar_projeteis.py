"""Gera data/projeteis-quadrado.json: o projétil infinito do botão □ de cada personagem, usado por itens.html.

Tudo sai da versão japonesa do jogo (SLPS-25837). O script só lê a pasta do jogo:
- 0x898D70: item infinito de cada personagem (lido em 0x70F740, no começo da luta);
- 0x89C910: registro dos projéteis (dano em +0xC, velocidade em +0x1C, peças em +8, projétil filho em +6);
- 0x604DC0: mínimo e máximo de projéteis por arremesso (conta em 0x737E30);
- ficha de cada personagem (endereços em FICHAS): atributo de quantidade na palavra 0x34;
- 0x8A1530: tempos do arremesso por personagem, 0x18 bytes a partir do ID 1, 8 para cada ação (99 chão, 100 ar, 101 correndo).
  Byte 0: tick em que sai o primeiro projétil. Palavra curta em +6: velocidade da animação, com 256 = 1;
- DATA/Data/PL/2<código>BOD1.CCS: quadros das animações itm0 (chão) e itm1 (correndo), que dão a duração do arremesso.
Os nomes, trajetos e detalhes vêm da leitura do código e das texturas e estão em TIPOS.

Uso:
    python tools/gerar_projeteis.py PASTA_DO_JOGO_ABERTO
"""
import gzip
import json
import math
import pathlib
import struct
import sys

from gerar_itens import SITE, Memoria

# Ficha de parâmetros de cada personagem no ELF. A palavra 0 é o próprio ID e a 0x30 é a defesa: as duas são conferidas.
FICHAS = {
    1: 0x40DB70, 2: 0x413240, 3: 0x418990, 4: 0x41D9E0, 5: 0x422FE0, 6: 0x428550, 7: 0x42D9E0, 10: 0x432A10, 11: 0x438080, 12:
    0x43D000, 13: 0x442470, 14: 0x4474A0, 15: 0x44CA90, 16: 0x452180, 17: 0x457660, 18: 0x45CF10, 19: 0x4628B0, 22: 0x468130, 34:
    0x46D140, 35: 0x472140, 36: 0x476B70, 37: 0x47C4E0, 38: 0x481BE0, 39: 0x4877D0, 40: 0x48C430, 41: 0x491610, 42: 0x4965B0, 43:
    0x49B900, 46: 0x4A1080, 47: 0x4A68A0, 48: 0x4AC3E0, 49: 0x4B2110, 50: 0x4B7150, 51: 0x4BC530, 52: 0x4C1500, 53: 0x4C5D70, 54:
    0x4CA870, 55: 0x4CFC70, 56: 0x4D5380, 57: 0x4DAD80, 58: 0x4E01B0, 59: 0x4E5C30, 60: 0x4EB2D0, 61: 0x4F09A0, 62: 0x4F6BB0, 63:
    0x4FC230, 64: 0x501A70, 65: 0x507CC0, 66: 0x50D830, 67: 0x514090, 68: 0x519AD0, 69: 0x520470, 70: 0x525BC0, 71: 0x52B120, 72:
    0x5304F0, 73: 0x535D50, 75: 0x53B630, 76: 0x5403A0, 77: 0x547570, 78: 0x54D290, 79: 0x5529E0, 80: 0x558C70, 81: 0x55F020, 82:
    0x564D60, 83: 0x569F90, 84: 0x56F7E0, 85: 0x575290, 86: 0x57A9A0, 87: 0x57FD20, 89: 0x5857A0, 90: 0x58AB50, 91: 0x5903A0, 92:
    0x595B60, 93: 0x59BDB0,
}
# comum: kunai e shuriken, usadas pela maioria do elenco. solo: de 1 a 3 projéteis por arremesso, em vez de 2 a 10.
TIPOS = {
    15: dict(nome='Shuriken', trajeto='Reto', comum=True),
    16: dict(nome='Kunai', trajeto='Reto', comum=True),
    17: dict(nome='Senbon', trajeto='Reto'),
    18: dict(nome='Shuriken de areia', trajeto='Reto'),
    19: dict(nome='Arma sorteada', trajeto='Reto', sorteio=[20, 21, 22],
             detalhes=['Cada peça é sorteada entre shuriken, kunai e kunai de cabo vermelho. As três têm o mesmo dano e a mesma velocidade.']),
    21: dict(nome='Enxame de insetos', trajeto='Persegue', velocidade=(0x8A20BC, 0x8A20B8), filho=16,
             detalhes=['A velocidade de cada enxame é sorteada.', 'Ajusta a direção para o adversário durante um trecho curto do voo.']),
    22: dict(nome='Cata-vento', trajeto='Reto'),
    23: dict(nome='Pedra', trajeto='Arco', solo=True, detalhes=['Sobe e cai mirando na posição do adversário.']),
    24: dict(nome='Kunai dourada', trajeto='Curva',
             detalhes=['Sai 7° para um lado, alternando a cada peça, e depois ajusta a direção para o adversário.']),
    25: dict(nome='Onda sonora', trajeto='Freia e para', solo=True, freia=1.5,
             detalhes=['Perde velocidade até parar a cerca de 550 unidades e some 80 ticks depois de sair.', 'Ajusta um pouco a direção no começo do voo.']),
    26: dict(nome='Onda sonora (LVL 2)', trajeto='Freia e para', solo=True, freia=1.5,
             detalhes=['Perde velocidade até parar a cerca de 550 unidades e some 70 ticks depois de sair, um pouco antes da versão base.', 'Ajusta um pouco a direção no começo do voo.']),
    27: dict(nome='Balas de osso', trajeto='Reto', triplo=True,
             detalhes=['São 2 disparos com 3 balas cada. As balas se espalham um pouco.', 'A quantidade é a mesma no chão, no ar e correndo.']),
    28: dict(nome='Kunai com selo', trajeto='Reto'),
    29: dict(nome='Pedrinha', trajeto='Arco', detalhes=['Sobe e cai mirando na posição do adversário.']),
    30: dict(nome='Pássaro de argila', trajeto='Ondulado', detalhes=['Balança enquanto avança.']),
    31: dict(nome='Senbon escura', trajeto='Reto'),
    32: dict(nome='Rajada de Chakra', trajeto='Freia e some', solo=True,
             detalhes=['Perde 8,5% da velocidade por tick e começa a sumir na metade dela, a cerca de 420 unidades.'],
             duvida='O nome é descritivo. A aparência em luta não foi conferida.'),
    33: dict(nome='Bisturi', trajeto='Reto'),
    34: dict(nome='Disparo de Sasori', trajeto='Reto', solo=True,
             duvida='O nome é descritivo. O projétil é um efeito visual, e a aparência em luta não foi conferida.'),
}


def quadros(caminho, nomes):
    """Quadros das animações pedidas de um CCS. O índice de nomes é o bloco 0002 e cada animação é um bloco 0700."""
    dados = caminho.read_bytes()
    if dados[:2] == b'\x1f\x8b':
        dados = gzip.decompress(dados)
    bloco = lambda tipo: struct.pack('<I', 0xCCCC0000 | tipo)
    inicio = dados.index(bloco(2)) + 8
    arquivos, objetos = struct.unpack_from('<II', dados, inicio)
    inicio += 8 + 32 * arquivos
    nome = [dados[inicio + 32 * i:inicio + 32 * i + 30].split(b'\0')[0].decode('latin1') for i in range(objetos)]
    achados, pos = {}, dados.find(bloco(0x700))
    while pos >= 0:
        _, objeto, total = struct.unpack_from('<3I', dados, pos + 4)
        if pos % 4 == 0 and objeto < objetos and nome[objeto] in nomes:
            achados[nome[objeto]] = total
        pos = dados.find(bloco(0x700), pos + 4)
    return [achados[n] for n in nomes]


def main():
    jogo = Memoria(pathlib.Path(sys.argv[1]))
    personagens = {p['id']: p for p in json.loads((SITE / 'data' / 'personagens.json').read_text('utf-8'))['records']}
    assert set(personagens) == set(FICHAS)
    registro = lambda projetil: 0x89C910 + 0x68 * projetil
    projetil_do_item = {}
    for projetil in range(182):
        item, = jogo.ler('h', registro(projetil))
        if item in TIPOS:
            projetil_do_item.setdefault(item, projetil)
    chao_min, _, chao_max, _, correndo_min, _, correndo_max, _ = jogo.ler('8f', 0x604DC0)

    tipos = []
    for item, texto in TIPOS.items():
        origem = projetil_do_item[item]
        pecas = [texto['filho']] if 'filho' in texto else texto.get('sorteio', [origem])
        dano = {jogo.ler('f', registro(p) + 0xC)[0] for p in pecas}
        velocidade = {jogo.ler('f', registro(p) + 0x1C)[0] for p in pecas}
        if texto.get('triplo'):
            quantas, = jogo.ler('b', registro(origem) + 8)
            filho, = jogo.ler('h', registro(origem) + 6)
            assert quantas == 3
            dano, velocidade = {d / quantas for d in dano}, {jogo.ler('f', registro(filho) + 0x1C)[0]}
        assert len(dano) == len(velocidade) == 1, item
        velocidade = [velocidade.pop()] * 2
        if 'velocidade' in texto:  # base mais um sorteio inteiro de 0 até o limite
            base, sorteio = (jogo.ler(f, va)[0] for f, va in zip(('i', 'i'), texto['velocidade']))
            velocidade = [base, base + sorteio]
        tipo = {'item': item, 'projetil': origem, 'nome': texto['nome'], 'dano': round(dano.pop() * 100, 3),
                'velocidade': velocidade, 'trajeto': texto['trajeto'], 'detalhes': texto.get('detalhes', [])}
        for campo in ('comum', 'freia', 'duvida'):
            if campo in texto:
                tipo[campo] = texto[campo]
        tipos.append(tipo)

    usado = {}
    for i in range(0x5D):
        personagem, item = jogo.ler('hB', 0x898D70 + 4 * i)
        usado[personagem] = item

    def quantidade(item, atributo, minimo, maximo):
        if TIPOS[item].get('solo'):
            minimo, maximo = 1, 3
        if TIPOS[item].get('triplo'):
            minimo, maximo = 2, 4
        return int(minimo + (maximo - minimo) * atributo / 5) * (3 if TIPOS[item].get('triplo') else 1)

    lista = []
    for i, p in personagens.items():
        assert jogo.ler('I', FICHAS[i])[0] == i and abs(jogo.ler('f', FICHAS[i] + 4 * 0x30)[0] - p['defense']) < 1e-4, p['code']
        atributo, = jogo.ler('f', FICHAS[i] + 4 * 0x34)
        chao, ar, correndo = [jogo.ler('4B2h', 0x8A1530 + 0x18 * (i - 1) + 8 * acao) for acao in range(3)]
        prefixo = 'ANM_p' + p['code'].lower()
        no_chao, na_corrida = quadros(pathlib.Path(sys.argv[1]) / 'DATA' / 'Data' / 'PL' / f"2{p['code']}BOD1.CCS", [prefixo + 'itm0', prefixo + 'itm1'])
        ticks = lambda total, acao: math.ceil((total - 1) * 256 / acao[5])
        lista.append({'code': p['code'], 'item': usado[i], 'parado': quantidade(usado[i], atributo, chao_min, chao_max),
                      'correndo': quantidade(usado[i], atributo, correndo_min, correndo_max),
                      'saida': [chao[0], ar[0], correndo[0]], 'duracao': [ticks(no_chao, chao), ticks(na_corrida, correndo)]})
    assert {p['item'] for p in lista} == set(TIPOS)
    dados = {'fonte': 'Versão japonesa, SLPS-25837', 'tipos': tipos, 'personagens': lista}
    (SITE / 'data' / 'projeteis-quadrado.json').write_text(json.dumps(dados, ensure_ascii=False, indent=1) + '\n', 'utf-8')


if __name__ == '__main__':
    main()
