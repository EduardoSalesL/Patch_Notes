"""Gera os retratos dos 74 personagens: assets/portraits/*.png (todo o site) e assets/grade/*.png (grade de seleção).

Tudo sai da versão japonesa do jogo (SLPS-25837). O script só lê a pasta do jogo:
- DATA/Data/HOME.CCS: texturas TEX_pure_home_01 a 11, com os cartões de moldura de madeira dos 62 personagens;
- DATA/Data/CHARSEL1.CCS: texturas TEX_purecharsel08 e 09, com os retratos das 12 formas LVL 2.
O jogo não tem cartão de moldura de madeira para as formas LVL 2.
O cartão com a interrogação (TEX_pure_home_11) vira assets/grade/aleatorio.png, o botão de escolha ao acaso.
Na grade a moldura é inclinada e desenhada no CSS: cada quadro é a parte de cima do cartão, sem a moldura reta.
Nas formas LVL 2 o quadro vem da TEX_sp_* de DATA/Data/3EYE/3<código>3PCT.CCS, que não tem moldura.

Uso (precisa de numpy e Pillow):
    python tools/gerar_retratos.py PASTA_DO_JOGO_ABERTO
"""
import pathlib
import sys

from PIL import Image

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

ALEATORIO = 'aleatorio'
# Quadro da grade: (x, y, lado) dentro do cartão ou da TEX_sp_*, com exceções para rostos fora do meio.
# Nas formas LVL 2 o x põe o meio do rosto no meio da moldura, contando a inclinação de 18 graus.
LADO = 160
RECORTE_CARTAO = (6, 6, 158)
RECORTES = {
    'SIN': (39, 6, 125),
    'NRV': (82, 0, 128), 'SSV': (65, 0, 128), 'ROV': (62, 0, 128), 'GAV': (62, 0, 128), 'TOV': (64, 0, 128),
    'JRV': (81, 0, 128), 'KDV': (60, 0, 128), 'TYV': (69, 0, 128), 'SKV': (74, 0, 128), 'KMV': (67, 0, 128),
    'NWV': (75, 0, 90), 'SCV': (79, 0, 88),
}


def recortes(pasta):
    folha = texturas(pasta / 'HOME.CCS')
    for numero, codigos in CARTOES.items():
        for i, codigo in enumerate(codigos.split()):
            x, y = round(i % 3 * 512 / 3), i // 3 * 256
            cartao = folha['TEX_pure_home_' + numero].crop((x, y, x + CARTAO[0], y + CARTAO[1]))
            cartao.putalpha(255)  # no jogo o fundo bege é translúcido; no site fica sólido
            yield codigo, cartao
    interrogacao = folha['TEX_pure_home_11'].crop((341, 0, 341 + CARTAO[0], CARTAO[1]))
    interrogacao.putalpha(255)
    yield ALEATORIO, interrogacao
    folha = texturas(pasta / 'CHARSEL1.CCS')
    for numero, codigos in FORMAS.items():
        for i, codigo in enumerate(codigos.split()):
            x, y = FORMA_X[i % 3], FORMA_Y[i // 3]
            yield codigo, folha['TEX_purecharsel' + numero].crop((x, y, x + FORMA[0], y + FORMA[1]))


def main():
    destino = SITE / 'assets' / 'portraits'
    grade = SITE / 'assets' / 'grade'
    grade.mkdir(exist_ok=True)
    pasta = pathlib.Path(sys.argv[1]) / 'DATA' / 'Data'
    formas = ' '.join(FORMAS.values()).split()
    feitos = set()
    for codigo, desenho in recortes(pasta):
        if codigo in formas:
            quadro = texturas(pasta / '3EYE' / f'3{codigo}3PCT.CCS')['TEX_sp_' + codigo.lower()]
        else:
            quadro = desenho
        x, y, lado = RECORTES.get(codigo, RECORTE_CARTAO)
        quadro.crop((x, y, x + lado, y + lado)).resize((LADO, LADO), Image.LANCZOS).save(grade / (codigo + '.png'), optimize=True)
        if codigo == ALEATORIO:
            continue
        desenho.save(destino / (codigo + '.png'), optimize=True)
        feitos.add(codigo)
    esperados = {p.stem for p in destino.glob('*.png')}
    if feitos != esperados:
        sys.exit(f'Sem retrato novo: {sorted(esperados - feitos)}; fora do elenco: {sorted(feitos - esperados)}')
    print(len(feitos), 'retratos')


if __name__ == '__main__':
    main()
