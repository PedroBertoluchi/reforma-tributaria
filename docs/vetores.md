# Vetores e dados

## Casos

Cada arquivo de casos em `vetores/` é uma lista JSON com um caso por linha, no formato `{"nome","caminho","entrada","status","saida"}`. Todas as rotas são POST.

| Pasta em `vetores/` | Rota | Observação |
|---|---|---|
| `regime-geral` | `/api/calculadora/regime-geral` | sem o campo `caminho` |
| `observabilidade` | `/api/calculadora/observabilidade/regime-geral` | |
| `pedagio` | `/api/calculadora/pedagio` | |
| `base-calculo` | `/api/calculadora/base-calculo/{base-calculo-unificada, base-calculo-unificada-nfse, cbs-ibs-mercadorias, is-mercadorias}` | |
| `simples-nacional` | `/api/calculadora/observabilidade/simples-nacional` e `/nao-assistido` | |
| `regressao` | várias, no campo `rota` | um caso para cada defeito corrigido, escrito à mão |
| `base-alterada` | várias, no campo `rota` | ver [Base alterada](#base-alterada) |

`status` e `saida` são comparados por igualdade, inclusive a ordem dos campos. Campos nulos são omitidos, salvo onde o caso mostra `null`.

## Normalizações

Os casos são gerados com os cabeçalhos `Host: localhost` e `Accept-Language: pt-BR` e a JVM em `pt_BR`. Na `saida`:

- o campo `timestamp` dos erros é removido;
- em `base-calculo-unificada`, `avisos` é ordenado, porque no motor oficial a ordem varia entre execuções;
- pelo mesmo motivo, são ordenados os trechos `[campo: mensagem]` de "Um ou mais campos são inválidos" e as listas `errors` e `erros` formadas só por códigos `VAL-`;
- nada mais muda: números e textos são os bytes devolvidos.

## Base alterada

`vetores/base-alterada/` cobre o que o motor faz quando tabelas vazias ou quase vazias recebem linhas. As linhas são inventadas (`ferramentas/casos/linhas-alteradas.mjs`, ids a partir de 900001) e as saídas são do motor oficial sobre uma cópia da base com elas. O formato difere das outras pastas.

- `linhas.json`: o mesmo formato de `nucleo.json.tabelas` (`{tabela: {colunas, linhas}}`), só com o acrescentado. A base do teste é `nucleo.json` com essas linhas ao fim de cada tabela.
- `casos.json`: `{"nome","rota","entrada","status","saida"}`, com o caminho completo em `rota`.

| Tabela | Linhas na base | Quem consulta |
|---|---|---|
| `aliquotasPadrao` | 0 | regime geral, observabilidade, pedágio |
| `aliquotasReferencia` | 3, só 2026 | os mesmos |
| `aliquotasAdValoremServico`, `excecoesAdValoremServico` | 0 | Imposto Seletivo por NBS e alíquota uniforme setorial |
| `excecoesAdValoremProduto` | 1 | Imposto Seletivo por NCM |
| `aliquotasAdRem` (valor nulo), `aliquotasAdRemProduto`, `excecoesAdRemProduto`, `unidadesMedida` | 2, 3, 0, 5 | Imposto Seletivo ad rem |
| `excecoesNbsAplicavel` | 0 | regime geral, observabilidade, Simples |
| `redutoresCompraGovernamental` | 1, valor 0 | compra governamental; nenhum caso a altera |

Os casos fixam estes comportamentos:

- na alíquota própria, a CBS usa a linha sem UF e sem município, o IBS estadual a da UF e o municipal a do município. Linha com os dois nunca é usada, e cada linha vale só na própria vigência e na da referência ligada;
- alíquota própria que resulta negativa dá 500, e não o 422 de alíquota negativa (na observabilidade, `FALHA_TECNICA` com `CAL-999`);
- duas linhas vigentes para o mesmo ente dão 500 "Query did not return a unique result";
- no ad valorem por NBS e na uniforme setorial, mais de uma linha é 422, mesmo com prefixos de tamanhos diferentes. No ad valorem por NCM vence o prefixo mais longo;
- no ad valorem e no ad rem vale a vigência do vínculo com o NCM ou NBS, não a da linha de alíquota;
- uma linha nova de redutor se sobrepõe à atual, que não tem fim. Testá-la exige alterar a linha existente, o que `linhas.json` não representa.

## Dados

Os arquivos de `dados/` têm chaves ordenadas, decimais como texto e datas `AAAA-MM-DD`. Uma linha vale quando `inicio <= data` e (`fim` é nulo ou `data <= fim`).

Em `nucleo.json` e `simples.json`, cada tabela é `tabelas.NOME` = `{"colunas":[...],"linhas":[[...]]}`, `regras` guarda constantes, enumerações e validações de entrada, e `erros` guarda as mensagens (`excecoes` e `problemas` só no núcleo).

Relações do núcleo: `classificacoes.situacao` aponta para `situacoesTributarias.id`; `tributosSituacoes` liga situação a tributo (1 IS, 2 CBS, 3 IBS estadual, 4 IBS municipal, conforme `tributos`); `tratamentosClassificacoes` liga classificação a tratamento; `*.classificacao`, `*.tipoDfe`, `*.vinculo` apontam para o `id` correspondente; `municipios.uf` aponta para `ufs.codigo`.
