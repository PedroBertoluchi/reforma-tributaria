# Produto

Calculadora de CBS, IBS e Imposto Seletivo de uma venda, que roda dentro do seu sistema ou no navegador, sem servidor e sem banco de dados.

## Para quem

- Quem põe o cálculo no próprio sistema em Node, navegador, .NET ou Rust.
- Quem quer a calculadora pronta na tela, em React, Blazor ou em uma tag HTML.

## O que ele promete

- A conta da calculadora oficial da Receita Federal, comparada valor por valor. As exceções estão em `docs/divergencias.md`.
- TypeScript, C# e Rust respondendo igual, com os nomes de campo da Receita.
- Motores sem dependência de produção.
- Versão nova da Receita procurada todo dia; se as três linguagens não passarem, a anterior continua no ar.

## O que nunca faz

- Não se apresenta como oficial nem substitui a apuração: é projeto independente e o resultado é informativo.
- Não manda os dados da venda para fora: dado que sai do navegador ou do servidor é falha de segurança.
- O componente não usa rede, cookie nem armazenamento local: a conta é feita no navegador de quem usa.
- Não aplica sozinho alíquota que a base oficial ainda não traz: quem calcula informa em `aliquotasNominais`.
- Não publica versão que responde diferente do oficial fora das exceções anotadas.
- Não gera nem valida o XML da nota e não emite DANFSe (a razão não está escrita).

## Onde estão as decisões

- Ordem das contas e diferenças aceitas: `docs/motor.md`, `docs/divergencias.md`.
- Nomes por linguagem e casos de prova: `docs/equivalencias.md`, `docs/vetores.md`.
- Publicação e alíquotas fixadas em lei: `CONTRIBUTING.md`, `dados/complementos.json`.
