# Como contribuir

## Diferença de cálculo

Abra uma issue com a entrada em JSON, o resultado daqui e o da [calculadora oficial](https://consumo.tributos.gov.br/servico/calcular-tributos-consumo/calculadora). Tire nome, CNPJ e qualquer dado de cliente.

## Mudança no código

```sh
npm ci --ignore-scripts && npm run build && npm test
dotnet test pacotes/dotnet
cargo test --release --all-features --manifest-path pacotes/rust/Cargo.toml
```

- Regra de cálculo muda nas três linguagens no mesmo pull request.
- `dados/` e `vetores/` são gerados pelo motor oficial. Ninguém edita à mão, com duas exceções: `dados/linguagem.json` (nomes simples) e `dados/complementos.json` (alíquota já fixada em lei que a base oficial ainda não traz, sempre com a fonte).
- Os motores não têm dependência de produção. Mudança que acrescente uma não entra.
