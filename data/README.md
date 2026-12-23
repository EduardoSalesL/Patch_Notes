# Catálogos de 18 e 19 de dezembro de 2026

A publicação compara os fechamentos da main de NarutimateAccel2Lab, no horário de Brasília.

| Dia | Commit | Comandos da regra geral | Entregas | SHA-256 do PNACH em LF |
|---|---|---:|---:|---|
| 18/12 | e80388a | 9.371 | 21 | 2abdadf5fb456efd63119a8af9ff13167c4112cda2993b715f2e9a0cd6a5979d |
| 19/12 | f22f0b1 | 10.206 | 21 | b2d13f3554360c718a348b5898980a23f140db773344cc16ce47a06ff40e923e |

A versão de 19/12 aguarda teste conjunto. Medições de uma entrega ou de uma versão intermediária têm alcance limitado.

- `patch-notes-01.json` reúne as notas por dia, as diferenças de custo entre fechamentos, as regras vigentes e as mudanças por personagem. Os seis custos de 18/12 usam a versão anterior a 90ed22a como referência. Os 36 de 19/12 incluem a rodada final de 29.
- `awakening-current.json` e `personagens.json` usam o gerador `barra_awakening/gerar.py`. Há 62 personagens base e 12 transformações. TS Hinata pode ativar com 145 ou 195 pontos. Chiyo alterna livremente. As propriedades combinam o inventário anterior e as revisões registradas em DISCOVERY_PROPOSTA_AWAKENINGS e DISCOVERY_BARRA_AWAKENING.
- `kawarimi-current.json` reúne 651 pares de personagem e ação de `kawarimi_proposta2/mudancas.json`. Das 642 mudanças de janela ou sorteio e 11 liberações, duas ações recebem ambas as mudanças (DDR 44 e TOV 29).
- O catálogo original do ELF japonês, os 198 Ougis e os 74 movesets do Workshop PAL permanecem separados da regra geral. As imagens são os retratos do próprio site.
- Os dados de itens, efeitos, especiais BTL, projéteis e vínculos por personagem mantêm a referência a a179bf62. Os campos pendentes são desconhecidos.
- `golpes.json` reúne as 1.105 sequências e as 3.427 ações dos 74 perfis usadas por `moveset.html`; `anm-tempo.json` traz os quadros de cada animação. Os dois saem de `tools/gerar_golpes.py`, que cruza `movesets/*.json` (Workshop PAL) com a base gold e silver do NarutimateAccel2Lab (commit 61c72b1). As sequências, os comandos, o Kawarimi e o dano conferem com `dados_combos_personagens.csv`. Os Ougi ficam fora porque o dano deles não foi extraído.
- `kawarimi-estudo.json` alimenta `kawarimi.html` com 1.141 golpes de 74 personagens e formas. A regra original, os contatos e o dano que passa são do estudo de Henrique Sales (`dados/base-sql-notebook`, 1a784f7). A regra atual é `kawarimi_proposta2/mudancas.json` da main 5cdbc1c, de 23/12. O campo `s1` só existe quando o estudo tem a conta para a mesma sequência de regras.
- `atributos.json` traz os 31 parâmetros dos 74 perfis usados por `personagens.html`, antes embutidos em `atributos-personagens.html`. Os 62 perfis base vêm do UN5 Modding Workshop e os 12 LVL 2, do ELF japonês. O campo `elf` só aparece preenchido quando o valor do editor difere de `awakening_74_31_atributos_efeitos_elf_jp.json`.
- `itens-jogo.json` alimenta `itens.html` com 26 itens da fase e 34 especiais. Dano, efeitos, donos e ícones (`assets/itens`, `assets/botoes`) saem do ELF, do BTL e do `BATTLEGAUGE.CCS` da versão japonesa por `tools/gerar_itens.py`. O site mostra os ícones ampliados em 4 vezes por `tools/ampliar_icones.py`; os do jogo ficam nas pastas `original`. Os textos, as medições e as dúvidas são escritos no próprio gerador. O dano é a fração da vida gravada em cada projétil, antes da defesa do alvo. A versão PAL não foi conferida. As durações ficam em ticks; a página divide por 30. A taxa vem de duas gravações do NarutimateAccel2Lab: 600 ticks em cerca de 1.202 quadros (MATRIZ_OUGI_AWAKENINGS, FIR) e metade disso em 602 a 604 quadros (DISCOVERY_PROPOSTA_AWAKENINGS, Asuma). O contador está em `0x00304D60` e o ajuste pelo atributo Item em `0x00306980`.
