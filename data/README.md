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
- O catálogo original do ELF japonês, os 198 Ougis e os 24 movesets do Workshop PAL permanecem separados da regra geral. As imagens são os retratos do próprio site.
- Os dados de itens, efeitos, especiais BTL, projéteis e vínculos por personagem mantêm a referência a a179bf62. Os campos pendentes são desconhecidos.
- `kawarimi-estudo.json` alimenta `kawarimi.html` com 1.141 golpes de 74 personagens e formas. A regra original, os contatos e o dano que passa são do estudo de Henrique Sales (`dados/base-sql-notebook`, 1a784f7). A regra atual é `kawarimi_proposta2/mudancas.json` da main 5cdbc1c, de 23/12. O campo `s1` só existe quando o estudo tem a conta para a mesma sequência de regras.
