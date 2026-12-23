#![cfg(feature = "catalogo")]

use reforma_tributaria::json::Json;
use reforma_tributaria::{Calculadora, ErroDeCalculo};

#[test]
fn todo_municipio_tem_nome_e_a_ordem_ignora_acento() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();
    let sergipe = calculadora.municipios_com_nome("se")?;
    assert_eq!(sergipe.len(), calculadora.municipios("SE")?.len());
    assert!(sergipe.iter().all(|m| m.nome.as_ref().is_some_and(|nome| !nome.is_empty())));
    let posicao = |nome: &str| sergipe.iter().position(|m| m.nome.as_deref() == Some(nome));
    assert!(posicao("Aquidabã") < posicao("Aracaju"));
    assert!(posicao("Itabi") < posicao("Itaporanga d'Ajuda"));
    Ok(())
}

#[test]
fn busca_por_codigo_texto_e_data() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();
    let por_codigo = calculadora.buscar_ncm("01.01", None)?;
    assert!(por_codigo.iter().all(|i| i.codigo.starts_with("0101")) && !por_codigo.is_empty());
    assert_eq!(por_codigo.first().map(|i| i.caminho.len()), Some(2));
    assert_eq!(calculadora.buscar_ncm("ANIMAIS VIVOS", None)?, calculadora.buscar_ncm("animais  vivos", None)?);
    assert!(calculadora.buscar_ncm("   ", None)?.is_empty());
    assert!(calculadora.buscar_ncm("animais", Some("1990-01-01"))?.is_empty());
    assert_eq!(calculadora.buscar_nbs("servicos", Some("ontem")).err().map(|e| e.status), Some(400));
    assert!(calculadora.buscar_ncm(&"ç".repeat(100_000), None)?.is_empty());
    assert_eq!(calculadora.descricao_nbs("101").as_deref(), Some("Serviços de construção"));
    assert_eq!(calculadora.descricao_ncm("abc"), None);
    assert_eq!(calculadora.nome_municipio(1), None);
    Ok(())
}

#[test]
fn municipio_so_da_base_propria_vem_sem_nome() -> Result<(), ErroDeCalculo> {
    let arquivo = concat!(env!("CARGO_MANIFEST_DIR"), "/dados/nucleo.json");
    let nucleo = std::fs::read_to_string(arquivo).unwrap_or_default();
    let mut nucleo = Json::ler(&nucleo).map(|raiz| raiz.para_texto()).unwrap_or_default();
    nucleo = nucleo.replacen("[2804102,28]", "[2804102,28],[2899999,28]", 1);
    let sergipe = Calculadora::com_nucleo(&nucleo)?.municipios_com_nome("SE")?;
    assert_eq!(sergipe.first().map(|m| (m.codigo, m.nome.clone())), Some((2899999, None)));
    Ok(())
}
