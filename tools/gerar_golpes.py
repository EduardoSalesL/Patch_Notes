"""Gera data/golpes.json e data/anm-tempo.json, usados por moveset.html.

Fontes:
- data/movesets/*.json deste site (Workshop PAL): dano, hits, flags e parâmetros de cada golpe;
- data/danos-medidos.json: hits que acertam e dano real de cada sequência, medidos no modo treino;
- base gold/silver do NarutimateAccel2Lab (branch dados/base-sql-notebook, a mesma origem de
  dados_combos_personagens.csv): sequências, comandos, Kawarimi, nomes em português e quadros.

Uso (precisa do pacote duckdb):
    python tools/gerar_golpes.py PASTA_COM_OS_PARQUET [dados_combos_personagens.csv]

A pasta deve ter fato_acao, fato_golpe, dim_golpe_nome, acao e acao_animacao (.parquet).
Com o CSV, o script confere se ele e a base têm as mesmas linhas.
"""
import collections
import csv
import json
import pathlib
import re
import sys

import duckdb

SITE = pathlib.Path(__file__).resolve().parent.parent
MOVESETS = SITE / 'data' / 'movesets'
# Golpes com dano no Workshop PAL que não aparecem em nenhuma sequência da base.
EXTRAS = {'ROV': [[34, 35]], 'SNW': [[28], [30]], 'TMW': [[38]], 'YMT': [[41, 42]]}
# Ações que a base inclui por engano. Kurenai: a 27 é o final de ○○○ ←+○, mas aparece também nos outros
# três combos. O Workshop liga 24, 25 e 26 direto na 23, e a medição em jogo fez 21, 22, 23 e o final.
SOBRANDO = {('KRW', (21, 22, 23, 27, final)): 27 for final in (24, 25, 26)}
REGRA_PARAM = {0: 'normal', 1: 'janela 2x maior', 2: 'janela 3x maior',
               -1: 'sorteio de 1 em 3', -2: 'sorteio de 1 em 5', -3: 'sorteio de 1 em 7'}
REGRAS = [*REGRA_PARAM.values(), 'impossível', 'objeto (regra não lida)']


def ler(pasta, tabela):
    r = duckdb.sql(f"select * from read_parquet('{(pasta / (tabela + '.parquet')).as_posix()}')")
    return [dict(zip(r.columns, linha)) for linha in r.fetchall()]


def numero(valor):
    valor = str(valor if valor is not None else '').replace(',', '.').strip()
    return float(valor) if re.fullmatch(r'-?\d+(\.\d+)?', valor) else None


def curto(valor):
    return None if valor is None else int(valor) if float(valor) == int(valor) else round(float(valor), 4)


def chave(nome):
    return re.sub(r'[\s・]', '', nome or '')


def comando_pal(texto):
    """'○ ○ ○ ↑ ○' -> '○○○ ↑+○', como no CSV."""
    t = (texto or '').replace(' ', '')
    if t in ('↑↑○', '↓↓○'):
        return t[:2] + '+○'
    if t == '△○':
        return '△+○'
    return re.sub(r'(?<=[○])([↑↓←→])', r' \1', re.sub(r'([↑↓←→])(?=○)', r'\1+', t)) if t else ''


# O Workshop traz estes jutsus com o comando invertido. Conferido no jogo (SLPS-25837), com um save novo, em 28/12/2026.
JUTSU_INVERTIDO = {'ROC', 'SKR', 'ZBZ', 'KNK', 'TMR'}


def corrigir_jutsu(cod, comando):
    if cod in JUTSU_INVERTIDO and comando and comando.startswith(('↑↑', '↓↓')):
        return ('↓↓' if comando.startswith('↑↑') else '↑↑') + comando[2:]
    return comando


def grupo(comando, acoes):
    if comando.startswith(('↑↑', '↓↓')):
        return 'jutsu'
    if acoes[-1]['params'].get('Type') == 'Air' or '(ar)' in comando:
        return 'aereo'
    if re.match(r'○.*[○]', comando):
        return 'combo'
    if comando[:1] in '↑↓←→' and comando:
        return 'simples'
    return 'outros'


def main():
    pasta = pathlib.Path(sys.argv[1])
    acoes = {(r['codigo'], r['acao_id']): r for r in ler(pasta, 'fato_acao')}
    codigo = {r['personagem_id']: r['codigo'] for r in acoes.values()}
    golpes = sorted(ler(pasta, 'fato_golpe'), key=lambda r: (r['codigo'], r['ordem']))
    nomes = {chave(r['nome_chave']): r['portugues'] for r in ler(pasta, 'dim_golpe_nome')}
    if len(sys.argv) > 2:
        conferir_csv(golpes, sys.argv[2])

    for g in golpes:
        sobra = SOBRANDO.get((g['codigo'], tuple(g['sequencia_acoes'])))
        if sobra is not None:
            fora = list(g['sequencia_acoes']).index(sobra)
            g['sequencia_acoes'] = [i for i in g['sequencia_acoes'] if i != sobra]
            g['kawarimi'] = ' > '.join(r for n, r in enumerate(g['kawarimi'].split(' > ')) if n != fora)

    indice = json.loads((MOVESETS / 'index.json').read_text('utf-8'))['characters']
    identidade = {r['codigo']: (r['personagem'], 'LVL 2' if r['forma'] == 'lvl2' else 'Base') for r in golpes}
    personagens = sorted((dict(code=c['code'], name=identidade[c['code']][0], form=identidade[c['code']][1], strength=c['strength'])
                          for c in indice), key=lambda c: (c['name'].lower(), c['form']))
    perfis = {c['code']: json.loads((MOVESETS / c['file']).read_text('utf-8')) for c in indice}
    pal = {(c, a['id']): a for c, p in perfis.items() for a in p['attacks']}
    flags = list(next(iter(pal.values()))['flags'])
    textos, avisos = [], collections.Counter()

    def texto(valor):
        if valor in (None, '', 'null'):
            return -1
        if valor not in textos:
            textos.append(valor)
        return textos.index(valor)

    def nome_pt(jp):
        pt = nomes.get(chave(jp))
        return None if not pt or pt.startswith('(') else pt

    animacoes = collections.defaultdict(list)
    for r in sorted(ler(pasta, 'acao_animacao'), key=lambda r: (r['personagem_id'], r['acao_id'], r['ordem'])):
        animacoes[codigo.get(r['personagem_id']), r['acao_id']].append(r)

    def acerto_minimo(chave_acao):
        """Há um trecho sem duração fixa (0 quadros) antes do primeiro acerto: o tempo é só o mínimo."""
        for r in animacoes[chave_acao]:
            if r['acerto1_ini'] is not None or r['acerto2_ini'] is not None:
                return 0
            if r['quadros'] == 0:
                return int(any(x['acerto1_ini'] is not None or x['acerto2_ini'] is not None for x in animacoes[chave_acao]))
        return 0

    # ---- ações
    saida_acoes = {}
    for cod, perfil in perfis.items():
        saida_acoes[cod] = {}
        for a in perfil['attacks']:
            p, g = a['params'], acoes.get((cod, a['id']), {})
            if g and (bool(g['quebra_defesa']) != a['flags']['Break Defense'] or abs(numero(p['Damage']) * 1000 - g['dano_nominal']) > .6):
                avisos['ação diferente da base'] += 1
            saida_acoes[cod][a['id']] = [
                a['name'].replace('@', '"'), nome_pt(g.get('nome_jp')), corrigir_jutsu(cod, comando_pal((a['command'] or {}).get('text'))),
                curto(numero(p['Damage'])), curto(numero(p['Hit Count'])), curto(numero(p['Chakra'])),
                [i for i, f in enumerate(flags) if a['flags'][f]],
                g.get('quadros_ate_acerto'), g.get('quadros_ativos'),
                texto(p.get('Damage Effect')), curto(numero(p.get('Knockback'))), curto(numero(p.get('Knockback Direction'))),
                None if p.get('Hit Stop: No') else curto(numero(p.get('Hit Stop'))),
                None if p.get('Hit Interval: No') else curto(numero(p.get('Hit Interval (numHitSpeed)'))),
                regra_param(a), texto((a['command'] or {}).get('condition')), texto(p.get('Defense Effect')), acerto_minimo((cod, a['id'])),
            ]

    # ---- sequências
    linhas = []
    for g in golpes:
        ids = [int(x) for x in g['sequencia_acoes']]
        etapas = [pal[g['codigo'], i] for i in ids]
        if any(4 <= i <= 9 for i in ids) or g['comando'] == '△+○':
            avisos['Ougi fora da lista'] += 1
            continue
        linhas.append(sequencia(g['codigo'], ids, etapas, g, nome_pt(g['golpe_jp']), avisos))
    for cod, seqs in EXTRAS.items():
        for ids in seqs:
            etapas = [pal[cod, i] for i in ids]
            regra = ' > '.join(REGRAS[regra_param(a)] for a in etapas)
            g = dict(comando=None, golpe_jp=None, kawarimi=regra, kawarimi_contatos=None, kawarimi_janela_ms=None,
                     quadros_ate_primeiro_acerto=acoes[cod, ids[0]]['quadros_ate_acerto'])
            linhas.append(sequencia(cod, ids, etapas, g, nome_pt(acoes[cod, ids[-1]]['nome_jp']), avisos) + [1])

    ordem_grupo = ['combo', 'simples', 'aereo', 'outros', 'jutsu']
    ordem_dir = {'↑': 0, '→': 1, '↓': 2, '←': 3}

    def ordem(l):
        d = re.findall('[↑→↓←]', l[4])
        return l[0], ordem_grupo.index(l[1]), not l[4].startswith('←') if l[1] == 'aereo' else 0, ordem_dir.get(d[-1], 9) if d else 9, l[5]
    linhas.sort(key=ordem)

    # dano medido no jogo: [[hits, % da vida contra defesa 100] por golpe] e as observações do teste (campo fields)
    medidos = json.loads((SITE / 'data' / 'danos-medidos.json').read_text('utf-8'))['moves']
    for l in linhas:
        l += [None] * (12 - len(l)) + (medidos.get(l[0], {}).get('-'.join(map(str, l[5]))) or [None, None])

    # golpes impossíveis no jogo original que a regra atual do Lab liberou (estudo do Kawarimi)
    liberados = {}
    for g in json.loads((SITE / 'data' / 'kawarimi-estudo.json').read_text('utf-8'))['golpes']:
        for i, antes, agora in zip(g['a'], g['b'], g['n']):
            if antes == 'x' != agora and i not in liberados.setdefault(g['c'], []):
                liberados[g['c']].append(i)
    liberados = {c: sorted(ids) for c, ids in sorted(liberados.items()) if ids}

    # ação que agarra o oponente: campo de arremesso = 1 (o 2 é o golpe que vem depois)
    arremessos = {}
    for r in sorted(ler(pasta, 'acao'), key=lambda r: (codigo[r['personagem_id']], r['acao_id'])):
        if r['arremesso'] == 1:
            arremessos.setdefault(codigo[r['personagem_id']], []).append(r['acao_id'])

    gravar('golpes.json', dict(
        schema='naruto-lab.golpes', source='Workshop PAL · base gold 61c72b1 (NarutimateAccel2Lab)',
        characters=personagens, flags=flags, texts=textos, kawarimi=REGRAS, kawarimi_freed=liberados, throws=arremessos,
        move_fields=['code', 'group', 'name_pt', 'name', 'command', 'actions', 'first_hit_frames', 'kawarimi', 'contacts', 'window_ms', 'name_jp', 'unlisted', 'measured', 'test'],
        action_fields=['name', 'name_pt', 'command', 'damage', 'hits', 'chakra', 'flags', 'first_hit_frames', 'active_frames',
                       'hit_reaction', 'knockback', 'knockback_direction', 'hit_stop', 'hit_interval', 'kawarimi', 'condition', 'guard_reaction', 'first_hit_is_minimum'],
        moves=linhas, actions=saida_acoes))

    # ---- linha do tempo das animações
    tempo = {}
    for r in (r for lista in animacoes.values() for r in lista):
        a = pal.get((codigo.get(r['personagem_id']), r['acao_id']))
        if not a or r['indice'] not in [n['id'] for n in a['animations'] if not n.get('empty')]:
            continue
        tempo.setdefault(codigo[r['personagem_id']], {}).setdefault(r['acao_id'], []).append(
            [r['indice'], r['quadros'], curto(r['velocidade_pct']), r['acerto1_ini'], r['acerto1_fim'],
             r['acerto2_ini'], r['acerto2_fim'], None if r['avanco'] is None else round(r['avanco'])])
    gravar('anm-tempo.json', dict(schema='naruto-lab.anm-tempo', fps=30,
           fields=['anm', 'frames', 'speed_pct', 'hit1_start', 'hit1_end', 'hit2_start', 'hit2_end', 'advance'], actions=tempo))
    print(len(linhas), 'sequências;', collections.Counter(l[1] for l in linhas), dict(avisos))


def regra_param(a):
    return REGRAS.index('impossível') if a['flags']['Unkawarimable'] else REGRAS.index(REGRA_PARAM[int(numero(a['params']['Kawarimi Window']))])


def sequencia(cod, ids, etapas, g, pt, avisos):
    final = etapas[-1]
    base = g['comando'] or ''
    if not base or '…' in base or 'Seq' in base:
        longo = max((comando_pal((a['command'] or {}).get('text')) for a in etapas), key=lambda t: len(re.sub(r'[ +]', '', t)))
        comando = longo + (' (ar)' if final['params'].get('Type') == 'Air' and longo else '')
        avisos['comando vindo do Workshop'] += 1
    else:
        comando = base
        lido = comando_pal((final['command'] or {}).get('text'))
        setas = lambda t: re.sub('[^↑↓←→]', '', t)
        if setas(lido) != setas(re.sub(r' \(.*', '', comando)):
            avisos['seta diferente do Workshop'] += 1
            print('seta', cod, ids, comando, '|', lido)
    comando = corrigir_jutsu(cod, comando)
    grupo_ = grupo(comando, etapas)
    jp = g['golpe_jp']
    return [cod, grupo_, pt, final['name'].replace('@', '"'), comando, ids, g['quadros_ate_primeiro_acerto'],
            [REGRAS.index(r) for r in g['kawarimi'].split(' > ')], g['kawarimi_contatos'], g['kawarimi_janela_ms'], jp]


def conferir_csv(golpes, caminho):
    def linha(r):
        n = lambda v: None if v in (None, 'NULL', '') else round(float(v), 3)
        return (r['personagem'], r['forma'], None if r['comando'] in ('NULL', '') else r['comando'],
                re.sub(r'[\[\]{} ]', '', str(r['sequencia_acoes'])), r['kawarimi'], n(r['kawarimi_contatos']),
                n(r['kawarimi_janela_ms']), n(r['dano_pct_def100']))
    com = collections.Counter(linha(r) for r in csv.DictReader(open(caminho, encoding='utf-8-sig')))
    base = collections.Counter(linha(r) for r in golpes)
    print('CSV x base: linhas iguais', sum((com & base).values()), '| só no CSV', list((com - base))[:5], '| só na base', list((base - com))[:5])


def gravar(nome, dados):
    destino = SITE / 'data' / nome
    destino.write_text(json.dumps(dados, ensure_ascii=False, separators=(',', ':')), 'utf-8', newline='\n')
    print(nome, destino.stat().st_size, 'bytes')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
