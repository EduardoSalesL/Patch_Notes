"""Gera data/anm-mod.json: as animações que o mod mudou, no mesmo formato de data/anm-tempo.json.

Fontes, todas do NarutimateAccel2Lab e fora deste repositório:
- uma cópia da memória do jogo original, sem mudanças (arquivo de 32 MB tirado de um save state);
- o .pnach da regra geral;
- acao_animacao.parquet e fato_acao.parquet, a mesma base usada por gerar_golpes.py.

O script acha a tabela de animações de cada personagem pelo conteúdo, aplica o .pnach sobre uma cópia e
compara as duas versões. Só saem as animações com velocidade, duração ou quadros de acerto diferentes.
Mudanças feitas por código (as que só valem com a aura, por exemplo) não aparecem aqui: elas ficam em
data/mudancas-mod.json.

Uso (precisa dos pacotes duckdb e numpy):
    python tools/gerar_anm_mod.py MEMORIA_ORIGINAL REGRA.pnach PASTA_COM_OS_PARQUET COMMIT_DA_REGRA
"""
import collections
import json
import pathlib
import re
import sys

import duckdb
import numpy as np

SITE = pathlib.Path(__file__).resolve().parent.parent
REGISTRO = 38  # palavras de 16 bits por animação
FIM, INICIO, VELOCIDADE, ACERTO1, ACERTO2 = 1, 2, 3, 16, 28
SEM_LIMITE = 1000


def clipes(pasta):
    caminho = lambda nome: (pasta / (nome + '.parquet')).as_posix()
    linhas = duckdb.sql(f"""
        select f.codigo, a.indice, a.acao_id, a.quadro_inicial, a.velocidade_pct, a.acerto1_ini
        from read_parquet('{caminho('acao_animacao')}') a
        join (select distinct personagem_id, codigo from read_parquet('{caminho('fato_acao')}')) f using (personagem_id)""").fetchall()
    porcodigo = collections.defaultdict(dict)
    for codigo, *resto in linhas:
        porcodigo[codigo][resto[0]] = resto
    return porcodigo


def achar_tabela(memoria, lista):
    """Posição (em palavras de 16 bits) em que todas as animações conhecidas do personagem batem."""
    candidatos = np.arange(0, len(memoria) - REGISTRO * (max(lista) + 1), 2)
    for indice, (_, _, inicio, velocidade, acerto) in lista.items():
        base = candidatos + REGISTRO * indice
        certo = memoria[base + VELOCIDADE] == round(velocidade * 2.56)
        # Valores negativos contam a partir do fim da animação e a base já os traz convertidos.
        if inicio is not None and 0 < inicio < 200:
            certo &= (memoria[base + INICIO] == inicio) | (memoria[base + INICIO] < 0)
        if acerto is not None and 0 < acerto < SEM_LIMITE:
            certo &= (memoria[base + ACERTO1] == acerto) | (memoria[base + ACERTO1] < 0)
        candidatos = candidatos[certo]
        if len(candidatos) < 2:
            break
    if len(candidatos) != 1:
        raise SystemExit(f'Tabela não encontrada: {len(candidatos)} posições possíveis')
    return int(candidatos[0])


def aplicar(memoria, pnach):
    dados = bytearray(memoria.tobytes())
    for linha in pnach.read_text(encoding='utf-8').splitlines():
        achado = re.match(r'patch=1,EE,([0-9A-F]{8}),extended,([0-9A-F]{8})', linha)
        if not achado:
            continue
        alvo, valor = int(achado[1], 16), int(achado[2], 16)
        tamanho = {0: 1, 1: 2, 2: 4}.get(alvo >> 28)
        if tamanho:  # os outros tipos são condições e não escrevem na tabela
            posicao = alvo & 0x1FFFFFF
            dados[posicao:posicao + tamanho] = (valor & (1 << 8 * tamanho) - 1).to_bytes(tamanho, 'little')
    return np.frombuffer(bytes(dados), dtype='<i2')


def main():
    memoria = np.fromfile(sys.argv[1], dtype='<i2')
    mod = aplicar(memoria, pathlib.Path(sys.argv[2]))
    tempos = json.loads((SITE / 'data/anm-tempo.json').read_text(encoding='utf-8'))['actions']
    saida, total = {}, 0
    for codigo, lista in sorted(clipes(pathlib.Path(sys.argv[3])).items()):
        base = achar_tabela(memoria, lista)
        for indice, (_, acao, *_) in sorted(lista.items()):
            a, b = (tabela[base + REGISTRO * indice:][:REGISTRO] for tabela in (memoria, mod))
            if (a == b).all():
                continue
            original = next((linha for linha in tempos[codigo][str(acao)] if linha[0] == indice), None)
            if not original:
                raise SystemExit(f'{codigo} {acao}: animação {indice} não está em anm-tempo.json')
            novo = list(original)
            if a[VELOCIDADE] != b[VELOCIDADE]:
                novo[2] = round(int(b[VELOCIDADE]) / 2.56, 1)
            if a[FIM] != b[FIM]:
                novo[1] = original[1] + int(b[FIM]) - int(a[FIM])
            for coluna, campo in ((3, ACERTO1), (5, ACERTO2)):
                for lado in (0, 1):
                    if a[campo + lado] != b[campo + lado]:
                        novo[coluna + lado] = int(b[campo + lado])
            if novo != original:
                saida.setdefault(codigo, {}).setdefault(str(acao), []).append(novo)
                total += 1
    destino = SITE / 'data/anm-mod.json'
    destino.write_text(json.dumps({'schema': 'naruto-lab.anm-mod', 'commit': sys.argv[4], 'fps': 30,
                                   'fields': ['anm', 'frames', 'speed_pct', 'hit1_start', 'hit1_end', 'hit2_start', 'hit2_end', 'advance'],
                                   'actions': saida}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(total, 'animações em', len(saida), 'personagens')


if __name__ == '__main__':
    main()
