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
