# Fontes JSON do site

As páginas de catálogo carregam JSON local da pasta data/. A estrutura já está pronta para receber registros; records vazio significa que os dados ainda não foram carregados ou confirmados.

## Arquivos

- awakening_74_31_atributos_efeitos_elf_jp.json: catálogo estático japonês de atributos e efeitos.
- ougi.json: um registro por Ougi associado a um perfil.
- moveset.json: um registro por ataque/variação ACT, com ligação para ANM.
- item-especial.json: dados separados de projétil base e item especial inicial.
- itens.json: catálogo geral de itens.

Cada JSON de tabela declara columns e records. Para preencher a página, mantenha as chaves de columns e acrescente objetos a records. Use status e source nos registros para distinguir extração, medição e confirmação. Não preencha lacunas com valores estimados sem marcar a estimativa.

As páginas usam catalog-renderer.js para filtrar os registros. Não é necessário alterar o HTML quando os dados mantêm as chaves definidas nos JSONs.
