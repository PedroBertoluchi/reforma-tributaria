---
name: verify
description: Use para provar uma mudança do reforma-tributaria rodando os testes do que mudou, subindo o site local e percorrendo o fluxo alterado, antes de dizer que está pronto.
---

# Verificar uma mudança

Marcas: [rodei] executado em 2026-12-25; [doc] copiado de documento do repositório; [lido] deduzido do código.

**NUNCA publique daqui: nada de `npm publish`, `cargo publish`, `dotnet nuget push`, tag `v*`, `gh workflow run`, nem `ferramentas/entregar-atualizacao.sh` (envia para a `main`). NUNCA ponha nome, CNPJ ou dado de cliente em caso, teste ou issue.**

## 1. Testes ligados ao diff

Primeiro, uma vez: `npm ci --ignore-scripts` e `npm run build` [rodei]. Os testes de JavaScript leem o que o build gerou.

| Mudou | Rode |
| --- | --- |
| `pacotes/typescript` | [rodei] `node --test pacotes/typescript/testes/entrada-hostil.test.js pacotes/typescript/testes/regressao.test.js` (troque pelos arquivos do que mudou) |
| componente, React ou site | [rodei] `npm test -w @bertoluchi/reforma-tributaria-componente`, `npm test -w @bertoluchi/reforma-tributaria-react`, `npm test -w site` |
| tela | [rodei] `npm run test:tela -w @bertoluchi/reforma-tributaria-componente` e `npm run test:tela -w site` |
| `pacotes/dotnet` | [rodei] `dotnet test pacotes/dotnet/testes/Bertoluchi.ReformaTributaria.Testes --filter "FullyQualifiedName~LimiteTestes\|FullyQualifiedName~RegressaoTestes"` |
| Blazor | [lido] `dotnet test pacotes/dotnet/testes/Bertoluchi.ReformaTributaria.Blazor.Testes` |
| `pacotes/rust` | [rodei] `cargo test --release --all-features --manifest-path pacotes/rust/Cargo.toml --test entrada_hostil --test regressao` |

- No Windows, os testes de tela usam o Chrome e o Edge instalados [lido]. Fora dele: `npx playwright install chromium` [doc: `CONTRIBUTING.md`].
- Antes do push, a suíte inteira uma vez [doc: `CONTRIBUTING.md`].
- Também rodaram [rodei]: `npm run formato`, `npm test`, `node ferramentas/versao.mjs conferir`, `node ferramentas/distribuir-dados.mjs --conferir`.
- Regra de cálculo muda nas três linguagens, com um caso que falhava antes [doc: `CONTRIBUTING.md`], em `vetores/regressao/casos.json`.
- Não edite à mão o que `ferramentas/atualizar.mjs` gera em `dados/` e `vetores/` [doc: `CONTRIBUTING.md`].

## 2. Subir local e semear

Não há servidor de aplicação nem banco para semear: os dados vão embutidos. Depois do build, em um terminal Bash:

```bash
node ferramentas/servir.mjs site/dist 4173 &
sleep 2; curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4173/reforma-tributaria/
kill $!
```

[rodei] Responde 200. Para percorrer a tela, só rode o `kill` no fim.

## 3. Percorrer o fluxo alterado

[lido] Abra `http://localhost:4173/reforma-tributaria/`, escolha um produto, digite o valor e confira o resultado. Use como a pessoa usa em 360, 390, 768 e 1366 px.

Tente quebrar: entrada vazia, enorme, repetida, segundo clique, voltar no meio. Abra também um link copiado pela própria tela e altere o que vem depois do `#`.

Mudou data: o componente não mostra número entre 1º de janeiro de 2027 e a véspera do início da cobrança [doc: `pacotes/componente/README.md`].

## 4. O que deve falhar

[rodei] Motor TypeScript, por `new Calculadora().executar("regime-geral", corpoEmJson)`, e o servidor local.

| Entrada | Esperado |
| --- | --- |
| Corpo vazio ou JSON quebrado | 400 |
| Item sem `baseCalculo` e sem Imposto Seletivo | 422 |
| UF que não existe | 404 |
| Município fora da UF | 422 |
| `ncm` e `nbs` no mesmo item | 422 |
| `aliquotasNominais` em fato gerador de 2026 | 422 |
| Fato gerador de 2027 sem `aliquotasNominais` | 422 |
| Número `1e999999999`, 2.001 itens, corpo acima de 4 MiB ou 65 níveis | 400 |
| `GET /nao-existe` ou caminho que sai de `site/dist` | 404 |

## 5. O que relatar

O que rodou (comando e resultado), o que viu (tela, resposta, captura) e o que não testou, com o motivo. Diga quais das três linguagens ficaram sem prova.
