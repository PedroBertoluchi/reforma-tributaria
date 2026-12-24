# @bertoluchi/reforma-tributaria

Motor de cálculo da Reforma Tributária (CBS, IBS, Imposto Seletivo e Simples Nacional) em TypeScript, portado da calculadora oficial da Receita Federal. Sem dependências de produção, com decimal exato próprio e a base de dados embutida. Projeto independente, sem vínculo com a Receita Federal.

Cobre regime geral, observabilidade, pedágio, base de cálculo, Simples Nacional e as consultas às tabelas.

## Instalar

O pacote ainda não está no npm: instale pelo endereço do arquivo `.tgz` da versão publicada.

```sh
npm install https://github.com/PedroBertoluchi/reforma-tributaria/releases/download/v2.0.2/bertoluchi-reforma-tributaria-2.0.2.tgz
```

Requer Node 22 ou mais novo. O pacote é ESM: use `"type": "module"` no `package.json` do projeto ou arquivos `.mjs`.

## Pontos de entrada

| Importação | O que traz |
|---|---|
| `@bertoluchi/reforma-tributaria` | regime geral, observabilidade, pedágio, base de cálculo e consultas |
| `@bertoluchi/reforma-tributaria/catalogo` | o mesmo, mais `buscarNcm` e `buscarNbs` |
| `@bertoluchi/reforma-tributaria/simples` | o mesmo do principal, mais `calcularSimplesNacional` |

As tabelas de NCM e NBS e a base do Simples Nacional só entram em quem importa o ponto de entrada delas.

Valores de entrada aceitam número ou texto. Use texto quando as casas decimais importarem: `"1895.00"`. A saída segue o formato do serviço oficial.

## Regime geral

```ts
import { Calculadora } from "@bertoluchi/reforma-tributaria";

const roc = new Calculadora().calcular({
  id: "caso",
  versao: "1.0.0",
  dhFatoGerador: "2026-10-10T10:00:00-03:00",
  municipio: 2804102,
  uf: "SE",
  itens: [{ numero: 1, cst: "000", cClassTrib: "000001", baseCalculo: "1895.00", quantidade: "0.0001", unidade: "KG" }],
});

console.log(JSON.stringify(roc.objetos[0]?.tribCalc.IBSCBS.gIBSCBS));
```

```json
{"vBC":"1895.00","gIBSUF":{"pIBSUF":"0.10","vIBSUF":"1.90"},"gIBSMun":{"pIBSMun":"0.00","vIBSMun":"0.00"},"vIBS":"1.90","gCBS":{"pCBS":"0.90","vCBS":"17.06"}}
```

## Observabilidade

Calcula item a item: o item com problema volta com o estado e os erros, e os demais são calculados.

```ts
import { Calculadora } from "@bertoluchi/reforma-tributaria";

const item = { cst: "000", cClassTrib: "000001", baseCalculo: "100.00", quantidade: 1, unidade: "UN" };
const saida = new Calculadora().observar({
  id: "caso",
  versao: "1.0.0",
  dhFatoGerador: "2026-10-10T10:00:00-03:00",
  municipio: 3550308,
  uf: "SP",
  itens: [
    { numero: 1, ...item },
    { numero: 2, ...item, cClassTrib: "999999" },
  ],
});

console.log(
  JSON.stringify(saida.objetos.map((o) => ({ nObj: o.nObj, estado: o.estadoItem, erro: o.erros?.[0]?.detail }))),
);
```

```json
[{"nObj":1,"estado":"CALCULADO"},{"nObj":2,"estado":"INCONSISTENCIA_ENTRADA","erro":"Classificação tributária não encontrada para código 999999 e data 2026-10-10 (CBS e IBS)"}]
```

## Pedágio

```ts
import { Calculadora } from "@bertoluchi/reforma-tributaria";

const saida = new Calculadora().calcularPedagio({
  dataHoraEmissao: "2026-06-03T03:00:00-03:00",
  ufMunicipioOrigem: "AC",
  codigoMunicipioOrigem: 1200013,
  cst: "000",
  cClassTrib: "000002",
  baseCalculo: 200,
  trechos: [
    { numero: 1, uf: "AC", municipio: 1200013, extensao: 10 },
    { numero: 2, uf: "AL", municipio: 2700102, extensao: 30 },
  ],
});

console.log(JSON.stringify(saida.total.cbsTotal));
```

```json
{"baseCalculo":"200.00","valorApurado":"1.80","valorDevido":"1.80","valorTributo":"1.80"}
```

## Base de cálculo

O primeiro argumento escolhe a modalidade e o tipo da entrada e da saída: `base-calculo-unificada` (NF-e e NFC-e), `base-calculo-unificada-nfse`, `is-mercadorias` ou `cbs-ibs-mercadorias`.

```ts
import { Calculadora } from "@bertoluchi/reforma-tributaria";

const calculadora = new Calculadora();
const nfe = calculadora.calcularBase("base-calculo-unificada", {
  anoFatoGerador: 2026,
  tipoDocumento: 55,
  natureza: "BEM",
  vProd: "1000.00",
  vDesc: "50.00",
  vICMS: "180.00",
});
const mercadoria = calculadora.calcularBase("cbs-ibs-mercadorias", {
  anoFatoGerador: 2026,
  valorBem: "1000.00",
  frete: "35.90",
  icms: "100.00",
  pis: "16.50",
});

console.log(JSON.stringify({ nfe, mercadoria }));
```

```json
{"nfe":{"avisos":[],"baseIS":770,"baseRG":770,"baseSN":950},"mercadoria":{"baseCalculo":919.4}}
```

## Simples Nacional

Sem segundo argumento, a apuração é a assistida: cada item informa `pIBSSN` e `pCBSSN`.

```ts
import { Calculadora } from "@bertoluchi/reforma-tributaria/simples";

const saida = new Calculadora().calcularSimplesNacional({
  id: "venda",
  versao: "1.0.0",
  data: "2027-03-15",
  tpDoc: "55",
  CRT: "1",
  itens: [
    {
      numero: 1,
      cAtivSN: "01",
      cClassTrib: "000001",
      ncm: "00000000",
      baseCalculo: "500.00",
      valorImpostoSeletivo: "0.00",
      pIBSSN: "0.0129",
      pCBSSN: "1.1612",
    },
  ],
});

console.log(JSON.stringify(saida.total));
```

```json
{"vRBSNtot":"500.00","vBC":"500.00","vIBSSNtot":"0.06","vIBSSNtotPendSusp":"0.00","vCBSSNtot":"5.81","vCBSSNtotPendSusp":"0.00","totalIs":"0.00","totalTributos":"5.87"}
```

Com `"naoAssistida"`, as alíquotas vêm de `aliquotasEfetivas`, a linha do contribuinte, e o motor escolhe o par de cada item.

```ts
import { Calculadora } from "@bertoluchi/reforma-tributaria/simples";

const saida = new Calculadora().calcularSimplesNacional(
  {
    id: "servico",
    versao: "1.0.0",
    data: "2027-08-03",
    tpDoc: "55",
    CRT: "1",
    aliquotasEfetivas: { anexoI: { pCBSSN: "1.1612", pIBSSN: "0.0129" } },
    itens: [
      {
        numero: 1,
        cAtivSN: "01",
        cClassTrib: "000001",
        ncm: "00000000",
        baseCalculo: "1000.00",
        valorImpostoSeletivo: "0.00",
      },
    ],
  },
  "naoAssistida",
);

console.log(JSON.stringify(saida.resolucaoAliquotas?.itens[0]));
```

```json
{"numero":1,"cAtivSN":"01","anexoAplicado":"I","tipoAliquota":"PAR_UNICO","regraAliquota":"ANEXO_SEM_ISS","pIBSSN":"0.0129","pCBSSN":"1.1612","motivo":"RESOLVIDA","avisos":[]}
```

## Erros

Os métodos lançam `ErroDeCalculo` (`codigo`, `message`, `status`). Quando o erro traz uma lista (422 da observabilidade e do Simples Nacional), a classe é `ErroDeItens`, com a lista em `erros`. Entrada ilegível ou número não finito (`NaN`, `Infinity`) dá `codigo` `CampoInvalido`; falha não prevista, `ErroInterno`.

```ts
import { Calculadora, ErroDeItens } from "@bertoluchi/reforma-tributaria/simples";

try {
  new Calculadora().calcularSimplesNacional({
    id: "venda",
    versao: "1.0.0",
    data: "2027-03-15",
    tpDoc: "55",
    CRT: "1",
    itens: [],
  });
} catch (e) {
  if (!(e instanceof ErroDeItens)) throw e;
  console.log(JSON.stringify({ status: e.status, message: e.message, erros: e.erros.map((x) => [x.code, x.pointer]) }));
}
```

```json
{"status":422,"message":"O cálculo contém 1 erro(s).","erros":[["VSN-011","#/itens"]]}
```

```ts
import { Calculadora, ErroDeCalculo } from "@bertoluchi/reforma-tributaria";

try {
  new Calculadora().municipios("XX");
} catch (e) {
  if (!(e instanceof ErroDeCalculo)) throw e;
  console.log(JSON.stringify({ codigo: e.codigo, status: e.status, message: e.message }));
}
```

```json
{"codigo":"UfNaoEncontrada","status":404,"message":"UF de sigla XX não encontrada"}
```

## Modo compatível

`executar(rota, corpoJson)` recebe o texto do corpo e devolve `{ status, corpo }` no formato do serviço oficial, sem lançar exceção. As rotas são `regime-geral`, `observabilidade/regime-geral`, `pedagio` e `base-calculo/...`; no ponto de entrada `./simples`, também `observabilidade/simples-nacional` e `observabilidade/simples-nacional/nao-assistido`.

```ts
import { Calculadora } from "@bertoluchi/reforma-tributaria";

const resposta = new Calculadora().executar("pedagio", "{}");

console.log(JSON.stringify({ status: resposta.status }));
```

```json
{"status":400}
```

## Consultas

- `municipios(uf)`, `classificacoes(data)`, `situacoes(data)`: tabelas vigentes.
- `tratamentosDoItem(codigo, data)`: classificações que a base vincula a um NCM ou NBS.
- `aliquotasVigentes(data, uf?, municipio?, complementos?)`: cada alíquota com origem `oficial`, `complemento` (com fonte) ou `indefinida`. `uf` e `municipio` são conferidos quando informados e, se a base tiver alíquota própria do ente, ela entra no valor com origem `oficial`. O cálculo não usa complemento; informe `aliquotasNominais` no item. `complementos` substitui os embutidos, com `inicio` e `fim` em AAAA-MM-DD e `fim` `null` quando não há.
- `localMudaValor(data)`: diz se as tabelas têm alíquota própria de UF ou município na data.
- `aliquotaDoSeletivo(codigo, data)`: alíquota do Imposto Seletivo de um NCM ou NBS, com variantes, condição e fonte; `{ origem: "semPercentualFixo" }` quando a lei não fixa um percentual, `null` quando não há Seletivo para o código na data ou quando o código não tem de 2 a 9 dígitos (pontos e espaços não contam).
- `cobranca()`: data em que a cobrança começa, se ainda é provisória, e a fonte.
- `Calculadora.versaoEmbutida()`: versão do motor oficial portado, da base embutida, a data dela e a versão do motor do Simples Nacional (`motorSimples`).

```ts
import { Calculadora } from "@bertoluchi/reforma-tributaria";

const calculadora = new Calculadora();

console.log(
  JSON.stringify({
    municipio: calculadora.municipios("SE").find((m) => m.codigo === 2804102),
    aliquotas: calculadora
      .aliquotasVigentes("2026-06-01")
      .map((a) => [a.tributo, a.origem, a.origem === "indefinida" ? null : a.valor]),
    localMudaValor: calculadora.localMudaValor("2026-06-01"),
  }),
);
```

```json
{"municipio":{"codigo":2804102,"nome":"Moita Bonita"},"aliquotas":[["CBS","oficial","0.90"],["IBSUF","oficial","0.10"],["IBSMun","oficial","0.00"]],"localMudaValor":false}
```

Com um complemento próprio no lugar dos embutidos:

```ts
import { Calculadora } from "@bertoluchi/reforma-tributaria";

const fonte = { titulo: "Minha fonte", data: "2026-12-01", url: "https://exemplo.com.br" };
const aliquotas = new Calculadora().aliquotasVigentes("2027-06-01", undefined, undefined, [
  { tributo: "CBS", valor: "8.8", inicio: "2027-01-01", fim: null, fonte },
]);

console.log(JSON.stringify(aliquotas.map((a) => [a.tributo, a.origem, a.origem === "indefinida" ? null : a.valor])));
```

```json
[["CBS","complemento","8.80"],["IBSUF","indefinida",null],["IBSMun","indefinida",null]]
```

`aliquotaDoSeletivo` e `cobranca` também saem como funções soltas do ponto de entrada principal.

```ts
import { aliquotaDoSeletivo, cobranca } from "@bertoluchi/reforma-tributaria";

const dia = "2027-12-15";
const cerveja = aliquotaDoSeletivo("2203.00.00", dia);

console.log(
  JSON.stringify({
    cobrancaJaComecou: cobranca().inicio <= dia,
    cerveja: cerveja && "adValorem" in cerveja ? cerveja.adValorem : null,
  }),
);
```

```json
{"cobrancaJaComecou":true,"cerveja":"4.2"}
```

`buscarNcm` e `buscarNbs` aceitam código ou texto sem acento.

```ts
import { Calculadora } from "@bertoluchi/reforma-tributaria/catalogo";

console.log(JSON.stringify(new Calculadora().buscarNcm("0101.21.00")));
```

```json
[{"codigo":"01012100","descricao":"-- Reprodutores de raça pura","caminho":["Animais vivos.","Cavalos, asininos e muares, vivos.","- Cavalos:","-- Reprodutores de raça pura"]}]
```

## Usar outra base

Sem argumento, o construtor usa a base embutida. Para calcular com outra, baixe `dados/nucleo.json` do repositório na mesma etiqueta da versão instalada, altere o que precisar e passe o conteúdo ao construtor.

```sh
curl -LO https://raw.githubusercontent.com/PedroBertoluchi/reforma-tributaria/v2.0.2/dados/nucleo.json
```

```ts
import { Calculadora } from "@bertoluchi/reforma-tributaria";
import nucleo from "./nucleo.json" with { type: "json" };

const calculadora = new Calculadora(nucleo);

console.log(JSON.stringify(calculadora.municipios("SE").find((m) => m.codigo === 2804102)));
```

```json
{"codigo":2804102,"nome":"Moita Bonita"}
```

O construtor recusa com `TypeError` a base sem uma tabela, coluna, exceção, mensagem ou problema que a embutida tem. Os nomes e as descrições não fazem parte do arquivo: município, classificação ou situação que o pacote não conhece sai sem `nome` ou `descricao`. A busca por NCM e NBS só encontra os códigos do pacote. O Imposto Seletivo de `aliquotaDoSeletivo`, os complementos e a base do Simples Nacional continuam os embutidos, e `Calculadora.versaoEmbutida()` informa a versão da base embutida.

## Licença

MIT, Bertoluchi Software. A calculadora oficial de que o motor é portado é da Receita Federal do Brasil, também sob MIT; o aviso dela está em `AVISOS.md`.
