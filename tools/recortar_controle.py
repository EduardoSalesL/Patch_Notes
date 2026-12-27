"""Recorta os botões da folha de ícones do controle e grava assets/controle/*.png com fundo transparente.

Uso: python tools/recortar_controle.py <folha.png>
A folha tem 1600 x 908 px, com os ícones em colunas de 112 px. Cada ícone tem uma cor só.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

DESTINO = Path(__file__).resolve().parent.parent / 'assets' / 'controle'
COLUNA = lambda n: 242 + 112 * n
# nome: (centro x, centro y, largura, altura)
ICONES = {
    'triangulo': (COLUNA(0), 178, 68, 68), 'circulo': (COLUNA(1), 178, 68, 68),
    'xis': (COLUNA(2), 178, 68, 68), 'quadrado': (COLUNA(3), 178, 68, 68),
    'cima': (COLUNA(4), 402, 52, 52), 'frente': (COLUNA(5), 402, 52, 52),
    'baixo': (COLUNA(6), 402, 52, 52), 'tras': (COLUNA(7), 402, 52, 52),
    'l1': (COLUNA(3), 514, 68, 68), 'l2': (COLUNA(4), 514, 68, 68),
    'r1': (COLUNA(8), 514, 68, 68), 'r2': (COLUNA(9), 514, 68, 68),
}


def recorta(folha, x, y, largura, altura):
    area = folha[y - altura // 2:y + altura // 2, x - largura // 2:x + largura // 2].astype(float)
    fundo = np.median(np.concatenate([area[0], area[-1]]), axis=0)
    distancia = np.linalg.norm(area - fundo, axis=2)
    cor = np.median(area[distancia > distancia.max() * .85], axis=0)
    # Quanto da cor do ícone há em cada pixel; o corte embaixo tira o ruído da compressão.
    alfa = ((area - fundo) @ (cor - fundo)) / ((cor - fundo) @ (cor - fundo))
    alfa = np.clip((alfa - .08) / .86, 0, 1)
    saida = np.empty((altura, largura, 4), np.uint8)
    saida[..., :3], saida[..., 3] = cor.round(), (alfa * 255).round()
    return Image.fromarray(saida)


if __name__ == '__main__':
    folha = np.array(Image.open(sys.argv[1]).convert('RGB'))
    if folha.shape[:2] != (908, 1600):
        sys.exit('A folha precisa ter 1600 x 908 px.')
    DESTINO.mkdir(exist_ok=True)
    for nome, caixa in ICONES.items():
        recorta(folha, *caixa).save(DESTINO / (nome + '.png'), optimize=True)
