# Publicação dos catálogos · 18/12/2026

Versão de referência da main do Naruto Lab: `bab74d42`. Regra geral: 8.583 comandos em 21 entregas, SHA-256 `708f476d4198b2ad631503e5572d4897abdb1a314b2815f78dc206d131cc5d7b`.

- `patch-notes-01.json`: inventário consolidado das entregas atuais, por personagem e frentes pendentes. Não equivale a confirmação comportamental integrada.
- `personagens.json`: projeção dos 74 perfis, atributos estáticos do ELF JP, cobertura pública de Ougi e moveset, e regra atual.
- `awakening-current.json`: custos, duração e efeitos do gerador da barra; multiplicadores ELF e propriedades adicionais do inventário de 17/12, com os ajustes da regra geral de 18/12, destacando limites de validação. Catálogo original permanece separado.
- `itens.json`, `efeitos-itens.json`, `especiais-btl.json`, `projeteis.json`: projeções do catálogo estruturado. Duração em ticks; coeficientes brutos não são automaticamente velocidade ou dano final. `item-especial.json`: vínculos pendentes por perfil.
- `kawarimi-current.json`: 651 ACTs de 74 perfis, pela planilha do time de 18/12; configuração candidata, a validar em luta.

Não foram copiados caminhos locais, endereços de memória de fontes privadas, dados pessoais ou blobs de jogo. Os 74 retratos já públicos na página de atributos foram reaproveitados como arquivos de imagem compartilhados (sem criar arte nova). Os cartões usam esses arquivos. A escala de atributos, os catálogos de Ougi e os movesets originais não foram substituídos por valores candidatos.

Os arquivos `itens.json`, `efeitos-itens.json`, `especiais-btl.json`, `projeteis.json` e `item-especial.json` não mudaram desde `a179bf62` e mantêm essa referência no campo `source`.
