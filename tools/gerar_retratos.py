"""Gera os retratos dos 74 personagens: assets/portraits/*.png (todo o site) e assets/grade/*.png (grade de seleção).

Tudo sai da versão japonesa do jogo (SLPS-25837). O script só lê a pasta do jogo:
- DATA/Data/HOME.CCS: texturas TEX_pure_home_01 a 11, com os cartões de moldura de madeira dos 62 personagens;
- DATA/Data/CHARSEL1.CCS: texturas TEX_purecharsel08 e 09, com os retratos das 12 formas LVL 2.
O jogo não tem cartão de moldura de madeira para as formas LVL 2.
Os quadros da grade são o rosto sem moldura e sem fundo: saem dos mesmos cartões e, nas formas LVL 2,
da textura TEX_sp_* de DATA/Data/3EYE/3<código>3PCT.CCS.

Uso (precisa de numpy e Pillow):
    python tools/gerar_retratos.py PASTA_DO_JOGO_ABERTO
"""
import pathlib
import sys

import numpy as np
from PIL import Image, ImageFilter

from gerar_itens import SITE, texturas

# Ordem dos desenhos em cada textura: três por linha.
CARTOES = {
    '01': 'NRT SSK ROC GAR SIK NEJ', '02': 'SKR HAK ZBZ HNT TEN TYO', '03': 'INO KIB SIN KNK TMR HKG',
    '04': 'JRB KDM TYY SKN KMM FOU', '05': 'KHM HNB FIR SEC ANK NRW', '06': 'SKW GAW KNW TMW CHY SCO',
    '07': 'DDR NEW TEW ROW SIW GUW', '08': 'KKW ITW KSW SCH CYB KIW', '09': 'SNW HNW TYW INW JRW TNW',
    '10': 'SZW ASW KRW ORW KBW YMT', '11': 'SAI SSW',
}
FORMAS = {'08': 'NRV SSV ROV GAV TOV JRV KDV TYV SKV', '09': 'KMV NWV SCV'}
CARTAO = (170, 256)
FORMA_X, FORMA_Y, FORMA = (22, 190, 358), (2, 170, 338), (126, 165)


def recortes(pasta):
    folha = texturas(pasta / 'HOME.CCS')
    for numero, codigos in CARTOES.items():
        for i, codigo in enumerate(codigos.split()):
            x, y = round(i % 3 * 512 / 3), i // 3 * 256
            cartao = folha['TEX_pure_home_' + numero].crop((x, y, x + CARTAO[0], y + CARTAO[1]))
            cartao.putalpha(255)  # no jogo o fundo bege é translúcido; no site fica sólido
            yield codigo, cartao
    folha = texturas(pasta / 'CHARSEL1.CCS')
    for numero, codigos in FORMAS.items():
        for i, codigo in enumerate(codigos.split()):
            x, y = FORMA_X[i % 3], FORMA_Y[i // 3]
            yield codigo, folha['TEX_purecharsel' + numero].crop((x, y, x + FORMA[0], y + FORMA[1]))


# Quadro da grade: recorte (x, y, lado) do cartão ou da TEX_sp_* (256 x 128), com exceções para rostos fora do meio.
LADO = 160
RECORTE_CARTAO, RECORTE_FORMA = (5, 6, 160), (64, 0, 128)
RECORTES = {'SIN': (40, 10, 125), 'SCV': (82, 0, 92)}


def sem_fundo(cartao, vazio):
    """Apaga do cartão o fundo translúcido, a moldura e as engrenagens, que são iguais em todos."""
    c, v = np.array(cartao).astype(int), np.array(vazio).astype(int)
    fundo = v[128, 85, 3]
    alfa = np.clip((c[..., 3] - fundo) * 255 // (255 - fundo), 0, 255)
    enfeite = Image.fromarray(((v[..., 3] > fundo + 2) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
    alfa[np.array(enfeite) > 0] = 0  # 2 pontos de folga tiram o serrilhado das engrenagens
    c[..., 3] = alfa
    return Image.fromarray(c.astype(np.uint8), 'RGBA')


def quadrado(desenho, recorte):
    x, y, lado = recorte
    desenho = desenho.crop((x, y, x + lado, y + lado))
    return desenho if lado == LADO else desenho.resize((LADO, LADO), Image.LANCZOS)


def quadros(pasta):
    folha = texturas(pasta / 'HOME.CCS')
    vazios = folha['TEX_pure_home_11']
    for numero, codigos in CARTOES.items():
        for i, codigo in enumerate(codigos.split()):
            x, y = round(i % 3 * 512 / 3), i // 3 * 256
            cartao = folha['TEX_pure_home_' + numero].crop((x, y, x + CARTAO[0], y + CARTAO[1]))
            vazio = vazios.crop((x, 256, x + CARTAO[0], 512))
            yield codigo, quadrado(sem_fundo(cartao, vazio), RECORTES.get(codigo, RECORTE_CARTAO))
    for codigo in ' '.join(FORMAS.values()).split():
        arte = texturas(pasta / '3EYE' / f'3{codigo}3PCT.CCS')['TEX_sp_' + codigo.lower()]
        yield codigo, quadrado(arte, RECORTES.get(codigo, RECORTE_FORMA))


def main():
    destino = SITE / 'assets' / 'portraits'
    feitos = set()
    for codigo, desenho in recortes(pathlib.Path(sys.argv[1]) / 'DATA' / 'Data'):
        desenho.save(destino / (codigo + '.png'), optimize=True)
        feitos.add(codigo)
    esperados = {p.stem for p in destino.glob('*.png')}
    if feitos != esperados:
        sys.exit(f'Sem retrato novo: {sorted(esperados - feitos)}; fora do elenco: {sorted(feitos - esperados)}')
    grade = SITE / 'assets' / 'grade'
    grade.mkdir(exist_ok=True)
    for codigo, desenho in quadros(pathlib.Path(sys.argv[1]) / 'DATA' / 'Data'):
        desenho.save(grade / (codigo + '.png'), optimize=True)
    print(len(feitos), 'retratos')


if __name__ == '__main__':
    main()
