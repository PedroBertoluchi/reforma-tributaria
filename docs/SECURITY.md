# Modelo de ameaça

Como relatar uma falha está no `SECURITY.md` da raiz.

## O que se protege

1. O motor de pé diante de qualquer entrada.
2. A tela: texto digitado ou vindo no link não vira código.
3. Os dados da venda, que não saem do navegador nem do servidor de quem usa.
4. A conta igual à oficial e o pacote publicado igual ao código do repositório.
5. O repositório público sem segredo nem dado privado.

## De quem

- Quem manda entrada feita para travar ou derrubar: limites de leitura em `pacotes/typescript/src/nucleo/json.ts`, `pacotes/rust/src/json.rs` e `pacotes/dotnet/src/Bertoluchi.ReformaTributaria/Leitura/LeituraDoCorpo.cs`.
- Fórmula vinda da base de dados: avaliador próprio, sem `eval` e com limites (`pacotes/typescript/src/nucleo/avaliador.ts`).
- Quem monta um link ou atributo com código: formato conferido em `site/src/endereco.ts` e `pacotes/componente/src/cor.ts`, elementos criados sem HTML em texto (`pacotes/componente/src/visao/dom.ts`), escape em `site/src/realce.ts` e política de conteúdo em `site/pagina/index.html`.
- Pedido para fora a partir da tela do componente: o teste de tela acusa (`pacotes/componente/testes/tela.e2e.mjs`).
- Versão nova da Receita que venha com arquivo fora do esperado: a entrega só aceita `dados/` e `vetores/` em JSON (`.github/workflows/atualizar.yml`) e confere nomes, somas e encolhimento (`ferramentas/conferir-atualizacao.mjs`).
- Publicação de código não conferido ou troca do pacote: exige o `ci-ok` do commit (`ferramentas/exigir-conferencia.sh`), grava somas e atestado de origem (`.github/workflows/publicar.yml`).
- Nós mesmos, ao publicar segredo ou dado privado: `ferramentas/conferir-vazamento.mjs` e gitleaks em `.github/workflows/ci.yml`.

## O que não é ameaça

- Diferença de cálculo em relação ao oficial: é defeito, vai em issue comum, sem dado de cliente.
- Usar o resultado como apuração oficial: ele é informativo.
