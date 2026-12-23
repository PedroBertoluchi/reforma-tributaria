# Motor de cálculo: guia para portar

Descreve o comportamento da calculadora oficial (regime geral 1.7.3, Simples Nacional 1.0.2, base V0074). Quando este texto e um vetor de teste divergirem, vale o vetor.

## 1. Vetores e rotas

Cada caso é `{"nome","caminho","entrada","status","saida"}`, um por linha. Todas as rotas são POST.

| Pasta em `vetores/` | Rota | Observação |
|---|---|---|
| `regime-geral` | `/api/calculadora/regime-geral` | sem o campo `caminho` |
| `observabilidade` | `/api/calculadora/observabilidade/regime-geral` | |
| `pedagio` | `/api/calculadora/pedagio` | |
| `base-calculo` | `/api/calculadora/base-calculo/{base-calculo-unificada, base-calculo-unificada-nfse, cbs-ibs-mercadorias, is-mercadorias}` | |
| `simples-nacional` | `/api/calculadora/observabilidade/simples-nacional` e `/nao-assistido` | |

Condições em que os vetores foram gerados e normalizações aplicadas à `saida`:

- cabeçalhos `Host: localhost` e `Accept-Language: pt-BR`, JVM em `pt_BR`;
- o campo `timestamp` dos erros é removido;
- em `base-calculo-unificada`, `avisos` é ordenado (no motor a ordem varia entre execuções);
- os trechos `[campo: mensagem]` de "Um ou mais campos são inválidos" e as listas `errors` e `erros` formadas só por códigos `VAL-` são ordenados pelo mesmo motivo;
- nada mais é alterado: números e textos são os bytes devolvidos.

Compare `status` e `saida` por igualdade, inclusive a ordem dos campos. Campos nulos são omitidos, salvo onde o vetor mostra `null`.

## 2. Números

Use decimal exato. Nunca ponto flutuante binário.

| Operação | Regra |
|---|---|
| arredondamento | HALF_EVEN (empate vai para o par) |
| soma, subtração, multiplicação | exatas |
| divisão | 34 dígitos significativos, HALF_EVEN |
| valor monetário | 2 casas |
| alíquota | 4 casas do percentual (6 casas da fração) |
| `percentualParaFracao` / `fracaoParaPercentual` | divide / multiplica por 100 |
| publicar alíquota | `arredonda4(fracao * 100) / 100` |
| formatar moeda | 2 casas fixas, sem separador de milhar |
| formatar alíquota | arredonda a 4 casas, remove zeros à direita, mínimo de 2 casas |
| formatar quantidade | sem casas se inteira, senão 4 casas |

Rateio por maior resto (`ratearValorFiscal`, usado no pedágio): o total é `arredonda2(soma das parcelas exatas)`; cada parcela é truncada em 2 casas; os centavos que faltam vão um a um para as parcelas de maior resto, desempatando pela ordem dos trechos.

Formato na saída do regime geral (texto JSON entre aspas): dinheiro com 2 casas; alíquota com 2 a 4 casas; quantidade inteira ou com 4 casas; `CST` com 3 dígitos; `cClassTrib` com 6; `uTrib` de 1 a 6 caracteres. O pedágio devolve números JSON crus nos trechos e texto só nos totais. Entradas numéricas podem chegar como número ou texto.

## 3. Regime geral

### 3.1 Fluxo da operação

1. Desserialização. JSON inválido, enum ou tipo errado: 400, título "Erro de sistema não previsto".
2. Validação de campos (bean validation; limites em `regras.entradas`): 400, título "Campos inválidos.", `detail` = "Um ou mais campos são inválidos - [campo: mensagem] " repetido por erro.
3. `uf` ausente: derivada do município.
4. `validarUf`, depois `validarMunicipio` (ignora vigência): município inexistente 404; fora da UF 422.
5. Data do fato gerador = parte local de `dhFatoGerador` (sem converter fuso); na falta, `dataHoraEmissao`; sem nenhuma: 400.
6. `tpDoc`, se informado: buscar em `tiposDfe` vigente (não encontrado / `possuiTratamento` falso são erros).
7. Itens processados em paralelo e ordenados por `nObj`. O primeiro erro derruba a operação inteira.
8. Totais somados a partir dos itens.

### 3.2 Fluxo do item (a ordem define qual erro sai)

1. Padrões: `quantidade` = 1, `unidade` = "UN".
2. Se o documento permite NCM zero, `ncm` "00" ou "00000000" vira nulo.
3. Base de cálculo:
   - com `gComponentesBC` preenchido: calcula a base unificada (seção 6) com natureza BEM se há só `ncm`, SERVICO se há só `nbs`. Com grupo `impostoSeletivo` usa `baseIS`, senão `baseRG`. Base negativa é erro; base declarada diferente da calculada é erro (REG-034); base ausente recebe a calculada.
   - sem componentes: sem grupo IS, `baseCalculo` é obrigatória (REG-025). Com grupo IS, `impostoSeletivo.baseCalculo` é obrigatória; se `baseCalculo` falta, vale `impostoSeletivo.baseCalculo + impostoInformado (0 se ausente)`; se `impostoInformado` existe, `baseCalculo` deve ser igual à soma (REG-026); senão `baseCalculo >= impostoSeletivo.baseCalculo` (REG-027).
4. `ncm` e `nbs` juntos: REG-001. Existência com vigência: REG-002 / REG-003.
5. `cst` existe para o tributo 2 (CBS/IBS): REG-004.
6. Alíquotas nominais: antes de 2027 são proibidas (REG-036); de 2027 em diante, se a situação do CST tem `gIBSCBS`, `cbs`, `ibsEstadual` e `ibsMunicipal` são obrigatórias (REG-037).
7. Classificação (`cClassTrib`, tributo 2) vigente: REG-005. CST da classificação diferente do informado (verificado quando há `ncm` ou `nbs`): REG-006. Vínculo com o `tpDoc` em `tiposDfeClassificacoes`: REG-029. Tratamento vigente em `tratamentosClassificacoes`: REG-008. Classificação sem tratamento implementado: CAL-007.
8. Se o tratamento tem `exigeTributacaoRegular`: `tributacaoRegular` obrigatório (REG-009); os passos 7 e 9 repetem para a classificação regular, que não pode ter `incompativelComSuspensao` (REG-010).
9. Nomenclatura. Com `tpDoc`: regras por documento (NCM em NFS-e, NF-e e NFC-e; NBS só em NFS-e), modo permissivo, exceções `NomenclaturaService.EXCEPTION_CLASSIFICACOES`. Sem `tpDoc`: se houver `ncm`, checa `ncmAplicavel`; se houver `nbs`, `nbsAplicavel`; sem nenhum dos dois, checa ambos. Vínculo é por prefixo de código, menos as exceções vigentes; classificação com `nomenclatura` vinculada pode exigir código completo (REG-011, 012, 015, 016, 030, 031, 033).
10. Grupo `impostoSeletivo`: CST para o tributo 1, classificação IS vigente, CST compatível.
11. Alíquota do IS: nominal informada prevalece; senão ad valorem pelo NCM (prefixo mais longo, menos exceções). Os valores ad rem do banco não são usados no cálculo.
12. IS com `tpDoc` diferente de NFE/NFCE: REG-032.
13. De 2027 em diante, NCM com incidência de IS sem grupo: REG-013; com grupo e sem alíquota: REG-035.
14. Com alíquota de IS: valida quantidade e unidade, busca o tratamento da classificação IS. Sem alíquota aplicável, o grupo IS informado é ignorado.
15. Redutor de compra governamental (`redutoresCompraGovernamental`) e cálculo.

### 3.3 Cálculo de CBS, IBS estadual e IBS municipal

Ordem: IS, depois CBS, IBS-UF, IBS-Mun. Cada tributo segue o tratamento da classificação, avaliando as expressões nesta ordem: `aliquota`, `aliquotaEfetiva`, `baseCalculo`, `tributoCalculado`, `tributoDevido`, `percentualDiferimento`, `valorDiferimento`.

`aliquota` de entrada conforme `classificacoes.tipoAliquota`:

| tipoAliquota | Origem |
|---|---|
| `Padrão` (forçado para a classificação 510001) | nominal informada; senão padrão do ente (referência mais ou menos o ajuste de `aliquotasPadrao`, hoje vazia) |
| `Uniforme nacional (referência)` | `aliquotasReferencia` vigente; sem linha: 404 |
| `Uniforme setorial` | monofasia: constantes de `CalculoCbsIbsService` (gasolina A, EAC, `PBIO`, `PDIF`, `VARIACAO_EAC`); senão alíquota por NBS ou por classificação (`aliquotasAdValorem`) |
| `Fixa` | alíquota fixa |
| `Sem alíquota` | 0, salvo nominal |
| `Alíquotas Combinadas (Ad Valorem e Ad Rem)` | combinação das anteriores |

- `percentualReducao` = percentual de `percentuaisReducao` como fração. `pRedutorCompraGov` = valor em percentual (a expressão divide por 100).
- Alíquota nominal é aplicada diretamente quando a expressão não usa a palavra `aliquota`.
- `possuiAjuste` verdadeiro: não implementado (CAL-007).
- Alíquotas publicadas passam por "publicar alíquota".
- `baseCalculo`: arredonda a 2 casas (exceto monofasia); negativa vira 0.
- `tributoCalculado` = arredonda2 do valor exato. `tributoDevido` = arredonda2 da expressão.
- Diferimento: `vDif` = arredonda2 da expressão usando o `tributoCalculado` exato; devido = calculado menos `vDif`, mínimo 0.
- O grupo de valores só sai se a situação tem `gIBSCBS`. `gRed` só se a situação tem `gRed` (e não quando há tributação regular sem ente governamental).
- Tributação regular: os valores principais são zerados e `gTribRegular` mostra o que seria devido pela classificação regular.
- `vIBS` = IBS-UF + IBS-Mun. O IBS é calculado quando a aplicação está com IBS habilitado (está).
- `gDevTrib`, `gCredPresOper`, `gCredPresIBSZFM`, `gTransfCred`, `gAjusteCompet` e `gEstornoCred` nunca são preenchidos: nenhuma entrada os aciona. Devolução e crédito presumido não são produzidos pelo motor.
- Monofasia: grupos `gMonoPadrao`, `gMonoReten`, `gMonoRet`, `gMonoDif` conforme as marcas da classificação; quantidade vezes alíquota ad rem; `pDif` = `(calculado - devido) / calculado * 100` em 4 casas; total = monofásico + retenção - diferido.

Compra governamental (`gCompraGov`), a partir de 2027 (antes, nada muda): União (ente 1) fica com tudo na CBS. Para os demais, `CBS' = arredonda4(CBS - CBS * transferência%)` (`transferenciasCbs`) e o restante vai para o IBS estadual (Estado, Distrito Federal) ou municipal (Município, Consórcio, Comitê). Valores = `arredonda2(vBC * alíquota)`, diferimento recalculado, tudo zerado quando há tributação regular. A saída traz `gTribCompraGov` com os valores originais.

Imposto Seletivo: alíquotas em 4 casas; ad valorem como fração; base = arredonda2 da expressão; calculado e devido em 2 casas. Saída: `pIS`, `pISEspec` e `adRemIS` (mesmo valor), `vBCIS`, `qTrib`, `uTrib`, `vIS`.

### 3.4 Memória de cálculo

Texto em `memoriaCalculo`, montado do modelo de `classificacoes.memoriaCalculo` com marcadores `[nome]`: norma (`fundamentacoes.textoCurto`), tratamento (descrição), `base_calculo` no formato `#,##0.00` pt-BR; `aliquota_ad_valorem`, `aliquota_ad_rem`, `percentual_reducao`, `percentual_diferimento` no formato `#,##0.00##`; `valor_diferimento`, `quantidade` (texto do decimal), `unidade`, `aliquota_desoneracao`, `montante_desoneracao` (0). Marcador desconhecido vira vazio. Sem modelo: "Texto de memória de cálculo não encontrado". Use os vetores como referência dos textos exatos.

## 4. Linguagem das expressões

As colunas de expressão de `tratamentos` usam:

```
expr   = termo { ("+" | "-") termo }
termo  = fator { ("*" | "/") fator }
fator  = numero | variavel | "(" expr ")"
numero = digitos [ "." digitos ]
```

Aritmética decimal exata; divisão com 34 dígitos; divisão por zero é erro. Se a expressão inteira for o nome de uma variável, devolve o valor dela. Expressão vazia ou nula não é avaliada.

Variáveis: `baseCalculo`, `baseCalculoInformada`, `impostoSeletivoInformado`, `impostoSeletivoCalculado`, `quantidade`, `aliquota`, `aliquotaEfetiva`, `aliquotaAdValorem`, `aliquotaAdRem`, `aliquotaAdRemPrincipal`, `aliquotaAdRemSecundaria`, `aliquotaReferencia`, `aliquotaPadraoOuReferencia`, `percentualReducao`, `pRedutorCompraGov`, `percentualDiferimento`, `variacaoPontoPercentual`, `pBio`, `tributoCalculado`, `ajuste`, `redutor`.

Expressões distintas na base (com a quantidade de tratamentos):

| Coluna | Expressão | Tratamentos |
|---|---|---|
| aliquota | (nula) | 1 |
| aliquota | (vazia) | 1 |
| aliquota | `(1-pBio)*aliquotaAdRemPrincipal+pBio*aliquotaAdRemSecundaria` | 3 |
| aliquota | `0` | 7 |
| aliquota | `aliquotaAdRemPrincipal` | 3 |
| aliquota | `aliquota` | 28 |
| aliquotaEfetiva | (nula) | 1 |
| aliquotaEfetiva | (vazia) | 3 |
| aliquotaEfetiva | `0` | 1 |
| aliquotaEfetiva | `aliquota*(1-percentualReducao)*(1-pRedutorCompraGov/100)` | 33 |
| aliquotaEfetiva | `aliquotaAdRemSecundaria` | 4 |
| aliquotaEfetiva | `aliquota` | 1 |
| baseCalculo | `(baseCalculoInformada-impostoSeletivoInformado+impostoSeletivoCalculado)*(1-100/100)` | 1 |
| baseCalculo | `0` | 1 |
| baseCalculo | `baseCalculoInformada*0.5` | 1 |
| baseCalculo | `baseCalculoInformada-impostoSeletivoInformado+impostoSeletivoCalculado` | 31 |
| baseCalculo | `baseCalculoInformada` | 2 |
| baseCalculo | `quantidade` | 7 |
| tributoCalculado | `(variacaoPontoPercentual/100)*quantidade*(pBio/(1-pBio))*aliquotaAdRemSecundaria` | 3 |
| tributoCalculado | `0` | 2 |
| tributoCalculado | `baseCalculo*aliquotaAdValorem+quantidade*aliquotaAdRem` | 1 |
| tributoCalculado | `baseCalculo*aliquotaEfetiva` | 34 |
| tributoCalculado | `quantidade*aliquotaAdRemPrincipal` | 3 |
| tributoDevido | (vazia) | 1 |
| tributoDevido | `(pBio/(1-pBio))*quantidade*aliquotaAdRemSecundaria` | 1 |
| tributoDevido | `0` | 1 |
| tributoDevido | `quantidade*aliquotaAdRemPrincipal*(1-percentualDiferimento)` | 1 |
| tributoDevido | `quantidade*aliquota` | 3 |
| tributoDevido | `tributoCalculado` | 36 |
| percentualDiferimento | (nula) | 40 |
| percentualDiferimento | (vazia) | 1 |
| percentualDiferimento | `1.00` | 2 |
| valorDiferimento | (nula) | 40 |
| valorDiferimento | (vazia) | 1 |
| valorDiferimento | `tributoCalculado*1.00` | 2 |

## 5. Ordem dos campos na saída do regime geral

```
oper, objetos, total
objeto: nObj, tribCalc, calculoSimulado
tribCalc: IS, IBSCBS
IS: CSTIS, cClassTribIS, vBCIS, pIS, pISEspec, adRemIS, uTrib, qTrib, vIS, memoriaCalculo
IBSCBS: CST, cClassTrib, indDoacao, gIBSCBS, gIBSCBSMono, gTransfCred, gAjusteCompet, gEstornoCred,
        gCredPresOper, gCredPresIBSZFM, memoriaCalculo{cbs, ibsUF, ibsMun}
gIBSCBS: vBC, gIBSUF, gIBSMun, vIBS, gCBS, gTribRegular, gTribCompraGov
gIBSUF: pIBSUF, gDif{pDif, vDif}, gDevTrib, gRed{pRedAliq, pAliqEfet}, vIBSUF   (gIBSMun e gCBS idem)
gTribRegular: CSTReg, cClassTribReg, pAliqEfetRegIBSUF, vTribRegIBSUF, pAliqEfetRegIBSMun,
              vTribRegIBSMun, pAliqEfetRegCBS, vTribRegCBS
gTribCompraGov: pAliqIBSUF, vTribIBSUF, pAliqIBSMun, vTribIBSMun, pAliqCBS, vTribCBS
gIBSCBSMono: gMonoPadrao{qBCMono, adRemIBS, adRemCBS, vIBSMono, vCBSMono},
  gMonoReten{qBCMonoReten, adRemIBSReten, vIBSMonoReten, adRemCBSReten, vCBSMonoReten},
  gMonoRet{qBCMonoRet, adRemIBSRet, vIBSMonoRet, adRemCBSRet, vCBSMonoRet},
  gMonoDif{pDifIBS, vIBSMonoDif, pDifCBS, vCBSMonoDif}, vTotIBSMonoItem, vTotCBSMonoItem
total.tribCalc: ISTot{vIS} (só se houver IS), IBSCBSTot{vBCIBSCBS,
  gIBS{gIBSUF{vDif, vDevTrib, vIBSUF}, gIBSMun{vDif, vDevTrib, vIBSMun}, vIBS, vCredPres, vCredPresCondSus},
  gCBS{vDif, vDevTrib, vCBS, vCredPres, vCredPresCondSus},
  gMono{vIBSMono, vCBSMono, vIBSMonoReten, vCBSMonoReten, vIBSMonoRet, vCBSMonoRet},
  gEstornoCred{vIBSEstCred, vCBSEstCred}}
oper.gCompraGov: tpEnteGov, pRedutor, tpOperGov
```

## 6. Base de cálculo

### 6.1 `base-calculo-unificada` (NF-e e NFC-e)

`tipoDocumento` deve ser 55 ou 65 (400). Percorre os elementos na ordem da tabela. Um elemento compõe a base se o ano está na vigência, a natureza e o documento são aceitos; se não compõe e o valor é diferente de zero, gera um aviso com o motivo. `baseRG`, `baseIS`, `baseSN` = soma menos subtração dos elementos que se aplicam a cada base, arredondadas a 2 casas. Saída: `avisos, baseIS, baseRG, baseSN`.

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

### 6.2 `base-calculo-unificada-nfse`

Ordem:

1. `situacao` = `locacao9903` sem o grupo `locacao`: 400.
2. Erros de negócio (acumulam em `erros`, status 200): optante sem `regApIBSCBSSN` (`EXXX-REGAP`); não optante com ele (`EXXX-REGAP`); locação com situação do Simples que veda locação (`EXXX-LOC-SN`).
3. Documentos: tipo desconhecido gera aviso e é ignorado; 199 sem `xTpAjusteBC` gera `LEIAUTE-XTP` e é ignorado.
4. MEI: `baseRG` e `baseSN` nulas, aviso `E1302`, e `E0436` se houver documentos. Termina aqui.
5. Soma dos ajustes que repercutem em IBS/CBS (zero se locação). Se maior que zero e maior ou igual a `vServ`: `E1534`.
6. Avisos: documentos em locação são ignorados; grupo `locacao` fora de locação é ignorado.
7. `baseRG` = `vServ - vDescIncond - ajustes - vISSQN (ano < 2033) - vPIS - vCOFINS (ano < 2027)`. Em locação: `f = pCopropriedade/100`; `f*vTotOper - f*vDescIncondTot - f*somaAjustesLocImoveis - vPIS - vCOFINS (ano < 2027)`.
8. `baseSN`: nula se a situação não permite base SN ou `regApIBSCBSSN` é nulo; senão `vServ - vDescIncond` (locação: `f*vTotOper - f*vDescIncondTot`), menos os ajustes IBS/CBS; no salão parceiro, se o regime calcula base SN, menos os ajustes do profissional parceiro (tipo 9).
9. Optante pendente: aviso de ressalva.
10. Arredonda a 2 casas; base negativa gera `BASE-NEGATIVA`.

Saída: `avisos, baseRG, baseSN, erros[{codigo, mensagem}]`.

`TipoAjusteNfse`:

| codigo | nome | repercuteIbsCbs | repercuteSN | requerDescricao |
|---|---|---|---|---|
| 101 | SUBCONTRATACAO | true | false | false |
| 102 | CONSORCIO | true | false | false |
| 103 | INTERMEDIACAO | true | false | false |
| 104 | CESSAO_MAO_OBRA | true | false | false |
| 105 | RESSARCIMENTO | true | false | false |
| 199 | OUTROS | true | false | true |
| 9 | PROFISSIONAL_PARCEIRO | false | true | false |

`OpcaoSimplesNacional`:

| baseSNInaplicavel | codigo | descricao | exigeRegimeApuracao | isMei | isOptante | isPendente | nome | proibeRegimeApuracao | vedaLocacao |
|---|---|---|---|---|---|---|---|---|---|
| true | 1 | Não Optante | false | false | false | false | NAO_OPTANTE | true | false |
| true | 2 | MEI | false | true | false | false | MEI | false | true |
| false | 3 | Optante ME/EPP | true | false | true | false | OPTANTE_ME_EPP | false | true |
| false | 4 | Optante Pendente | true | false | true | true | OPTANTE_PENDENTE | false | false |

`RegimeApuracaoIbsCbsSN`:

| codigo | descricao | isCalculaBaseSN | nome |
|---|---|---|---|
| 1 | IBS+CBS pelo SN | true | IBS_CBS_PELO_SN |
| 2 | CBS pelo SN + IBS regular | true | CBS_PELO_SN_IBS_REGULAR |
| 3 | Ambos regulares | false | AMBOS_REGULARES |

`SituacaoOperacaoNfse`:

| ignoraDocumentos | isLocacao | isSalaoParceiro | json | nome |
|---|---|---|---|---|
| false | false | false | comum | COMUM |
| false | false | true | salaoParceiro | SALAO_PARCEIRO |
| true | true | false | locacao9903 | LOCACAO_9903 |

### 6.3 `is-mercadorias`

Ano >= 2027 (400). De 2033 em diante, `icms` e `iss` não podem ser informados (diferentes de zero). `baseCalculo` = `valorBem + ajusteAcrescimos + juros + multas + encargos + freteCobrado + outrosTributos + demaisImportancias - (cosip + ipi + descontoIncondicional + bonificacao + devolucaoVendas + icms + iss)`. Negativa: 400. Sem arredondamento.

### 6.4 `cbs-ibs-mercadorias`

Ano >= 2026. De 2027 em diante sem `pis`, `pisImportacao`, `cofins`, `cofinsImportacao`; de 2033 em diante sem `icms`, `iss`. `baseCalculo` = `valorBem + ajusteAcrescimos + juros + multas + encargos + frete + impostoSeletivo + outrosTributos + demaisImportancias - (cosip + ipi + descontoIncondicional + pis + pisImportacao + cofins + cofinsImportacao + icms + iss)`. Negativa: 400.

## 7. Pedágio

Ordem: validação de campos (400); número de trecho duplicado (400); município de origem e de cada trecho (404/422); por trecho, ordenados por `numero`, busca alíquota de CBS (nacional), IBS estadual (UF) e municipal (município) na data de `dataHoraEmissao` (sem alíquota: 404; a base só tem referência de 2026). Para cada tributo: parcela exata = `base * aliquota * extensao / extensaoTotal`; rateio por maior resto; `aliquotaEfetiva` = `aliquota * extensao / extensaoTotal` publicada em percentual com 4 casas; `aliquota` em percentual. `extensaoTotal` = soma das extensões; se zero, o motor responde 500 "Division undefined".

Saída com as chaves em ordem alfabética em todos os níveis: `baseCalculo, cClassTrib, cst, dataHoraEmissao, extensaoTotal, municipioOrigem, total, trechos, ufMunicipioOrigem`; `total{cbsTotal, ibsEstadualTotal, ibsMunicipalTotal}`, cada um `{baseCalculo, valorApurado, valorDevido, valorTributo}` como texto com 2 casas; `trechos[{baseCalculo, cbs{aliquota, aliquotaEfetiva, tributoCalculado}, extensaoTrecho, ibsEstadual, ibsMunicipal, municipio, numero, uf}]` como números JSON (`aliquotaEfetiva` sempre com 4 casas, `tributoCalculado` com 2). `cst` e `cClassTrib` são só repetidos.

## 8. Observabilidade (regime geral)

Mesma entrada do regime geral, com o estado de cada item.

1. Validação dos campos da operação (ignorando os itens). Qualquer erro: 422.
2. UF derivada, `validarUf`, `validarMunicipio`, data, `tpDoc`. O primeiro erro: 422 com um único item em `errors` e ponteiro `#/itens/-1`.
3. Por item: validação de campos (todos os erros `VAL-`, estado `INCONSISTENCIA_ENTRADA`); se passou, o fluxo 3.2; a primeira exceção define código e estado (tabela da seção 10). Sem alíquotas nominais o estado é `CALCULADO`, com elas `CALCULO_SIMULADO`.
4. `nObj` = `numero` ou posição + 1. `total` soma só os itens calculados e some se não houver nenhum.

Corpo do 422: `{"detail":"O cálculo contém N erro(s).","instance":rota,"status":422,"title":"Erros no processamento do cálculo","type":"about:blank","errors":[...]}`. Cada erro: `{type, title, code, pointer, detail}`, com `type` = `http://localhost/api/calculadora/observabilidade/erros?codigo=CODIGO`. Ponteiro: `#/itens/INDICE` ou `#/itens/INDICE/CAMPO` (índice começa em 0). Detalhe dos erros `VAL-`: `Campo 'x' MENSAGEM, recebido: 'v'`.

Saída 200: `oper{gCompraGov}, objetos[{nObj, estadoItem, tribCalc, erros}], total{tribCalc}`.

Códigos de validação de campo:

| código | anotação | título |
|---|---|---|
| VAL-001 | NotNull | Campo obrigatório não informado |
| VAL-002 | NotBlank | Campo obrigatório em branco |
| VAL-003 | NotEmpty | Lista ou campo não pode estar vazio |
| VAL-004 | Size | Tamanho fora do intervalo permitido |
| VAL-005 | Min | Valor abaixo do mínimo permitido |
| VAL-006 | Max | Valor acima do máximo permitido |
| VAL-007 | DecimalMin | Valor decimal abaixo do mínimo permitido |
| VAL-008 | DecimalMax | Valor decimal acima do máximo permitido |
| VAL-009 | Pattern | Formato inválido |
| VAL-010 | Digits | Quantidade de dígitos inválida |
| VAL-011 | Email | E-mail inválido |
| VAL-012 | Positive | Valor deve ser positivo |
| VAL-013 | PositiveOrZero | Valor deve ser positivo ou zero |
| VAL-014 | AssertTrue | Condição não atendida |
| VAL-015 | AssertFalse | Condição atendida indevidamente |
| VAL-000 | _Desconhecido | Erro de validação não categorizado |

## 9. Simples Nacional

Entrada com textos: `id, versao, data (AAAA-MM-DD), tpDoc, CRT, tpRegimeIBSCBS, tpEnteGov, itens[{numero, cAtivSN, cClassTrib, ncm, nbs, baseCalculo, valorImpostoSeletivo, pIBSSN, pCBSSN}]`. O não assistido acrescenta `opSimpNac, regApIBSCBSSN, regApTribSN, aliquotasEfetivas{fatorR, impedimentoSublimite, anexoI, anexoII{pCBSSN, pIBSSN}, anexoIII, anexoIV, anexoV {idem + semRedistribuicaoISS}}` e, no item, `tribISSQN, tpRetISSQN, tpBM`.

Erros da operação (todos acumulados, 422 no mesmo formato da observabilidade, com `type` terminado em `/calculadora/observabilidade/simples-nacional/erros?codigo=` e ponteiro `#/campo`). Erros de item não derrubam a operação.

### 9.1 Assistido

1. `id`, `versao`; `data`; `tpDoc` (obrigatório, sem tratamento, não suportado); `CRT` 1 a 4; `tpRegimeIBSCBS` 1 ou 2. Incompatíveis: CRT 4 com qualquer regime; CRT 1 ou 2 com regime 2; CRT 3 com regime 1. Fora do escopo: CRT 4; regime 1; CRT 3 sem regime. `tpEnteGov` 1 a 4; `itens` não vazia.
2. Regime de apuração: `enquadramentosRegime` e `regimesApuracao` (CRT 1, CRT 2, ou CRT 3 com regime 2).
3. Compra governamental com ente diferente de 1 exige fator em `transicoesAliquotaCompraGov`.
4. Cada item usa `pIBSSN` e `pCBSSN` informados.

### 9.2 Não assistido

1. `id`, `versao`, `data`, `tpEnteGov`, `itens`; depois `tpDoc` em `tiposDfeCalculo`, que define o vocabulário (`CRT` ou `NFSE`) e `maximoItens`.
2. Campos do outro vocabulário são proibidos. Vocabulário CRT: mesmas regras do assistido. NFSE: `opSimpNac` 1 a 4; `regApIBSCBSSN` e `regApTribSN` de 1 a 3, obrigatórios com 3 ou 4, proibidos com 1 ou 2.
3. Regime de apuração em `enquadramentosRegime`; sem linha vigente: fora do escopo.
4. Se o regime calcula tributos, `aliquotasEfetivas` é obrigatória; alíquotas mal formadas são erro da operação.
5. Saída tem `resolucaoAliquotas{fatorR, indSublimite, itens[...], avisos}`.

Aviso quando `geraIbs` é igual a `impedimentoSublimite`, e quando `regApIBSCBSSN` = 2 com `regApTribSN` = 1.

### 9.3 Item

Ordem: `numero` obrigatório; se o `cClassTrib` não tem tratamento implementado, o item para (`NAO_IMPLEMENTADO`); NCM zero anulado se o documento permite; `baseCalculo`; estrutura de NCM/NBS; `valorImpostoSeletivo` (obrigatório onde o documento admite IS, senão deve ser zero ou ausente); `cClassTrib` (ausente, desconhecido, incompatível com o `tpDoc`) que define o tipo de receita bruta (`tpRBSN`); NCM/NBS da classificação; se o regime calcula: `cAtivSN` e alíquotas. Os erros acumulam e o item fica `INCONSISTENCIA_ENTRADA`.

`cAtivSN`: no não assistido, um dígito ganha zero à esquerda. Ausente, desconhecido, inadmissível no documento (`tiposDfeAtividades`) ou anexo sem alíquota de CBS deixam o item `NAO_CALCULADO` com `motivoEstado{codigo, descricao}`, não são erro.

Formatos: valor `\d{1,13}(\.\d{1,2})?`, alíquota `\d{1,3}(\.\d{1,34})?`.

Escolha da alíquota (não assistido):

1. Atividade sem anexo: alíquota zero.
2. Com anexo de fator R: `fatorR` obrigatório; verdadeiro usa `anexoComFatorR`.
3. Anexos sem ISS: par único do anexo.
4. Anexos com ISS, primeira regra que vale: `impedimentoSublimite` (par sem redistribuição); situação `ISS_FORA_DO_SIMPLES` em `situacoesIssParAliquota`; atividade sem ISS no Simples (sem redistribuição); `ISS_NAO_INCIDE`, `ISENCAO_MUNICIPAL`, `ISS_RETIDO`; senão `PADRAO` (com redistribuição). Se o par sem redistribuição faltar, usa o com redistribuição e avisa.

Campos do ISS (só NFS-e; nos demais documentos geram aviso): `tribISSQN` 1 a 4, obrigatório se a atividade tem ISS no Simples; `tpRetISSQN` 1 a 3, desconsiderado se `tribISSQN` diferente de 1, obrigatório com `tribISSQN` 1 nessas atividades; `tpBM` 1 a 4, desconsiderado se a atividade não admite.

### 9.4 Cálculo

1. `vRBSNitem`: se o tipo de receita compõe receita, `arredonda2(base)`, somando o IS quando `inIsCompoeReceita`; senão 0.
2. Regime que não calcula, ou motivo de não cálculo: `NAO_CALCULADO` só com `vRBSNitem, tpRBSN, tpRBSNDescricao`.
3. Compra governamental: ente 1: IBS = 0, CBS = CBS + IBS. Entes 2 a 4: `IBS = IBS + fator*CBS`, `CBS = (1-fator)*CBS`.
4. Arredonda as alíquotas a `casasAliquotaCalculo` (2 na NFS-e; nulo não arredonda).
5. `vBC = arredonda2(vRBSNitem * fatorReceita)`; cada tributo = `arredonda2(vRBSNitem * fatorReceita * aliquota / 100)` (não parte do `vBC` arredondado).
6. Destino (`destinoDevido` ou `destinoPendenteSuspenso` do regime): devido, pendente/suspenso ou zero. IBS só se `geraIbs`.
7. `totalItem` = IBS devido + CBS devida + IS.

Ordem: `oper{data, tpDoc, CRT, tpRegimeIBSCBS, opSimpNac, regApIBSCBSSN, regApTribSN, tpEnteGov, regimeApuracao}, resolucaoAliquotas, objetos[{nObj, estadoItem, motivoEstado, tribCalc, erros}], total{vRBSNtot, vBC, vIBSSNtot, vIBSSNtotPendSusp, vCBSSNtot, vCBSSNtotPendSusp, totalIs, totalTributos}`; `tribCalc{vRBSNitem, tpRBSN, tpRBSNDescricao, vBC, pIBSSN, vIBSSN, vIBSPendSusp, pCBSSN, vCBSSN, vCBSPendSusp, IS{valor}, totalItem, memoriaCalculo{cbs, ibs}}`.

Códigos `VSN` (título e demais atributos em `simples.json`):

| code | nome | titulo |
|---|---|---|
| VSN-001 | BASE_AUSENTE | Base de cálculo do Simples ausente |
| VSN-002 | BASE_INVALIDA | Base de cálculo do Simples inválida (negativa/fora do formato) |
| VSN-003 | IS_INVALIDO | Valor do Imposto Seletivo inválido (negativo/fora do formato) |
| VSN-004 | ALIQUOTA_CBS_AUSENTE | Alíquota pCBSSN ausente |
| VSN-005 | ALIQUOTA_CBS_INVALIDA | Alíquota pCBSSN inválida (negativa/fora do formato) |
| VSN-006 | ALIQUOTA_IBS_AUSENTE | Alíquota pIBSSN ausente |
| VSN-007 | ALIQUOTA_IBS_INVALIDA | Alíquota pIBSSN inválida (negativa/fora do formato) |
| VSN-010 | NUMERO_AUSENTE | Número do item ausente |
| VSN-011 | ITENS_VAZIOS | Lista de itens vazia |
| VSN-012 | DATA_INVALIDA | Data do fato gerador ausente/inválida |
| VSN-013 | DADO_GLOBAL_AUSENTE | Dado global obrigatório ausente |
| VSN-014 | TPDOC_AUSENTE | Tipo de documento fiscal (tpDoc) ausente |
| VSN-015 | TPDOC_NAO_SUPORTADO | Tipo de documento fiscal (tpDoc) não suportado |
| VSN-016 | CRT_INVALIDO | Código de Regime Tributário (CRT) ausente/inválido |
| VSN-017 | TPREGIMEIBSCBS_INVALIDO | Tipo de regime do IBS/CBS (tpRegimeIBSCBS) inválido |
| VSN-018 | TPREGIMEIBSCBS_INCOMPATIVEL | tpRegimeIBSCBS incompatível com o CRT |
| VSN-019 | OPERACAO_FORA_ESCOPO | Operação fora do escopo do cálculo do Simples Nacional |
| VSN-020 | CCLASSTRIB_AUSENTE | Código de Classificação Tributária (cClassTrib) ausente |
| VSN-021 | CCLASSTRIB_DESCONHECIDO | cClassTrib desconhecido ou fora de vigência |
| VSN-022 | CCLASSTRIB_INCOMPATIVEL_TPDOC | cClassTrib incompatível com o tpDoc |
| VSN-023 | CATIVSN_INCOMPATIVEL_CCLASSTRIB | Código de Atividade do Simples Nacional incompatível com cClassTrib |
| VSN-024 | TPENTEGOV_INVALIDO | Tipo de ente governamental (tpEnteGov) inválido |
| VSN-025 | COMPRA_GOV_SEM_VIGENCIA | Parametrização de compra governamental indisponível para a data |
| VSN-026 | PARAMETRIZACAO_INDISPONIVEL | Parametrização do cálculo do Simples Nacional indisponível para a data |
| VSN-027 | CCLASSTRIB_NAO_IMPLEMENTADO | cClassTrib sem tratamento implementado no cálculo do Simples Nacional |
| VSN-028 | NI_CONTRIBUINTE_INVALIDO | Identificação do contribuinte (niContribuinte) ausente ou inválida |
| VSN-029 | ALIQUOTAS_EFETIVAS_INDISPONIVEIS | Alíquotas efetivas do Simples Nacional indisponíveis para o contribuinte no período de apuração |
| VSN-030 | OPSIMPNAC_INVALIDO | Situação perante o Simples Nacional (opSimpNac) ausente ou inválida |
| VSN-031 | REGAPIBSCBSSN_INVALIDO | Regime de apuração do IBS e da CBS no Simples (regApIBSCBSSN) incoerente ou inválido |
| VSN-032 | REGAPTRIBSN_INVALIDO | Regime de apuração dos tributos no Simples (regApTribSN) incoerente ou inválido |
| VSN-033 | CAMPO_REGIME_PROIBIDO | Campo de regime não pertence ao documento |
| VSN-034 | QUANTIDADE_ITENS_INVALIDA | Número de itens não admitido pelo documento |
| VSN-035 | IS_NAO_ADMITIDO | Imposto Seletivo não admitido pelo documento |
| VSN-036 | TRIBISSQN_INVALIDO | Tributação do ISSQN (tribISSQN) ausente ou inválida |
| VSN-037 | TPRETISSQN_INVALIDO | Retenção do ISSQN (tpRetISSQN) ausente ou inválida |
| VSN-038 | TPBM_INVALIDO | Tipo de benefício municipal (tpBM) inválido |
| VSN-039 | ALIQUOTAS_EFETIVAS_AUSENTES | Alíquotas efetivas do contribuinte (aliquotasEfetivas) ausentes |
| VSN-040 | FATOR_R_AUSENTE | Fator "r" (fatorR) ausente |
| VSN-041 | NCM_NBS_SIMULTANEOS | NCM e NBS simultâneos |
| VSN-042 | NCM_INCOMPLETO | NCM incompleto |
| VSN-043 | NBS_INCOMPLETO | NBS incompleto |
| VSN-044 | NOMENCLATURA_OBRIGATORIA | Nomenclatura obrigatória |
| VSN-045 | NOMENCLATURA_INCOMPATIVEL | Nomenclatura incompatível com o documento |
| VSN-046 | NOMENCLATURA_NAO_PERMITIDA | Nomenclatura não permitida |
| VSN-047 | NCM_NAO_APLICAVEL | NCM não aplicável |
| VSN-048 | NBS_NAO_APLICAVEL | NBS não aplicável |
| VSN-049 | NCM_NAO_ENCONTRADO | NCM desconhecido |
| VSN-050 | NBS_NAO_ENCONTRADO | NBS desconhecido |
| VSN-051 | NOMENCLATURA_FORMATO_INVALIDO | Formato de nomenclatura inválido |
| VSN-000 | DESCONHECIDO | Erro de validação não categorizado |
| VSN-999 | FALHA_TECNICA | Falha técnica no cálculo do item |

Motivos de não cálculo:

| descricaoBase | nome |
|---|---|
| O optante apura o IBS e a CBS pelo regime regular, fora do Simples Nacional; o item leva ao Simples apenas a receita bruta. | REGIME_SOMENTE_RECEITA |
| O código de atividade do Simples Nacional (cAtivSN) não foi informado; sem ele o IBS e a CBS do item não são calculados (NT 2026.005, §5.3.3). | CATIVSN_AUSENTE |
| O código de atividade '%s' não existe ou não está vigente na data do fato gerador; o IBS e a CBS do item não são calculados. | CATIVSN_DESCONHECIDO |
| A atividade '%s' não é admitida no tipo de documento %s (tpDoc %s); o IBS e a CBS do item não são calculados. | CATIVSN_INADMISSIVEL_NO_DOCUMENTO |
| A Tabela de Alíquotas Efetivas do Simples Nacional não traz a alíquota de CBS do Anexo %s para o contribuinte no período; o IBS e a CBS do item não são calculados. | ANEXO_SEM_ALIQUOTA_CBS |

## 10. Erros do regime geral

Corpo: `{"detail","instance","status","title","type"}` com `type` = `http://localhost/errors/CAMINHO`. O status vem da hierarquia da exceção: validação 422, campo inválido 400, entidade não encontrada 404, demais 500. `detail` é a mensagem. `%s` e `%d` são preenchidos na ordem.

| código | estado | status | título | caminho | exceção | mensagem |
|---|---|---|---|---|---|---|
| REG-024 | INCONSISTENCIA_ENTRADA | 400 | Campo inválido | campo-invalido | CampoInvalidoException |  |
| REG-001 | INCONSISTENCIA_ENTRADA | 422 | NCM e NBS informadas simultaneamente | ncm-nbs-simultaneas | NcmNbsSimultaneasException | Não é permitido informar NCM e NBS simultaneamente para um item |
| REG-002 | INCONSISTENCIA_ENTRADA | 404 | NCM não encontrada | ncm-nao-encontrada | NcmNaoEncontradaException | NCM de código %s não encontrada para a data %s |
| REG-003 | INCONSISTENCIA_ENTRADA | 404 | NBS não encontrada | nbs-nao-encontrada | NbsNaoEncontradaException | NBS de código %s não encontrada para a data %s |
| REG-004 | INCONSISTENCIA_ENTRADA | 404 | Situação tributária não encontrada | situacao-tributaria-nao-encontrada | SituacaoTributariaNaoEncontradaException | Situação tributária (CST) não encontrada para código %s e data %s (%s) |
| REG-005 | INCONSISTENCIA_ENTRADA | 404 | Classificação tributária não encontrada | classificacao-tributaria-nao-encontrada | ClassificacaoTributariaNaoEncontradaException | Classificação tributária não encontrada para código %s e data %s (%s) / Classificação tributária não encontrada para id %s |
| REG-006 | INCONSISTENCIA_ENTRADA | 422 | Classificação tributária não vinculada à situação tributária | classificacao-tributaria-nao-vinculada-situacao-tributaria | ClassificacaoTributariaNaoVinculadaSituacaoTributariaException | Classificação tributária (cClassTrib) de código %s não está vinculada à situação tributária (CST) de código %s (%s) |
| REG-007 | INCONSISTENCIA_ENTRADA | 422 | Erro de nomenclatura | erro-nomenclatura | NomenclaturaException |  |
| REG-008 | INCONSISTENCIA_ENTRADA | 404 | Tratamento de classificação não encontrado | tratamento-classificacao-nao-encontrado | TratamentoClassificacaoNaoEncontradoException | Tratamento tributário não encontrado para classificação tributária com id %s e data %s |
| REG-009 | INCONSISTENCIA_ENTRADA | 422 | Grupo de tributação regular não informado | grupo-tributacao-regular-nao-informado | TributacaoRegularNaoInformadaException | Dados da tributação regular devem ser informados para cClassTrib %s e CST %s |
| REG-010 | INCONSISTENCIA_ENTRADA | 422 | Incompatibilidade com suspensão | incompatibilidade-suspensao | IncompatibilidadeSuspensaoException | Classificação tributária (cClassTrib) %s e situação tributária (CST) %s incompatíveis com suspensão |
| REG-011 | INCONSISTENCIA_ENTRADA | 422 | NCM não vinculada | ncm-nao-vinculada | NcmNaoVinculadaException | NCM de código %s não vinculada à Classificação Tributária de código %s (%s) |
| REG-012 | INCONSISTENCIA_ENTRADA | 422 | NBS não vinculada | nbs-nao-vinculada | NbsNaoVinculadaException | NBS de código %s não vinculada à Classificação Tributária de código %s (%s) |
| REG-013 | INCONSISTENCIA_ENTRADA | 422 | Dados do Imposto Seletivo não informados | dados-imposto-seletivo-nao-informados | ImpostoSeletivoNaoInformadoException | Dados do Imposto Seletivo devem ser informados para %s %s e data %s |
| REG-014 | INCONSISTENCIA_ENTRADA | 422 | Dados do Imposto Seletivo informados indevidamente | dados-imposto-seletivo-informados-indevidamente | ImpostoSeletivoInformadoIndevidamenteException | Dados do Imposto Seletivo informados indevidamente para NCM %s e data %s |
| REG-015 | INCONSISTENCIA_ENTRADA | 422 | NCM completo não informado | ncm-completo-nao-informado | NcmCompletoNaoInformadoException | NCM completo não informado |
| REG-016 | INCONSISTENCIA_ENTRADA | 422 | NBS completo não informado | nbs-completo-nao-informado | NbsCompletoNaoInformadoException | NBS completo não informado |
| REG-018 | INCONSISTENCIA_ENTRADA | 422 | Município não pertencente à UF | municipio-nao-pertencente-uf | MunicipioNaoPertencenteException | Município de código %d não pertence à UF de sigla %s |
| REG-019 | INCONSISTENCIA_ENTRADA | 404 | Município não encontrado | municipio-nao-encontrado | MunicipioNaoEncontradoException | Município de código %d não encontrado |
| REG-020 | INCONSISTENCIA_ENTRADA | 404 | UF não encontrada | uf-nao-encontrada | UfNaoEncontradaException | UF de sigla %s não encontrada |
| REG-021 | INCONSISTENCIA_ENTRADA | 400 | Data do fato gerador não informada | fato-gerador-nao-informada | DataFatoGeradorNaoInformadaException | A data do fato gerador não foi informada. |
| REG-022 | INCONSISTENCIA_ENTRADA | 422 | Grupo de tributação regular informado indevidamente | grupo-tributacao-regular-informado-indevidamente | TributacaoRegularInformadaIndevidamenteException | Dados da tributação regular informados indevidamente para cClassTrib %s e CST %s |
| REG-023 | INCONSISTENCIA_ENTRADA | 422 | Erro genérico de validação | erro-generico-validacao | ErroGenericoValidacaoException |  |
| REG-025 | INCONSISTENCIA_ENTRADA | 422 | Base de cálculo não informada | base-calculo-nao-informada | BaseCalculoNaoInformadaException | A base de cálculo de CBS e IBS deve ser informada quando o grupo do Imposto Seletivo não é informado |
| REG-026 | INCONSISTENCIA_ENTRADA | 422 | Base de cálculo inconsistente | base-calculo-inconsistente | BaseCalculoInconsistenteException | A base de cálculo de CBS e IBS informada %s difere da soma da base de cálculo do Imposto Seletivo %s com o Imposto Seletivo informado %s |
| REG-027 | INCONSISTENCIA_ENTRADA | 422 | Base de cálculo menor que a base de cálculo do Imposto Seletivo | base-calculo-menor-base-calculo-imposto-seletivo | BaseCalculoMenorBaseCalculoImpostoSeletivoException | A base de cálculo de CBS e IBS informada %s é menor que a base de cálculo do Imposto Seletivo %s |
| REG-028 | INCONSISTENCIA_ENTRADA | 422 | Tipo de documento fiscal não encontrado | tipo-documento-fiscal-nao-encontrado | TipoDfeNaoEncontradoException | Tipo de documento fiscal (tpDoc) de código %d não encontrado ou fora de vigência na data %s |
| REG-029 | INCONSISTENCIA_ENTRADA | 422 | Classificação tributária não vinculada ao tipo de documento | classificacao-tributaria-nao-vinculada-tipo-documento | ClassificacaoTributariaNaoVinculadaTipoDfeException | Classificação Tributária de código %s não vinculada ao tipo de documento fiscal (tpDoc) %d (%s) |
| REG-030 | INCONSISTENCIA_ENTRADA | 422 | Nomenclatura incompatível com o tipo de documento | nomenclatura-incompativel-tipo-documento | NomenclaturaIncompativelTipoDfeException | %s não permitida para a Classificação Tributária de código %s no tipo de documento %s |
| REG-031 | INCONSISTENCIA_ENTRADA | 422 | Nomenclatura não permitida para o tipo de documento | nomenclatura-nao-permitida-tipo-documento | NomenclaturaNaoPermitidaTipoDfeException | NCM/NBS não permitido para a Classificação Tributária de código %s no tipo de documento %s |
| REG-032 | INCONSISTENCIA_ENTRADA | 422 | Imposto Seletivo não admitido pelo tipo de documento | imposto-seletivo-nao-admitido-tipo-documento | ImpostoSeletivoNaoAdmitidoTipoDfeException | O tipo de documento fiscal (tpDoc) %d não admite Imposto Seletivo, exigido para %s de código %s |
| REG-033 | INCONSISTENCIA_ENTRADA | 422 | Nomenclatura obrigatória não informada | nomenclatura-obrigatoria-nao-informada | NomenclaturaObrigatoriaNaoInformadaException | A Classificação Tributária de código %s exige NCM ou NBS completo para o tipo de documento %s |
| REG-034 | INCONSISTENCIA_ENTRADA | 422 | Base de cálculo inconsistente | base-calculo-inconsistente | BaseCalculoComponentesInconsistenteException | A base de cálculo declarada (%s) diverge da base calculada a partir dos componentes informados (%s) |
| REG-035 | INCONSISTENCIA_ENTRADA | 422 | Alíquota do Imposto Seletivo não informada | aliquota-imposto-seletivo-nao-informada | AliquotaImpostoSeletivoNaoInformadaException | A alíquota do Imposto Seletivo deve ser informada em aliquotasNominais.impostoSeletivo para %s %s e data %s, pois ainda não foi definida em lei |
| REG-036 | INCONSISTENCIA_ENTRADA | 422 | Alíquotas nominais informadas indevidamente | aliquotas-nominais-informadas-indevidamente | AliquotasNominaisInformadasIndevidamenteException | As alíquotas nominais não podem ser informadas para operações com fato gerador anterior a 01/01/2027, pois a calculadora resolve as alíquotas vigentes |
| REG-037 | INCONSISTENCIA_ENTRADA | 422 | Alíquotas nominais não informadas | aliquotas-nominais-nao-informadas | AliquotasNominaisNaoInformadasException | As alíquotas nominais (os três campos cbs, ibsEstadual e ibsMunicipal) devem ser informadas para operações com fato gerador a partir de 01/01/2027 |
| REG-038 | INCONSISTENCIA_ENTRADA | 422 | Tipo de documento fiscal não tratado | tipo-dfe-nao-tratado | TipoDfeNaoTratadoException | Tipo de documento fiscal (tpDoc) de código %d (%s) não possui tratamento implementado na calculadora |
| CAL-001 | FALHA_TECNICA | 404 | Alíquota não encontrada | aliquota-nao-encontrada | AliquotaNaoEncontradaException | Alíquota de referencia ou padrão não encontrada para o tributo com id %s, UF %s, município %s e data %s |
| CAL-002 | FALHA_TECNICA | 404 | Alíquota padrão não encontrada | aliquota-padrao-nao-encontrada | AliquotaPadraoNaoEncontradaException | Alíquota padrão não encontrada |
| CAL-003 | FALHA_TECNICA | 404 | Alíquota de referência não encontrada | aliquota-referencia-nao-encontrada | AliquotaReferenciaNaoEncontradaException | Alíquota de referência não encontrada / Alíquota de referência não encontrada para o tributo com id %s e data %s |
| CAL-004 | FALHA_TECNICA | 404 | Alíquota ad rem não encontrada | aliquota-ad-rem-nao-encontrada | AliquotaAdRemNaoEncontradaException | Alíquota ad rem não encontrada para NCM %s e data %s (idTributo: %s) |
| CAL-005 | FALHA_TECNICA | 422 | Alíquota negativa | aliquota-negativa | AliquotaNegativaException | Alíquota não pode ter valor negativo / Alíquota aplicável resultante não pode ter valor negativo / Alíquota padrão não pode ter valor negativo / Alíquota de referência não pode ter valor negativo |
| CAL-006 | FALHA_TECNICA | 422 | Tipo de alíquota desconhecido | tipo-aliquota-desconhecido | TipoAliquotaDesconhecidoException | Tipo de alíquota (%s) desconhecido para cClassTrib %s e CST %s |
| CAL-007 | NAO_IMPLEMENTADO | 422 | Classificação tributária em desenvolvimento | erro-falta-implementacao | ErroFaltaImplementacaoException | A classificação tributária %s ainda não possui tratamento tributário implementado na Calculadora. Essa funcionalidade está prevista no roadmap e será disponibilizada em versão futura. |
| CAL-008 | FALHA_TECNICA | 422 | Erro no avaliador de expressão aritmética | erro-avaliador-expressao | ErroAvaliadorExpressaoAritmeticaException | Erro na avaliação de expressão aritmética (%s) |
| CAL-009 | FALHA_TECNICA | 404 | Tratamento tributário não encontrado | tratamento-tributario-nao-encontrado | TratamentoTributarioNaoEncontradoException | Tratamento tributário com id %s não encontrado |
| CAL-010 | FALHA_TECNICA | 404 | Percentual de redução não encontrado | percentual-reducao-nao-encontrado | PercentualReducaoNaoEncontradoException | Percentual de redução não encontrado para classificação tributária com id %s e data %s |
| CAL-011 | FALHA_TECNICA | 404 | Fundamentação não encontrada | fundamentacao-nao-encontrada | FundamentacaoClassificacaoNaoEncontradaException | Fundamentação legal não encontrada para classificação tributária de id %s e data %s |
| CAL-012 | FALHA_TECNICA | 404 | Tributo/situação tributária não encontrado | tributo-situacao-tributaria-nao-encontrado | TributoSituacaoTributariaNaoEncontradoException | Tributo com id s% não encontrado para situação tributária com id %s e data %s |
| CAL-999 | FALHA_TECNICA | 500 | Erro interno do sistema | erro-interno-de-sistema | ErroInternoSistemaException |  |
|  |  | 500 | Forma de Aplicação de Percentual não definida | forma-aplicacao-percentual-nao-definida | FormaAplicacaoNaoDefinidaException | Forma de aplicação da alíquota própria não definida |
|  |  | 422 | Erro de validação de XML | erro-xml | ErroXmlException | Erro na validação do XML: %s |
|  |  | 500 | Violação de regra de negócio | erro-negocio | NegocioException |  |
|  |  |  | Tipo de argumento inválido | tipo-argumento-invalido | MethodArgumentTypeMismatchException |  |
|  |  | 422 | Sigla DFe não reconhecida | sigla-dfe-nao-reconhecida | SiglaDFeNaoEncontradaException | Sigla DFe inválida: %s |
|  |  | 404 | Plataforma de download não encontrada | plataforma-download-nao-encontrada | PlataformaDownloadNaoEncontradaException | Plataforma de download '%s' não encontrada. Plataformas disponíveis: %s |
|  |  |  | Erro de sistema não previsto | erro-de-sistema-nao-previsto | Exception |  |

Mensagens lançadas direto no código, sem classe própria, estão em `erros.mensagensDeRegra`.

## 11. Arquivos de dados

Todos com chaves ordenadas, decimais como texto e datas `AAAA-MM-DD`. Vigência: `inicio <= data` e (`fim` nulo ou `data <= fim`).

`nucleo.json` e `simples.json`:

- `tabelas.NOME` = `{"colunas":[...],"linhas":[[...]]}`;
- `regras.constantes.CLASSE.NOME`; `regras.enumeracoes.ENUM[]`; `regras.entradas.CLASSE.campo` (anotações de validação de cada campo de entrada);
- `erros.excecoes.CLASSE` = `{pai, status, mensagens}`; `erros.mensagensDeRegra[]` = `{excecao, origem, textos}`; `erros.problemas[]` (só no núcleo) = `{excecao, codigo, estado, campo, caminho, titulo, descricao}`.

Relações do núcleo: `classificacoes.situacao` aponta para `situacoesTributarias.id`; `tributosSituacoes` liga situação a tributo (1 IS, 2 CBS, 3 IBS estadual, 4 IBS municipal, conforme `tributos`); `tratamentosClassificacoes` liga classificação a tratamento; `*.classificacao`, `*.tipoDfe`, `*.vinculo` apontam para o `id` correspondente; `municipios.uf` aponta para `ufs.codigo`.

Tabelas do núcleo:

| tabela | colunas | linhas |
|---|---|---|
| aliquotasAdRem | id, tributo, unidade, valor, inicio, fim | 2 |
| aliquotasAdRemProduto | id, ncm, aliquota, inicio, fim | 3 |
| aliquotasAdValorem | id, classificacao, tributo, valor, inicio, fim | 46 |
| aliquotasAdValoremProduto | id, ncm, aliquota, inicio, fim | 331 |
| aliquotasAdValoremServico | id, nbs, aliquota, inicio, fim | 0 |
| aliquotasPadrao | id, referencia, uf, municipio, valor, formaAplicacao, inicio, fim | 0 |
| aliquotasReferencia | id, tributo, valor, inicio, fim | 3 |
| classificacoes | id, codigo, situacao, tipoAliquota, nomenclatura, memoriaCalculo, gMonoPadrao, gMonoReten, gMonoRet, gMonoDif, gCredPresOper, gEstornoCred, apropriaCreditoCBS, apropriaCreditoIBS, creditoPresumidoFornecedor, creditoPresumidoAdquirente, creditoOperacaoAntecedente, anexo, tpRBSN, inicio, fim | 202 |
| excecoesAdRemProduto | id, ncm, vinculo, inicio, fim | 0 |
| excecoesAdValoremProduto | id, ncm, vinculo, inicio, fim | 1 |
| excecoesAdValoremServico | id, nbs, vinculo, inicio, fim | 0 |
| excecoesNbsAplicavel | id, vinculo, nbs, inicio, fim | 0 |
| excecoesNcmAplicavel | id, vinculo, ncm, inicio, fim | 75 |
| fundamentacoes | id, classificacao, fundamentacao, textoCurto, inicio, fim | 202 |
| municipios | codigo, uf | 5573 |
| nbs | codigo, inicio, fim | 1237 |
| nbsAplicavel | id, classificacao, nbs, inicio, fim | 118 |
| ncm | codigo, inicio, fim | 15162 |
| ncmAplicavel | id, classificacao, ncm, inicio, fim | 1372 |
| percentuaisReducao | id, classificacao, tributo, valor, inicio, fim | 519 |
| redutoresCompraGovernamental | id, valor, inicio, fim | 1 |
| situacoesTributarias | id, cst, gIBSCBS, gIBSCBSMono, gRed, gDif, gTransfCred, gCredPresIBSZFM, gAjusteCompet, inicio, fim | 25 |
| tiposDfe | id, tipo, sigla, permiteNcmZero, possuiTratamento, inicio, fim | 18 |
| tiposDfeClassificacoes | id, classificacao, tipoDfe, inicio, fim | 419 |
| transferenciasCbs | id, valor, inicio, fim | 6 |
| tratamentos | id, descricao, aliquota, aliquotaEfetiva, baseCalculo, tributoCalculado, tributoDevido, percentualDiferimento, valorDiferimento, incompativelComSuspensao, exigeTributacaoRegular, possuiPercentualReducao, possuiAjuste, possuiRedutor, possuiMonofasia, inicio, fim | 43 |
| tratamentosClassificacoes | id, classificacao, tratamento, inicio, fim | 202 |
| tributos | id, sigla, nome, enteFederativo, inicio, fim | 4 |
| tributosSituacoes | id, situacao, tributo, inicio, fim | 61 |
| ufs | codigo, sigla | 28 |
| unidadesMedida | id, sigla, inicio, fim | 5 |

Tabelas do Simples:

| tabela | colunas | linhas |
|---|---|---|
| atividades | id, ordem, descricao, anexoSemFatorR, anexoComFatorR, rotulo, rotuloCurto, cativsn, inNaoTributavel, inicio, fim, inIssNoSimples, inAdmiteBeneficioMunicipal | 15 |
| enquadramentosRegime | id, vocabularioRegime, crt, tpregimeibscbs, opsimpnac, regapibscbssn, rasnId, inicio, fim | 11 |
| regimesApuracao | id, cd, descricao, inCalculaTributos, inGeraIbs, destinoDevido, destinoPendenteSuspenso, inicio, fim | 5 |
| situacoesIssParAliquota | id, campo, valor, regra, tipoAliquota, ordem, inicio, fim | 10 |
| tiposDfeAtividades | id, atsnId, tpdfId, inicio, fim | 29 |
| tiposDfeCalculo | id, tpdfId, inicio, fim, vocabularioRegime, casasAliquotaCalculo, maximoItens, inAdmiteIs | 8 |
| tiposReceitaBruta | id, cd, descricao, inCompoeReceita, inIsCompoeReceita, fatorReceita, inPendenteSuspenso, inExigeAliquota, inVedadoNaoTributavel, inicio, fim, vocabularioRegime | 14 |
| transicoesAliquotaCompraGov | id, fator, inicio, fim | 6 |

`catalogo.json` (são descrições, não entra no cálculo): `classificacoes` (id, descricao); `fundamentacaoLegal` (id, texto, referencia); `municipios` (codigo, nome); `nbs` (codigo, inicio, descricao); `ncm` (codigo, inicio, descricao); `situacoesTributarias` (id, descricao); `tiposDfe` (id, descricao); `ufs` (codigo, nome). `versao.json`: `motor`, `motorSimples`, `base`, `dataBase`, `repositorios[{nome, url, commit, data}]`, `arquivos` (sha256 de `nucleo.json`, `catalogo.json` e `simples.json`, os dados gerados do oficial).

Tamanhos, medidos nesta versão (gzip nível 9):

| arquivo | bytes | gzip |
|---|---|---|
| nucleo.json | 967806 | 94045 |
| simples.json | 32823 | 7468 |
| catalogo.json | 1540612 | 301617 |
| versao.json | 893 | 459 |

## 12. Base alterada (tabelas ainda vazias)

`vetores/base-alterada/` cobre o que o motor faz quando as tabelas vazias ou quase vazias forem preenchidas. As linhas são inventadas (`ferramentas/casos/base-alterada.mjs`, ids a partir de 900001); as saídas são do motor oficial rodando sobre uma cópia da base com essas linhas.

- `linhas.json`: mesmo formato de `nucleo.json.tabelas` (`{tabela: {colunas, linhas}}`), só com o acrescentado. Núcleo de teste = `nucleo.json` com essas linhas ao fim de cada tabela.
- `casos.json`: `{"nome","rota","entrada","status","saida"}`. `rota` é o caminho completo. A pasta não segue o formato das outras em `vetores/`: quem percorre tudo precisa tratá-la à parte.

| tabela | hoje | quem consulta |
|---|---|---|
| aliquotasPadrao | 0 | regime geral, observabilidade, pedágio |
| aliquotasReferencia | 3, só 2026 | os mesmos |
| aliquotasAdValoremServico, excecoesAdValoremServico | 0 | Imposto Seletivo por NBS e alíquota uniforme setorial |
| excecoesAdValoremProduto | 1 | Imposto Seletivo por NCM |
| aliquotasAdRem (valor nulo), aliquotasAdRemProduto, excecoesAdRemProduto, unidadesMedida | 2, 3, 0, 5 | Imposto Seletivo ad rem |
| excecoesNbsAplicavel | 0 | regime geral, observabilidade, Simples |
| redutoresCompraGovernamental | 1, valor 0 | compra governamental; sem casos aqui |

Comportamentos que os casos fixam:

- alíquota própria: CBS usa a linha sem UF e sem município, IBS estadual a da UF, IBS municipal a do município; linha com os dois nunca é usada; a linha vale só na vigência dela e na da referência ligada;
- alíquota própria que resulta negativa: 500, e não o 422 de alíquota negativa (na observabilidade, `FALHA_TECNICA` com `CAL-999`);
- duas linhas vigentes para o mesmo ente: 500 "Query did not return a unique result";
- ad valorem por NBS e uniforme setorial: mais de uma linha é 422, mesmo com prefixos de tamanhos diferentes; por NCM vence o prefixo mais longo;
- no ad valorem e no ad rem vale a vigência do vínculo com o NCM ou NBS, não a da linha de alíquota;
- redutor: uma linha nova se sobrepõe à atual, que não tem fim; testá-lo exige alterar a linha existente, o que `linhas.json` não representa.
