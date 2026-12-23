#![cfg(feature = "catalogo")]

use reforma_tributaria::{Calculadora, ErroDeCalculo};

#[test]
fn todo_municipio_tem_nome_e_a_ordem_ignora_acento() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();
    let sergipe = calculadora.municipios_com_nome("se")?;
    assert_eq!(sergipe.len(), calculadora.municipios("SE")?.len());
    assert!(sergipe.iter().all(|m| !m.nome.is_empty()));
    let posicao = |nome: &str| sergipe.iter().position(|m| m.nome == nome);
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
