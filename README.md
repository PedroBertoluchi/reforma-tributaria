# Calculadora da Reforma Tributária

Quanto de CBS, IBS e Imposto Seletivo cai em uma venda, calculado dentro do seu sistema ou do seu site. Em **TypeScript, React, .NET, Blazor, Rust e HTML**, com os mesmos números da calculadora oficial da Receita Federal.

**[Abrir a calculadora](https://pedrobertoluchi.github.io/reforma-tributaria/)** · [English](#english)

> Projeto independente, sem vínculo, apoio ou aval da Receita Federal ou do Comitê Gestor do IBS. O resultado é informativo e não substitui o contador nem a apuração oficial.

## Por que existe

A Receita Federal publicou o código da calculadora oficial em Java, com banco de dados e servidor próprios. Aqui a mesma conta virou biblioteca: sem servidor, sem banco, sem dependência e sem enviar dado a ninguém.

- **Mesmos números.** Cada versão é testada contra milhares de casos calculados pelo motor oficial, certos e errados, inclusive arredondamento, compra governamental, monofasia, pedágio e Simples Nacional. Um caso diferente impede a publicação.
- **Sempre em dia.** Todo dia uma rotina confere se a Receita publicou versão nova, recalcula tudo no motor oficial e só publica se as três linguagens derem o mesmo resultado.
- **Fonte à vista.** O que a base oficial ainda não traz, como a CBS de 2027, vem da lei ou da resolução, com o link, e nunca entra na conta escondido.
- **Privado.** Nada do que é digitado sai do navegador ou do seu servidor.

## Coloque no seu projeto

| Onde | Pacote | Guia |
|---|---|---|
| Qualquer site | uma tag HTML, `<calculadora-reforma-tributaria>` | [pacotes/componente](pacotes/componente) |
| React e Next | `@bertoluchi/reforma-tributaria-react` | [pacotes/react](pacotes/react) |
| Blazor | `Bertoluchi.ReformaTributaria.Blazor` | [Blazor](pacotes/dotnet/src/Bertoluchi.ReformaTributaria.Blazor) |
| .NET 8 ou mais novo | `Bertoluchi.ReformaTributaria` | [pacotes/dotnet](pacotes/dotnet) |
| Node e navegador | `@bertoluchi/reforma-tributaria` | [pacotes/typescript](pacotes/typescript) |
| Rust | `reforma-tributaria` | [pacotes/rust](pacotes/rust) |

Os pacotes estão em [Releases](https://github.com/PedroBertoluchi/reforma-tributaria/releases), com a soma de verificação e o atestado de origem de cada arquivo. Cada guia tem o comando de instalação e um exemplo que o teste executa.

## O que calcula

- Regime geral: CBS, IBS do estado e do município e Imposto Seletivo, por item e no total, com memória de cálculo.
- Observabilidade: o estado de cada item da nota, com os erros encontrados.
- Base de cálculo de NF-e e NFS-e.
- Pedágio, com rateio por trecho.
- Simples Nacional.
- Consultas: municípios, situações, classificações, NCM, NBS, alíquotas vigentes com a origem de cada uma.

Fora desta versão: geração e validação do XML da nota e o DANFSe.

## Como a conferência funciona

1. `ferramentas/atualizar.mjs` baixa o código oficial, roda os testes da própria Receita em um contêiner e exporta as tabelas para `dados/`.
2. O mesmo motor oficial responde aos casos que ficam em `vetores/`.
3. As versões em TypeScript, C# e Rust precisam responder igual a todos eles.

As poucas diferenças conhecidas, todas em texto de mensagem, estão em [docs/divergencias.md](docs/divergencias.md). O funcionamento do motor está em [docs/motor.md](docs/motor.md).

## Ajudar

Achou um número diferente do oficial? Abra uma issue com a entrada em JSON, sem dado de cliente. Veja [CONTRIBUTING.md](CONTRIBUTING.md) e, para falha de segurança, [SECURITY.md](SECURITY.md).

## Licença

[MIT](LICENSE). Baseado na calculadora oficial, também MIT, Copyright (c) 2026 Receita Federal do Brasil. O texto da licença original está em [AVISOS.md](AVISOS.md).

Feito e mantido por [Bertoluchi Software](https://bertoluchi.dev).

---

## English

Brazil's consumption tax reform (CBS, IBS and the selective tax) as a library: a rewrite of the official Receita Federal calculator in **TypeScript, C# and Rust**, plus drop-in **React**, **Blazor** and plain HTML components. No server, no database, no runtime dependencies in the engines.

Every version must match the official Java engine on thousands of recorded cases before a release goes out, and a daily job tracks new official versions. Field names follow the official API, in Portuguese.

This is an independent project, not affiliated with or endorsed by the Brazilian tax authority. Results are informational only.
