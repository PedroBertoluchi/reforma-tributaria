# Como contribuir

## Valor diferente do oficial

Abra uma issue com:

- a rota e a entrada em JSON;
- a resposta daqui e a da [calculadora oficial](https://consumo.tributos.gov.br/servico/calcular-tributos-consumo/calculadora);
- o pacote e a versão.

Tire nome, CNPJ e qualquer dado de cliente.

## Ambiente

- Node 22 ou mais novo. Gerar `dados/` pede 22.13 ou mais novo, por causa do `node:sqlite`.
- SDK do .NET 11 e runtime do .NET 10.
- Rust 1.88 ou mais novo.
- Docker e git, só para gerar `dados/` e `vetores/`.

## Testes

```sh
npm ci --ignore-scripts
npm run formato
npm run build
npx playwright install chromium
npm test
npm run test:tela -w @bertoluchi/reforma-tributaria-componente
npm run test:tela -w site
dotnet test pacotes/dotnet
cargo fmt --check --manifest-path pacotes/rust/Cargo.toml
cargo clippy --all-targets --all-features --manifest-path pacotes/rust/Cargo.toml -- -D warnings
cargo test --release --all-features --manifest-path pacotes/rust/Cargo.toml
```

O `npm run build` vem antes do `dotnet test`: o pacote Blazor copia o componente compilado.

## Antes de mudar e antes de abrir o pull request

- Provar uma mudança: [docs/verificar.md](docs/verificar.md)
- O que se protege e de quem: [docs/SECURITY.md](docs/SECURITY.md)
- O que o produto promete e nunca faz: [docs/PRODUCT.md](docs/PRODUCT.md)

## Pull request

- Regra de cálculo muda nas três linguagens no mesmo pull request, com um caso que falhava antes.
- Os motores não têm dependência de produção.
- Os campos do JSON têm os nomes da Receita; o resto do código é em português.
- Mudança na página é conferida em sete larguras, com a calculadora vazia, carregando, com erro e com resultado.

## Publicar uma versão

1. `node ferramentas/versao.mjs subir X.Y.Z` grava a versão nos manifestos, no lockfile e nos guias.
2. Abra o pull request e faça o merge com o `ci-ok` verde.
3. Quando a conferência da `main` terminar, dispare o workflow "Publicar versão" na `main`.

Ele cria a release `vX.Y.Z` com os pacotes e atualiza a demonstração. O npm, o nuget.org e o crates.io só recebem a versão quando `PUBLICAR_NPM`, `PUBLICAR_NUGET` e `PUBLICAR_CRATES` são `sim`. Se ninguém disparar, a rotina diária publica a versão da `main` que ainda estiver sem release.

## Dados e vetores

`node ferramentas/atualizar.mjs` baixa o código da Receita, roda o motor oficial em um contêiner e reescreve `dados/` e `vetores/`. Não edite o que ele gera.

São mantidos por nós:

- `dados/linguagem.json`: nomes simples usados na tela;
- `dados/complementos.json`: alíquota fixada em lei que a base ainda não traz, sempre com a fonte;
- `vetores/regressao/`: um caso para cada defeito corrigido.

O formato dos casos está em [docs/vetores.md](docs/vetores.md).
