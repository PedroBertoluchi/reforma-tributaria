# Calculadora da Reforma Tributária

CBS, IBS e Imposto Seletivo de uma venda, calculados dentro do seu sistema ou no navegador, sem servidor e sem banco de dados. É a calculadora oficial da Receita Federal reescrita em TypeScript, C# e Rust.

[Abrir a calculadora](https://pedrobertoluchi.github.io/reforma-tributaria/) · [English](#english)

Projeto independente, sem vínculo com a Receita Federal nem com o Comitê Gestor do IBS. O resultado é informativo e não substitui a apuração oficial.

[![Calculadora com uma venda de R$ 1.200,00: CBS, IBS do estado, IBS do município e o total](site/publico/og.png)](https://pedrobertoluchi.github.io/reforma-tributaria/)

## Exemplo

Com Node 22 ou mais novo:

```sh
npm install https://github.com/PedroBertoluchi/reforma-tributaria/releases/download/v2.0.3/bertoluchi-reforma-tributaria-2.0.3.tgz
```

```js
// exemplo.mjs
import { Calculadora } from "@bertoluchi/reforma-tributaria";

const venda = new Calculadora().calcular({
  id: "venda-1",
  versao: "1.0.0",
  dhFatoGerador: "2026-10-10T10:00:00-03:00",
  municipio: 4314902,
  uf: "RS",
  itens: [{ numero: 1, cst: "000", cClassTrib: "000001", baseCalculo: "1000.00", quantidade: 1, unidade: "UN" }],
});

const { gCBS, vIBS } = venda.objetos[0].tribCalc.IBSCBS.gIBSCBS;
console.log(`CBS ${gCBS.vCBS}  IBS ${vIBS}`);
```

```
CBS 9.00  IBS 1.00
```

Os campos têm os mesmos nomes do JSON da Receita.

Em uma página HTML, basta a tag:

```html
<script type="module" src="https://pedrobertoluchi.github.io/reforma-tributaria/v1/calculadora.js"></script>
<calculadora-reforma-tributaria></calculadora-reforma-tributaria>
```

## Pacotes

| Uso | Pacote | Guia |
|---|---|---|
| Node 22+ e navegador | `@bertoluchi/reforma-tributaria` | [typescript](pacotes/typescript) |
| React 18+ e Next | `@bertoluchi/reforma-tributaria-react` | [react](pacotes/react) |
| Tag HTML | `@bertoluchi/reforma-tributaria-componente` | [componente](pacotes/componente) |
| .NET 10 e 11 | `Bertoluchi.ReformaTributaria` | [dotnet](pacotes/dotnet) |
| Blazor | `Bertoluchi.ReformaTributaria.Blazor` | [Blazor](pacotes/dotnet/src/Bertoluchi.ReformaTributaria.Blazor) |
| Rust 1.88+ | `reforma-tributaria` | [rust](pacotes/rust) |

O crate está no [crates.io](https://crates.io/crates/reforma-tributaria) e os pacotes .NET, no [nuget.org](https://www.nuget.org/packages/Bertoluchi.ReformaTributaria). Os pacotes npm ainda se instalam pelos arquivos de cada versão, e cada guia mostra como. Os arquivos ficam em [Releases](https://github.com/PedroBertoluchi/reforma-tributaria/releases), com as somas em `SOMAS.txt` e atestado de origem:

```sh
gh attestation verify <arquivo> --repo PedroBertoluchi/reforma-tributaria
```

## O que calcula

- Regime geral: CBS, IBS estadual e municipal e Imposto Seletivo, por item e no total, com memória de cálculo.
- Observabilidade: o mesmo cálculo item a item, com os erros de cada um.
- Base de cálculo de NF-e, NFC-e, NFS-e e mercadorias.
- Pedágio, com rateio por trecho.
- Simples Nacional.
- Consultas de municípios, classificações, NCM, NBS e alíquotas vigentes.

Não gera nem valida o XML da nota e não emite DANFSe.

## Como saber se a conta bate

`vetores/` guarda milhares de entradas, certas e erradas, com o status e o corpo que o motor oficial devolveu. Os três motores precisam responder igual. As exceções (limites de entrada, o texto de algumas mensagens e qual item é acusado quando vários têm erro) estão em [docs/divergencias.md](docs/divergencias.md). Os nomes das consultas e os códigos de erro de cada linguagem estão em [docs/equivalencias.md](docs/equivalencias.md).

Uma vez por dia o GitHub Actions procura versão nova no repositório da Receita. Se houver, roda o motor oficial em um contêiner, gera de novo `dados/` e `vetores/` e só publica se as três linguagens passarem. Se não passarem, abre uma issue e a versão anterior continua no ar.

A ordem das contas e das validações está em [docs/motor.md](docs/motor.md).

## Alíquotas que a base oficial ainda não traz

Alíquotas já fixadas em lei ou resolução e ainda ausentes da base, como a CBS de 2027, ficam em `dados/complementos.json`, cada uma com a fonte. Os motores não as aplicam sozinhos: informe em `aliquotasNominais`.

## Contribuir

[CONTRIBUTING.md](CONTRIBUTING.md). Falha de segurança: [SECURITY.md](SECURITY.md).

## Licença

[MIT](LICENSE). Derivado da calculadora oficial, também MIT, da Receita Federal do Brasil; o aviso original está em [AVISOS.md](AVISOS.md). O site usa a fonte Archivo, sob a [SIL Open Font License](site/publico/fontes/OFL.txt). Mantido por [Bertoluchi Software](https://bertoluchi.dev).

## English

The official Brazilian tax reform calculator (CBS, IBS and the selective tax), rewritten in TypeScript, C# and Rust, with React, Blazor and plain HTML components. It runs without a server. Field names follow the official API, in Portuguese. Independent project, not affiliated with the Brazilian tax authority.
