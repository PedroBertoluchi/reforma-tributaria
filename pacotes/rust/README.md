# reforma-tributaria

Motor de cálculo da CBS, do IBS e do Imposto Seletivo da Reforma Tributária do consumo, em Rust, sem nenhuma dependência e sem `unsafe`.

É o porte da calculadora oficial da Receita Federal: os casos de conformidade do repositório, gerados pelo motor oficial, saem com o mesmo status e o mesmo corpo. Os dados da base oficial vão embutidos e o cálculo não acessa rede, arquivo nem relógio. Projeto independente, sem vínculo com a Receita Federal.

Rotas: regime geral, observabilidade, pedágio, as quatro de base de cálculo e Simples Nacional (assistido e não assistido).

## Instalar

O crate ainda não está no crates.io: instale pelo git, na etiqueta de uma versão da página de [Releases](https://github.com/PedroBertoluchi/reforma-tributaria/releases):

```sh
cargo add reforma-tributaria --git https://github.com/PedroBertoluchi/reforma-tributaria --tag v2.0.0
```

Requer Rust 1.88 ou mais novo (edição 2024).

## Calcular uma operação

Os campos têm os nomes do JSON oficial em `snake_case`. Valores de entrada são `decimal::Decimal`, exatos, sem ponto flutuante. Nas saídas, as bases devolvidas por `calcular_base` e os valores do pedágio fora de `total` também são `Decimal`; os demais valores vêm como o texto que o serviço oficial devolve. `None` marca o que a resposta não traz.

```rust
use reforma_tributaria::decimal::Decimal;
use reforma_tributaria::{Calculadora, ErroDeCalculo, Item, Operacao};

fn main() -> Result<(), ErroDeCalculo> {
    let item = Item {
        numero: Some(1),
        cst: Some("000".into()),
        c_class_trib: Some("000001".into()),
        base_calculo: Decimal::ler("1895.00"),
        quantidade: Decimal::ler("1"),
        unidade: Some("UN".into()),
        ..Item::default()
    };
    let operacao = Operacao {
        id: Some("pedido-1".into()),
        versao: Some("1.0.0".into()),
        dh_fato_gerador: Some("2026-10-10T10:00:00-03:00".into()),
        municipio: Some(2804102),
        uf: Some("SE".into()),
        itens: vec![item],
        ..Operacao::default()
    };

    let roc = Calculadora::new().calcular(&operacao)?;

    assert_eq!(roc.total.trib_calc.ibs_cbs_tot.g_ibs.v_ibs, "1.90");
    assert_eq!(roc.total.trib_calc.ibs_cbs_tot.g_cbs.v_cbs, "17.06");
    let grupo = roc.objetos.first().and_then(|o| o.trib_calc.ibs_cbs.g_ibs_cbs.as_ref());
    assert_eq!(grupo.map(|g| g.g_cbs.p_cbs.as_str()), Some("0.90"));
    Ok(())
}
```

Uma `Calculadora` pode ser única e compartilhada: ela é `Send + Sync`, então crie uma no início do programa e entregue a mesma às threads (em um `Arc`, por exemplo).

## Do JSON e para o JSON

Toda entrada e toda saída tipada tem `de_json` e `para_json`. `calcular` com a struct montada na mão passa pelas mesmas validações do modo compatível.

```rust
use reforma_tributaria::{Calculadora, ErroDeCalculo, Operacao};

fn main() -> Result<(), ErroDeCalculo> {
    let operacao = Operacao::de_json(
        r#"{"id":"caso","versao":"1.0.0","dhFatoGerador":"2026-10-10T10:00:00-03:00","municipio":2804102,"uf":"SE",
            "itens":[{"numero":1,"cst":"000","cClassTrib":"000001","baseCalculo":100.00}]}"#,
    )?;

    let roc = Calculadora::new().calcular(&operacao)?;

    assert!(roc.para_json().starts_with(r#"{"objetos":[{"nObj":1,"#));
    Ok(())
}
```

## Erros

`ErroDeCalculo` traz o status, o título e a mensagem do serviço oficial, e implementa `std::error::Error`. As recusas da observabilidade e do Simples Nacional trazem também a lista `erros`.

```rust
use reforma_tributaria::{Calculadora, ErroDeCalculo, Operacao};

fn main() {
    let erro = Calculadora::new().calcular(&Operacao::default()).err();

    assert_eq!(erro.as_ref().map(|e| e.status), Some(400));
    assert_eq!(erro.as_ref().map(|e| e.titulo.as_str()), Some("Campos inválidos."));
    assert!(erro.is_some_and(|e: ErroDeCalculo| e.mensagem.contains("[itens: não deve estar vazio]")));
}
```

## Observar item a item

`observar` calcula o que dá para calcular e aponta os erros de cada item, sem parar no primeiro.

```rust
use reforma_tributaria::decimal::Decimal;
use reforma_tributaria::{Calculadora, ErroDeCalculo, Item, Operacao};

fn main() -> Result<(), ErroDeCalculo> {
    let item = |numero, cst: &str| Item {
        numero: Some(numero),
        cst: Some(cst.into()),
        c_class_trib: Some("000001".into()),
        base_calculo: Decimal::ler("100.00"),
        quantidade: Decimal::ler("1"),
        unidade: Some("UN".into()),
        ..Item::default()
    };
    let operacao = Operacao {
        id: Some("pedido-2".into()),
        versao: Some("1.0.0".into()),
        dh_fato_gerador: Some("2026-10-10T10:00:00-03:00".into()),
        municipio: Some(2804102),
        uf: Some("SE".into()),
        itens: vec![item(1, "000"), item(2, "999")],
        ..Operacao::default()
    };

    let observacao = Calculadora::new().observar(&operacao)?;

    let estados: Vec<&str> = observacao.objetos.iter().map(|o| o.estado_item.as_str()).collect();
    assert_eq!(estados.first(), Some(&"CALCULADO"));
    assert!(observacao.objetos.iter().skip(1).all(|o| o.erros.is_some()));
    Ok(())
}
```

## Pedágio

```rust
use reforma_tributaria::decimal::Decimal;
use reforma_tributaria::{Calculadora, ErroDeCalculo, OperacaoPedagio, TrechoPedagio};

fn main() -> Result<(), ErroDeCalculo> {
    let operacao = OperacaoPedagio {
        data_hora_emissao: Some("2026-02-19T12:00:00-03:00".into()),
        codigo_municipio_origem: Some(2800308),
        uf_municipio_origem: Some("SE".into()),
        cst: Some("000".into()),
        c_class_trib: Some("000001".into()),
        base_calculo: Decimal::ler("100.00"),
        trechos: vec![TrechoPedagio { numero: Some(1), municipio: Some(3200706), uf: Some("ES".into()), extensao: Decimal::ler("1") }],
    };

    let pedagio = Calculadora::new().calcular_pedagio(&operacao)?;

    assert_eq!(pedagio.total.cbs_total.valor_devido, "0.90");
    Ok(())
}
```

## Base de cálculo

O tipo da entrada escolhe a rota: `BaseUnificada`, `BaseNfse`, `BaseCbsIbsMercadorias` ou `BaseSeletivoMercadorias`.

```rust
use reforma_tributaria::decimal::Decimal;
use reforma_tributaria::{BaseUnificada, Calculadora, ErroDeCalculo};

fn main() -> Result<(), ErroDeCalculo> {
    let componentes = BaseUnificada {
        ano_fato_gerador: Some(2026),
        tipo_documento: Some(55),
        natureza: Some("BEM".into()),
        v_prod: Decimal::ler("1000.00"),
        v_desc: Decimal::ler("100.00"),
        ..BaseUnificada::default()
    };

    let bases = Calculadora::new().calcular_base(&componentes)?;

    assert_eq!(bases.base_rg.texto(), "900.00");
    Ok(())
}
```

## Simples Nacional

`Apuracao::Assistida` usa as alíquotas que você informa em cada item (`p_ibs_sn` e `p_cbs_sn`); em `Apuracao::NaoAssistida`, o motor tira a alíquota de cada item das `aliquotas_efetivas` do contribuinte, pelo anexo da atividade.

```rust
use reforma_tributaria::{Apuracao, Calculadora, ErroDeCalculo, ItemSimples, OperacaoSimples};

fn main() -> Result<(), ErroDeCalculo> {
    let item = ItemSimples {
        numero: Some(1),
        c_ativ_sn: Some("05".into()),
        c_class_trib: Some("000001".into()),
        base_calculo: Some("1000.00".into()),
        valor_imposto_seletivo: Some("0.00".into()),
        p_cbs_sn: Some("0.9729".into()),
        p_ibs_sn: Some("2.75".into()),
        ..ItemSimples::default()
    };
    let operacao = OperacaoSimples {
        id: Some("caso".into()),
        versao: Some("2.0.0".into()),
        data: Some("2033-06-02".into()),
        tp_doc: Some("57".into()),
        crt: Some("1".into()),
        itens: Some(vec![item]),
        ..OperacaoSimples::default()
    };

    let saida = Calculadora::new().calcular_simples_nacional(&operacao, Apuracao::Assistida)?;

    assert_eq!(saida.total.and_then(|t| t.total_tributos).as_deref(), Some("37.23"));
    Ok(())
}
```

## Modo compatível

`executar` recebe a rota e o corpo do serviço oficial e devolve o mesmo status e o mesmo corpo.

```rust
use reforma_tributaria::Calculadora;

fn main() {
    let corpo = r#"{"id":"caso","versao":"1.0.0","dhFatoGerador":"2026-10-10T10:00:00-03:00","municipio":2804102,"uf":"SE","itens":[{"numero":1,"cst":"000","cClassTrib":"000001","baseCalculo":1895.00,"quantidade":0.0001,"unidade":"KG"}]}"#;

    let resposta = Calculadora::new().executar("/api/calculadora/regime-geral", corpo);

    assert_eq!(resposta.status, 200);
    assert!(resposta.corpo.contains(r#""vCBS":"17.06""#));
}
```

| Rota (depois de `/api/calculadora/`) | Método tipado |
|---|---|
| `regime-geral` | `calcular` |
| `observabilidade/regime-geral` | `observar` |
| `pedagio` | `calcular_pedagio` |
| `base-calculo/base-calculo-unificada` | `calcular_base` |
| `base-calculo/base-calculo-unificada-nfse` | `calcular_base` |
| `base-calculo/cbs-ibs-mercadorias` | `calcular_base` |
| `base-calculo/is-mercadorias` | `calcular_base` |
| `observabilidade/simples-nacional` | `calcular_simples_nacional` |
| `observabilidade/simples-nacional/nao-assistido` | `calcular_simples_nacional` |

Rota desconhecida devolve 404. O prefixo `/api/calculadora/` pode ser omitido.

## Consultas

```rust
use reforma_tributaria::consultas::{Nomenclatura, Origem};
use reforma_tributaria::{Calculadora, ErroDeCalculo};

fn main() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();

    assert!(calculadora.municipios("SE")?.contains(&2804102));
    assert!(calculadora.classificacoes("2027-03-15")?.iter().any(|c| c.codigo == "000001"));
    assert!(calculadora.situacoes("2027-03-15")?.iter().any(|s| s.cst == "000"));
    assert!(!calculadora.local_muda_valor("2026-06-01")?);
    assert!(!Calculadora::versao_embutida().base.is_empty());

    let aliquotas = calculadora.aliquotas_vigentes("2026-06-01", None, None)?;
    assert_eq!(aliquotas.first().map(|a| &a.origem), Some(&Origem::Oficial { valor: "0.90".into() }));
    assert!(calculadora.aliquotas_vigentes("2026-06-01", "SE", 2804102).is_ok());
    assert!(calculadora.aliquotas_vigentes("2026-06-01", "SP", None).is_ok());

    let tratamentos = calculadora.tratamentos_do_item("1006.30.21", "2027-03-15")?;
    assert!(tratamentos.iter().any(|t| t.nomenclatura == Nomenclatura::Ncm && t.cst == "200"));
    Ok(())
}
```

As alíquotas trazem a origem: base oficial, complemento publicado fora dela (com título, data e endereço da fonte) ou ainda indefinida. Quando a base traz alíquota própria para o ente informado, o valor devolvido é o já aplicado sobre a referência.

`Calculadora::versao_embutida()` devolve o motor oficial portado, a versão e a data da base embutida.

`cobranca()` diz quando a cobrança começa, se a data ainda é provisória e a fonte. `aliquota_do_seletivo(codigo, data)` devolve a alíquota do Imposto Seletivo de um NCM ou NBS, com variantes, condição e fonte; avisa quando a lei não fixa um percentual e devolve `None` quando não há Seletivo para o código na data. Código fora da tabela do Seletivo ou malformado também devolve `None`.

```rust
use reforma_tributaria::consultas::SeletivoDoItem;
use reforma_tributaria::{Calculadora, ErroDeCalculo};

fn main() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();

    let cobranca = calculadora.cobranca()?;
    assert!(cobranca.inicio.as_str() <= "2027-12-15");

    let cerveja = calculadora.aliquota_do_seletivo("2203.00.00", "2027-12-15")?;
    assert!(matches!(cerveja, Some(SeletivoDoItem::Aliquota(a)) if a.ad_valorem == "4.2"));
    let carro = calculadora.aliquota_do_seletivo("87032100", "2027-12-15")?;
    assert!(matches!(carro, Some(SeletivoDoItem::SemPercentualFixo(_))));
    Ok(())
}
```

## Catálogo (feature `catalogo`)

Nomes de municípios, descrições de NCM e NBS e busca por texto, sem acento nem caixa. Fica fora do binário enquanto a feature não é ligada.

```toml
reforma-tributaria = { git = "https://github.com/PedroBertoluchi/reforma-tributaria", tag = "v2.0.0", features = ["catalogo"] }
```

O exemplo abaixo é o arquivo `examples/catalogo.rs` (`cargo run --release --features catalogo --example catalogo`).

```rust,ignore
use reforma_tributaria::{Calculadora, ErroDeCalculo};

fn main() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();

    assert_eq!(calculadora.nome_municipio(2804102).as_deref(), Some("Moita Bonita"));
    assert!(calculadora.municipios_com_nome("SE")?.iter().any(|m| m.nome.as_deref() == Some("Aracaju")));
    assert_eq!(calculadora.descricao_ncm("01").as_deref(), Some("Animais vivos."));
    assert!(calculadora.buscar_ncm("cavalos vivos", None)?.iter().any(|i| i.codigo == "0101"));
    assert!(
        calculadora.buscar_nbs("construcao de edificacoes", Some("2027-03-15"))?.iter().any(|i| i.codigo == "10101")
    );
    Ok(())
}
```

## Atualizar a base sem trocar de versão

```rust
use reforma_tributaria::{Calculadora, ErroDeCalculo};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let nucleo = std::fs::read_to_string("dados/nucleo.json")?;
    let calculadora = Calculadora::com_nucleo(&nucleo)?;
    let municipios: Result<Vec<u32>, ErroDeCalculo> = calculadora.municipios("SE");
    assert!(!municipios?.is_empty());
    Ok(())
}
```

## Licença

MIT.
