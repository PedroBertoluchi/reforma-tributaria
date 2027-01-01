# Como o cálculo funciona

Ordem das validações e das contas do motor. Os três motores seguem este roteiro. Quando este texto e um caso de `vetores/` divergirem, vale o caso.

## Números

O motor usa decimal exato, nunca ponto flutuante binário.

| Operação | Regra |
|---|---|
| arredondamento | HALF_EVEN (empate vai para o par) |
| soma, subtração, multiplicação | exatas |
| divisão | 34 dígitos significativos, HALF_EVEN |
| valor monetário | 2 casas |
| alíquota | 4 casas do percentual (6 casas da fração) |
| percentual para fração e o inverso | divide e multiplica por 100 |
| publicar alíquota | `arredonda4(fracao * 100) / 100` |
| formatar moeda | 2 casas fixas, sem separador de milhar |
| formatar alíquota | arredonda a 4 casas, remove zeros à direita, mínimo de 2 casas |
| formatar quantidade | sem casas se inteira, senão 4 casas |

O pedágio rateia por maior resto. O total é `arredonda2(soma das parcelas exatas)`, cada parcela é truncada em 2 casas e os centavos que faltam vão um a um para as parcelas de maior resto, desempatando pela ordem dos trechos.

No regime geral, a saída traz os números como texto JSON: dinheiro com 2 casas, alíquota com 2 a 4, quantidade inteira ou com 4, `CST` com 3 dígitos e `cClassTrib` com 6. O pedágio devolve números JSON nos trechos e texto só nos totais. Entradas numéricas chegam como número ou texto.

## Regime geral

### Operação

1. Leitura do JSON. JSON inválido, valor fora da enumeração ou tipo errado: 400, título "Erro de sistema não previsto".
2. Validação dos campos, com os limites de `regras.entradas`: 400, título "Campos inválidos.", `detail` = "Um ou mais campos são inválidos - " seguido de um `[campo: mensagem] ` por erro.
3. `uf` ausente é derivada do município.
4. UF e município, sem olhar vigência: UF ou município inexistente, 404; município fora da UF, 422.
5. A data do fato gerador é a parte local de `dhFatoGerador`, sem converter fuso, ou de `dataHoraEmissao`. Sem as duas: 400.
6. `tpDoc`, quando informado, precisa existir em `tiposDfe` na data e ter `possuiTratamento`.
7. Os itens são calculados na ordem enviada. O primeiro erro derruba a operação inteira.
8. A saída ordena os itens por `nObj` e soma os totais a partir deles.

### Item

A ordem define qual erro sai.

1. `quantidade` ausente vale 1 e `unidade` ausente vale "UN".
2. Quando o documento permite NCM zero, `ncm` "00" ou "00000000" é descartado.
3. Base de cálculo com `gComponentesBC` preenchido: o motor calcula a base unificada, que exige `tpDoc` 55 ou 65, com natureza BEM quando há só `ncm` e SERVICO quando há só `nbs`. A conta vale para `impostoSeletivo.baseCalculo` (`baseIS`) quando há esse grupo e para `baseCalculo` (`baseRG`) quando não há. Base negativa é erro, base declarada diferente da calculada é erro (REG-034) e base ausente recebe a calculada.
4. Base de cálculo sem componentes e sem grupo `impostoSeletivo`: `baseCalculo` é obrigatória (REG-025).
5. Base de cálculo sem componentes e com grupo `impostoSeletivo`: `baseCalculo` ausente recebe `impostoSeletivo.baseCalculo + impostoInformado` (0 se ausente). Com `impostoInformado`, `baseCalculo` é igual a essa soma (REG-026). Sem ele, `baseCalculo >= impostoSeletivo.baseCalculo` (REG-027).
6. `ncm` e `nbs` juntos: REG-001. Cada um precisa existir na data: REG-002, REG-003.
7. `cst` existe para CBS e IBS: REG-004.
8. Alíquotas nominais de CBS e IBS são proibidas antes de 2028, e as do Imposto Seletivo antes de 2027 (REG-036; o oficial proíbe também as do Seletivo em 2027, ver `divergencias.md`). De 2028 em diante, se a situação do CST tem `gIBSCBS`, `cbs`, `ibsEstadual` e `ibsMunicipal` são obrigatórias (REG-037).
9. `cClassTrib` vigente para CBS e IBS (REG-005). O CST da classificação é o informado, com ou sem `ncm` e `nbs` (REG-006). Com `tpDoc`, a classificação está ligada ao documento em `tiposDfeClassificacoes` (REG-029). A classificação tem tratamento vigente em `tratamentosClassificacoes` (REG-008).
10. Tratamento com `exigeTributacaoRegular` exige `tributacaoRegular` (REG-009). A classificação regular passa pelo passo 9, não pode ter `incompativelComSuspensao` (REG-010) e é a usada no cálculo. Se o tratamento não exige o grupo e ele foi informado, a classificação dele passa pelo passo 9 (REG-005, REG-006 e, com `tpDoc`, REG-029), sem entrar no cálculo.
11. Nomenclatura, conforme as regras abaixo desta lista.
12. Grupo `impostoSeletivo`: CST do Imposto Seletivo, classificação vigente para ele e CST compatível.
13. Alíquota do Imposto Seletivo: a nominal informada prevalece. Senão, com NCM de 8 dígitos, o motor busca ad valorem e ad rem pelo prefixo mais longo, menos as exceções. Com NBS de 9 dígitos, só ad valorem.
14. Havendo alíquota: `tpDoc` diferente de NF-e e NFC-e é erro (REG-032), e a falta do grupo `impostoSeletivo` também (REG-013).
15. De 2028 em diante, NCM ou NBS com incidência e sem alíquota aplicável: REG-013 sem o grupo, REG-035 com ele.
16. Com alíquota, o motor valida quantidade e unidade e busca o tratamento da classificação do Imposto Seletivo. Sem alíquota aplicável, o grupo informado é ignorado.
17. Redutor de compra governamental (`redutoresCompraGovernamental`) e cálculo.

Nomenclatura sem `tpDoc`: o motor confere o `ncm` ou o `nbs` informado contra `ncmAplicavel` ou `nbsAplicavel`, e confere os dois quando não há nenhum. Classificação com linhas na tabela exige o código completo (REG-015, REG-016) e ligado a ela por prefixo, fora das exceções vigentes (REG-011, REG-012).

Nomenclatura com `tpDoc`: NF-e e NFC-e exigem NCM quando a classificação tem `ncmAplicavel`. NFS-e exige NCM ou NBS conforme as tabelas da classificação, e um dos dois quando ela tem ambas (REG-033). As classificações 200038 e 515001 exigem NCM na NF-e e na NFC-e e NBS na NFS-e. O código exigido segue as mesmas regras de completude e ligação, e o do outro tipo é recusado (REG-030). Quando nada é exigido, NF-e e NFC-e recusam NBS, NFS-e recusa NCM e os demais documentos seguem a regra sem `tpDoc`.

### CBS e IBS

O motor calcula o Imposto Seletivo, depois CBS, IBS estadual e IBS municipal. Cada tributo segue o tratamento da classificação, avaliando as expressões nesta ordem: `aliquota`, `aliquotaEfetiva`, `baseCalculo`, `tributoCalculado`, `tributoDevido`, `percentualDiferimento`, `valorDiferimento`.

A `aliquota` de entrada vem de `classificacoes.tipoAliquota`:

| tipoAliquota | Origem |
|---|---|
| `Padrão` (forçado na classificação 510001) | referência vigente, ajustada pela linha de `aliquotasPadrao` do ente (substitui, soma ou subtrai) |
| `Uniforme nacional (referência)` | `aliquotasReferencia` vigente; sem linha, 404 |
| `Uniforme setorial` | na monofasia, as constantes de `regras.constantes.CalculoCbsIbsService`; fora dela, alíquota por NBS ou por classificação (`aliquotasAdValorem`) |
| `Fixa` | `aliquotasAdValorem` da classificação |
| `Sem alíquota` | 0 |
| `Alíquotas Combinadas (Ad Valorem e Ad Rem)` | nenhum valor de entrada; a tabela só o usa no Imposto Seletivo |

A alíquota nominal informada substitui a origem da tabela, exceto na monofasia e nas alíquotas combinadas. Ela é aplicada diretamente quando a expressão não usa a variável `aliquota`.

- `percentualReducao` é a linha de `percentuaisReducao` como fração. `pRedutorCompraGov` é o redutor em percentual, e a expressão divide por 100.
- Tratamento com `possuiAjuste` não está implementado (CAL-007).
- `baseCalculo` é arredondada a 2 casas, exceto na monofasia. Negativa vira 0.
- `tributoCalculado` é `arredonda2` do valor exato. `tributoDevido` é `arredonda2` da expressão.
- No diferimento, `vDif` é `arredonda2` da expressão sobre o `tributoCalculado` exato, e o devido é o calculado menos `vDif`, com mínimo 0.
- O grupo de valores só sai quando a situação tem `gIBSCBS`. `gRed` sai quando a situação tem `gRed`, menos na tributação regular sem ente governamental.
- Na tributação regular, os valores principais são zerados e `gTribRegular` mostra o que seria devido pela classificação regular.
- `vIBS` é a soma do IBS estadual e do municipal.
- `gDevTrib`, `gCredPresOper`, `gCredPresIBSZFM`, `gTransfCred`, `gAjusteCompet` e `gEstornoCred` nunca são preenchidos: nenhuma entrada os aciona.

A monofasia substitui `gIBSCBS` por `gIBSCBSMono`, com `gMonoPadrao`, `gMonoReten`, `gMonoRet` e `gMonoDif` conforme as marcas da classificação. A conta é quantidade vezes alíquota ad rem, `pDif` é `(calculado - devido) / calculado * 100` em 4 casas e o total é o monofásico mais a retenção menos o diferido.

Na compra governamental (`gCompraGov`), de 1º de março de 2027 em diante, a União (ente 1) fica com tudo na CBS. Para os demais entes, `CBS' = arredonda4(CBS - CBS * transferência%)`, com o percentual de `transferenciasCbs`, e o restante vai para o IBS estadual (Estado, Distrito Federal) ou municipal (Município, Consórcio, Comitê). Cada valor é `arredonda2(vBC * alíquota)` e o diferimento é recalculado. Antes de 1º de março de 2027 não há redistribuição. Em qualquer data, `gTribCompraGov` traz os valores anteriores à redistribuição, os três tributos ganham `gRed` e a tributação regular zera o grupo.

O Imposto Seletivo usa alíquotas em 4 casas, com a ad valorem como fração. A base é `arredonda2` da expressão, e calculado e devido têm 2 casas. A saída traz `pIS`, `pISEspec` e `adRemIS` (o mesmo valor), `vBCIS`, `qTrib`, `uTrib` e `vIS`.

### Memória de cálculo

`memoriaCalculo` é o modelo de `classificacoes.memoriaCalculo` com os marcadores `[nome]` preenchidos: `norma` (`fundamentacoes.textoCurto`, obrigatória: CAL-011), `tratamento` (descrição), `base_calculo` no formato `#,##0.00` pt-BR, `aliquota_ad_valorem`, `aliquota_ad_rem`, `percentual_reducao` e `percentual_diferimento` no formato `#,##0.00##`, `valor_diferimento`, `quantidade`, `unidade`, `aliquota_desoneracao` e `montante_desoneracao` (0). Marcador desconhecido fica vazio. Sem modelo, o texto é "Texto de memória de cálculo não encontrado". Na tributação regular, o modelo é o da classificação do item.

## Expressões dos tratamentos

As colunas de expressão de `tratamentos` seguem esta gramática:

```
expr   = termo { ("+" | "-") termo }
termo  = fator { ("*" | "/") fator }
fator  = numero | variavel | "-" fator | "(" expr ")"
numero = digitos [ "." digitos ]
```

A aritmética é decimal exata, a divisão tem 34 dígitos e dividir por zero é erro. Expressão vazia ou nula não é avaliada.

Variáveis: `baseCalculo`, `baseCalculoInformada`, `impostoSeletivoInformado`, `impostoSeletivoCalculado`, `quantidade`, `aliquota`, `aliquotaEfetiva`, `aliquotaAdValorem`, `aliquotaAdRem`, `aliquotaAdRemPrincipal`, `aliquotaAdRemSecundaria`, `aliquotaReferencia`, `aliquotaPadraoOuReferencia`, `percentualReducao`, `pRedutorCompraGov`, `percentualDiferimento`, `variacaoPontoPercentual`, `pBio`, `tributoCalculado`, `ajuste`, `redutor`.

## Base de cálculo

### `base-calculo-unificada` (NF-e e NFC-e)

`tipoDocumento` é 55 ou 65 (400). O motor percorre os elementos na ordem da tabela. Um elemento compõe a base quando ano, natureza e documento são aceitos. Se não compõe e o valor é diferente de zero, gera um aviso com o motivo. `baseRG`, `baseIS` e `baseSN` somam e subtraem os elementos que se aplicam a cada uma, arredondadas a 2 casas. A saída é `avisos, baseIS, baseRG, baseSN`.

| tag | operação | bases | anos | documentos | natureza |
|---|---|---|---|---|---|
| vProd | SOMA | RG IS SN | 2026 a 2033 | 55 65 | qualquer |
| vFrete | SOMA | RG IS SN | 2026 a 2033 | 55 65 | qualquer |
| vSeg | SOMA | RG IS SN | 2026 a 2033 | 55 65 | qualquer |
| vOutro | SOMA | RG IS SN | 2026 a 2033 | 55 65 | qualquer |
| vII | SOMA | RG IS | 2026 a 2033 | 55 | BEM |
| vIS | SOMA | RG SN | 2027 a 2033 | 55 65 | qualquer |
| vDesc | SUBTRAI | RG IS SN | 2026 a 2033 | 55 65 | qualquer |
| vPIS | SUBTRAI | RG IS | 2026 a 2026 | 55 65 | qualquer |
| vCOFINS | SUBTRAI | RG IS | 2026 a 2026 | 55 65 | qualquer |
| vICMS | SUBTRAI | RG IS | 2026 a 2032 | 55 65 | BEM |
| vICMSUFDest | SUBTRAI | RG IS | 2026 a 2032 | 55 | BEM |
| vFCP | SUBTRAI | RG IS | 2026 a 2032 | 55 65 | BEM |
| vFCPUFDest | SUBTRAI | RG IS | 2026 a 2032 | 55 | BEM |
| vICMSMono | SUBTRAI | RG IS | 2026 a 2032 | 55 65 | BEM |
| vISSQN | SUBTRAI | RG IS | 2026 a 2032 | 55 65 | SERVICO |

### `base-calculo-unificada-nfse`

1. `situacao` = `locacao9903` sem o grupo `locacao`: 400.
2. Os erros de negócio se acumulam em `erros`, com status 200: optante (`opSimpNac` 3 ou 4) sem `regApIBSCBSSN` e não optante (1) com ele (`EXXX-REGAP`); locação com `opSimpNac` 2 ou 3 (`EXXX-LOC-SN`).
3. Os tipos de ajuste 101 a 105 e 199 repercutem no IBS e na CBS, e o 9 (profissional parceiro) só no Simples. Tipo desconhecido gera aviso e é ignorado. O 199 sem `xTpAjusteBC` gera o erro `LEIAUTE-XTP` e é ignorado.
4. MEI (`opSimpNac` 2) sai com `baseRG` e `baseSN` nulas, o aviso `E1302` e, se houver documentos, o erro `E0436`. O cálculo termina aqui.
5. Os ajustes do IBS e da CBS são somados (zero na locação). Soma maior que zero e maior ou igual a `vServ`: `E1534`.
6. Documentos na locação e grupo `locacao` fora dela são ignorados com aviso.
7. `baseRG` = `vServ - vDescIncond - ajustes - vISSQN (ano < 2033) - vPIS - vCOFINS (ano < 2027)`. Na locação, com `f = pCopropriedade/100`: `f*vTotOper - f*vDescIncondTot - f*somaAjustesLocImoveis - vPIS - vCOFINS (ano < 2027)`.
8. `baseSN` é nula para não optante ou sem `regApIBSCBSSN`. Senão é `vServ - vDescIncond` (na locação, `f*vTotOper - f*vDescIncondTot`) menos os ajustes. No salão parceiro com `regApIBSCBSSN` 1 ou 2, menos também os ajustes do tipo 9.
9. Optante pendente gera um aviso de ressalva.
10. As bases são arredondadas a 2 casas. Base negativa gera `BASE-NEGATIVA`.

A saída é `avisos, baseRG, baseSN, erros[{codigo, mensagem}]`.

### `is-mercadorias`

O ano é 2027 ou posterior (400). De 2033 em diante, `icms` e `iss` têm de ser zero ou ausentes. `baseCalculo` = `valorBem + ajusteAcrescimos + juros + multas + encargos + freteCobrado + outrosTributos + demaisImportancias - (cosip + ipi + descontoIncondicional + bonificacao + devolucaoVendas + icms + iss)`. Negativa: 400. Não há arredondamento.

### `cbs-ibs-mercadorias`

O ano é 2026 ou posterior. De 2027 em diante, `pis`, `pisImportacao`, `cofins` e `cofinsImportacao` têm de ser zero ou ausentes, e de 2033 em diante também `icms` e `iss`. `baseCalculo` = `valorBem + ajusteAcrescimos + juros + multas + encargos + frete + impostoSeletivo + outrosTributos + demaisImportancias - (cosip + ipi + descontoIncondicional + pis + pisImportacao + cofins + cofinsImportacao + icms + iss)`. Negativa: 400.

## Pedágio

1. Validação dos campos (400) e número de trecho duplicado (400).
2. Município de origem e de cada trecho, dentro da UF informada (404, 422).
3. Por trecho, em ordem de `numero`: alíquotas de CBS (nacional), IBS estadual (UF) e IBS municipal (município) na data de `dataHoraEmissao`. Sem alíquota: 404.

Para cada tributo, a parcela exata é `base * aliquota * extensao / extensaoTotal` e as parcelas são rateadas por maior resto. `aliquota` sai em percentual e `aliquotaEfetiva` é `aliquota * extensao / extensaoTotal`, publicada em percentual com 4 casas. `extensaoTotal` é a soma das extensões. Quando ela é zero, o motor responde 500 "Division undefined".

A saída tem as chaves em ordem alfabética em todos os níveis: `baseCalculo, cClassTrib, cst, dataHoraEmissao, extensaoTotal, municipioOrigem, total, trechos, ufMunicipioOrigem`. `total` tem `cbsTotal`, `ibsEstadualTotal` e `ibsMunicipalTotal`, cada um `{baseCalculo, valorApurado, valorDevido, valorTributo}` em texto com 2 casas. `trechos[{baseCalculo, cbs{aliquota, aliquotaEfetiva, tributoCalculado}, extensaoTrecho, ibsEstadual, ibsMunicipal, municipio, numero, uf}]` usa números JSON, com `aliquotaEfetiva` em 4 casas e `tributoCalculado` em 2. `cst` e `cClassTrib` só repetem a entrada.

## Observabilidade

A entrada é a do regime geral, e a saída dá o estado de cada item.

1. Validação dos campos da operação, sem os itens. Qualquer erro: 422.
2. UF, município, data e `tpDoc`. O primeiro erro: 422 com um único item em `errors`, de ponteiro `#/itens/-1`.
3. Por item: validação dos campos, que reúne todos os erros `VAL-` e dá `INCONSISTENCIA_ENTRADA`. Passando nela, o item segue o fluxo do regime geral e a primeira falha define código e estado. Sem alíquotas nominais o estado é `CALCULADO`, com elas `CALCULO_SIMULADO`.
4. `nObj` é o `numero` ou a posição mais 1. `total` soma só os itens calculados e não sai quando não há nenhum.

O corpo do 422 é `{"detail":"O cálculo contém N erro(s).","instance":rota,"status":422,"title":"Erros no processamento do cálculo","type":"about:blank","errors":[...]}`. Cada erro tem `{type, title, code, pointer, detail}`. `type` é `http://localhost/api/calculadora/observabilidade/erros?codigo=CODIGO`, sem o `/api` nos erros de campo da operação. O ponteiro de item é `#/itens/INDICE` ou `#/itens/INDICE/CAMPO`, com o índice a partir de 0. O detalhe dos erros `VAL-` é `Campo 'x' MENSAGEM, recebido: 'v'`.

A saída 200 é `oper{gCompraGov}, objetos[{nObj, estadoItem, tribCalc, erros}], total{tribCalc}`.

## Simples Nacional

A entrada tem os campos em texto: `id, versao, data` (AAAA-MM-DD), `tpDoc, CRT, tpRegimeIBSCBS, tpEnteGov, itens[{numero, cAtivSN, cClassTrib, ncm, nbs, baseCalculo, valorImpostoSeletivo, pIBSSN, pCBSSN}]`. O não assistido acrescenta `opSimpNac, regApIBSCBSSN, regApTribSN`, o grupo `aliquotasEfetivas` (`fatorR`, `impedimentoSublimite` e `anexoI` a `anexoV`, cada um com `pCBSSN` e `pIBSSN`, e `semRedistribuicaoISS` do III ao V) e, no item, `tribISSQN, tpRetISSQN, tpBM`.

Os erros da operação se acumulam em um 422 no formato da observabilidade, com `type` `http://localhost/calculadora/observabilidade/simples-nacional/erros?codigo=CODIGO` e ponteiro `#/campo`. Erro de item não derruba a operação.

### Assistido

1. `id`, `versao` e `data`.
2. `tpDoc`: obrigatório, com tratamento e suportado.
3. `CRT` de 1 a 4 e `tpRegimeIBSCBS` 1 ou 2. São incompatíveis CRT 4 com qualquer regime, CRT 1 ou 2 com regime 2 e CRT 3 com regime 1. Ficam fora do escopo CRT 4, regime 1 e CRT 3 sem regime.
4. `tpEnteGov` de 1 a 4 e `itens` não vazia.
5. Regime de apuração em `enquadramentosRegime` e `regimesApuracao`, para CRT 1, CRT 2 ou CRT 3 com regime 2.
6. Compra governamental com ente diferente de 1 exige fator em `transicoesAliquotaCompraGov`.

Cada item usa o `pIBSSN` e o `pCBSSN` informados.

### Não assistido

1. `id`, `versao`, `data`, `tpEnteGov` e `itens`. Depois `tpDoc`, cuja linha em `tiposDfeCalculo` define o vocabulário (`CRT` ou `NFSE`) e `maximoItens`.
2. Campos do outro vocabulário são proibidos. No `CRT`, valem os limites e as incompatibilidades do assistido. No `NFSE`, `opSimpNac` vai de 1 a 4, e `regApIBSCBSSN` e `regApTribSN` vão de 1 a 3, obrigatórios com 3 ou 4 e proibidos com 1 ou 2.
3. Regime de apuração em `enquadramentosRegime`. Sem linha vigente, a operação está fora do escopo.
4. Regime que calcula tributos exige `aliquotasEfetivas`. Alíquota mal formada é erro da operação.

A saída de regime que calcula traz `resolucaoAliquotas{fatorR, indSublimite, itens, avisos}`. Há aviso quando `geraIbs` é igual a `impedimentoSublimite` e quando `regApIBSCBSSN` 2 vem com `regApTribSN` 1.

### Item

1. `numero` é obrigatório.
2. `cClassTrib` sem tratamento implementado para o item (`NAO_IMPLEMENTADO`).
3. NCM zero é descartado quando o documento permite.
4. `baseCalculo` e o formato e a existência de `ncm` e `nbs`.
5. `valorImpostoSeletivo`: obrigatório quando o documento admite Imposto Seletivo, senão zero ou ausente.
6. `cClassTrib`: ausente, desconhecido ou incompatível com o `tpDoc` é erro. Ele define o tipo de receita bruta (`tpRBSN`).
7. Se não há erro até aqui, `ncm` e `nbs` são conferidos contra a classificação.
8. Regime que calcula: `cAtivSN` e alíquotas.

Os erros se acumulam e o item fica `INCONSISTENCIA_ENTRADA`. No não assistido, `cAtivSN` de um dígito ganha zero à esquerda. `cAtivSN` ausente, desconhecido ou inadmissível no documento (`tiposDfeAtividades`) não é erro: o item fica `NAO_CALCULADO` com `motivoEstado{codigo, descricao}`. Anexo sem uma alíquota exigida é erro (VSN-004, VSN-006).

Valores seguem `\d{1,13}(\.\d{1,2})?` e alíquotas, `\d{1,3}(\.\d{1,34})?`.

No não assistido, a alíquota é escolhida assim:

1. Atividade sem anexo: zero.
2. Atividade com anexo de fator R exige `fatorR`. Verdadeiro usa `anexoComFatorR`.
3. Anexos sem ISS têm um par único.
4. Nos anexos III, IV e V vale a primeira regra que se aplica: `impedimentoSublimite` (par sem redistribuição), situação `ISS_FORA_DO_SIMPLES` em `situacoesIssParAliquota`, atividade sem ISS no Simples (sem redistribuição), `ISS_NAO_INCIDE`, `ISENCAO_MUNICIPAL`, `ISS_RETIDO` e, por fim, `PADRAO` (com redistribuição). Se falta o par sem redistribuição, o motor usa o com redistribuição e avisa.

Os campos do ISS valem só na NFS-e e geram aviso nos demais documentos. `tribISSQN` vai de 1 a 4 e é obrigatório quando a atividade tem ISS no Simples. `tpRetISSQN` vai de 1 a 3, é obrigatório nessas atividades com `tribISSQN` 1 e é desconsiderado com `tribISSQN` diferente de 1. `tpBM` vai de 1 a 4 e é desconsiderado quando a atividade não o admite.

### Cálculo

1. `vRBSNitem` é `arredonda2(base)`, com o Imposto Seletivo quando `inIsCompoeReceita`. Tipo de receita que não compõe receita dá 0.
2. Regime que não calcula, ou motivo de não cálculo, dá `NAO_CALCULADO` só com `vRBSNitem, tpRBSN, tpRBSNDescricao`.
3. Na compra governamental, o ente 1 fica com `IBS = 0` e `CBS = CBS + IBS`. Os entes 2 a 4 ficam com `IBS = IBS + fator*CBS` e `CBS = (1-fator)*CBS`.
4. As alíquotas são arredondadas a `casasAliquotaCalculo`, quando há valor.
5. `vBC = arredonda2(vRBSNitem * fatorReceita)`. Cada tributo é `arredonda2(vRBSNitem * fatorReceita * aliquota / 100)`, sem partir do `vBC` arredondado.
6. `destinoDevido` ou `destinoPendenteSuspenso` do regime manda o valor para devido, pendente/suspenso ou zero. O IBS só existe com `geraIbs`.
7. `totalItem` é IBS devido mais CBS devida mais Imposto Seletivo.

## Erros

Códigos, status e mensagens: `dados/nucleo.json` (`erros` e `regras.enumeracoes`) e `dados/simples.json` (`regras.enumeracoes`). No regime geral o corpo é `{detail, instance, status, title, type}`, com `type` `http://localhost/errors/CAMINHO`, e `%s` e `%d` da mensagem são preenchidos na ordem.
