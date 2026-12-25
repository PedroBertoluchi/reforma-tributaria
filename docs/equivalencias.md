# Equivalência entre as linguagens

## Consultas

Todas são membros de `Calculadora`. Onde a data é texto, o formato é `AAAA-MM-DD`; no .NET ela é `DateOnly`.

| Consulta | TypeScript | .NET | Rust |
|---|---|---|---|
| Municípios da UF, com nome e em ordem alfabética | `municipios` | `Municipios` | `municipios_com_nome` (feature `catalogo`) |
| Municípios da UF, só os códigos em ordem crescente | não há | não há | `municipios` |
| Nome de um município | não há | não há | `nome_municipio` (feature `catalogo`) |
| Alíquotas de CBS e IBS vigentes | `aliquotasVigentes`, que aceita complementos próprios | `AliquotasVigentes` | `aliquotas_vigentes` |
| Se o local muda o valor | `localMudaValor` | `LocalMudaValor` | `local_muda_valor` |
| Classificações tributárias | `classificacoes` | `Classificacoes` | `classificacoes` |
| Situações tributárias | `situacoes` | `Situacoes` | `situacoes` |
| Tratamentos de um NCM ou NBS | `tratamentosDoItem` | `TratamentosDoItem` | `tratamentos_do_item` |
| Imposto Seletivo de um NCM ou NBS | `aliquotaDoSeletivo` | `Seletivo` | `aliquota_do_seletivo` |
| Cobrança da CBS e do IBS | `cobranca()` | `Cobranca` | `cobranca()` |
| Busca de NCM e NBS | `buscarNcm`, `buscarNbs` (importação `/catalogo`) | `BuscarNcm`, `BuscarNbs` | `buscar_ncm`, `buscar_nbs` (feature `catalogo`) |
| Descrição de um NCM ou NBS | não há | não há | `descricao_ncm`, `descricao_nbs` (feature `catalogo`) |

## Códigos de erro

O campo `codigo` do erro não segue o mesmo padrão nas três. No TypeScript é o nome da exceção do serviço oficial. No .NET e no Rust é o código oficial do problema, como `REG-002`; sem código oficial, fica vazio no .NET e, no Rust, `None` no cálculo e `CampoInvalido` nas consultas. A relação completa está em `dados/nucleo.json`, em `erros.problemas`.

| Falha | TypeScript | .NET | Rust |
|---|---|---|---|
| NCM não encontrado | `NcmNaoEncontrada` | `REG-002` | `REG-002` |
| NBS não encontrado | `NbsNaoEncontrada` | `REG-003` | `REG-003` |
| Município não pertence à UF | `MunicipioNaoPertencente` | `REG-018` | `REG-018` |
| Município não encontrado | `MunicipioNaoEncontrado` | `REG-019` | `REG-019` |
| UF não encontrada | `UfNaoEncontrada` | `REG-020` | `REG-020` |
| Código de NCM ou NBS inválido em `tratamentosDoItem` | `CampoInvalido` | `REG-024` | `CampoInvalido` |
| Data inválida em uma consulta | `CampoInvalido` | não ocorre | `CampoInvalido` |
