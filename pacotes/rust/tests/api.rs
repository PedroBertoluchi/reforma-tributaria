use reforma_tributaria::json::Json;
use reforma_tributaria::{Apuracao, BaseUnificada, Calculadora, ErroDeCalculo, Operacao, OperacaoSimples};

#[test]
fn local_opcional_nas_aliquotas() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();
    let geral = calculadora.aliquotas_vigentes("2026-06-01", None, None)?;
    assert_eq!(calculadora.aliquotas_vigentes("2026-06-01", "SE", None)?, geral);
    assert_eq!(calculadora.aliquotas_vigentes("2026-06-01", None, 2804102)?, geral);
    assert_eq!(calculadora.aliquotas_vigentes("2026-06-01", "se", 2804102)?, geral);
    let status = |r: Result<_, ErroDeCalculo>| r.map(|_: Vec<_>| 200).unwrap_or_else(|e| e.status);
    assert_eq!(status(calculadora.aliquotas_vigentes("2026-06-01", "XX", None)), 404);
    assert_eq!(status(calculadora.aliquotas_vigentes("2026-06-01", None, 1)), 404);
    assert_eq!(status(calculadora.aliquotas_vigentes("2026-02-30", None, None)), 400);
    Ok(())
}

#[test]
fn tratamentos_do_item_por_prefixo() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();
    let lista = calculadora.tratamentos_do_item(" 1006.30.21 ", "2027-03-15")?;
    assert!(!lista.is_empty());
    assert!(lista.windows(2).all(|p| p.first().map(|t| t.prefixo.len()) >= p.last().map(|t| t.prefixo.len())));
    for (codigo, status) in [("", 400), ("1", 400), ("abcd", 400), ("1234567890", 400), ("00000000", 404), ("000000000", 404)] {
        assert_eq!(calculadora.tratamentos_do_item(codigo, "2027-03-15").err().map(|e| e.status), Some(status), "{codigo}");
    }
    assert!(calculadora.tratamentos_do_item(&"9".repeat(1_000_000), "2027-03-15").is_err());
    Ok(())
}

#[test]
fn recusa_tipada_traz_codigo_e_violacoes() {
    let calculadora = Calculadora::new();
    let erro = calculadora.calcular_simples_nacional(&OperacaoSimples::default(), Apuracao::Assistida).err();
    assert_eq!(erro.as_ref().map(|e| e.status), Some(422));
    assert!(erro.is_some_and(|e| !e.erros.is_empty() && e.erros.iter().all(|v| !v.code.is_empty())));
    let erro = calculadora.observar(&Operacao::default()).err();
    assert!(erro.is_some_and(|e| e.status == 422 && !e.erros.is_empty()));
    let erro = calculadora.calcular_base(&BaseUnificada::default()).err().map(Box::<dyn std::error::Error>::from);
    assert!(erro.is_some_and(|e| !e.to_string().is_empty()));
}

#[test]
fn de_json_recusa_sem_panico() {
    for texto in ["", "null", "[]", "1", "{", r#"{"itens":{}}"#, r#"{"itens":[null]}"#, r#"{"municipio":"abc"}"#] {
        assert_eq!(Operacao::de_json(texto).err().map(|e| e.status), Some(400), "{texto}");
    }
    assert!(Operacao::de_json(&"[".repeat(1_000_000)).is_err());
}

#[test]
fn versao_do_motor_e_da_base() -> Result<(), Box<dyn std::error::Error>> {
    let dado = Json::ler(&std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../../dados/versao.json"))?)?;
    let campo = |nome: &str| match dado.campo(nome) {
        Some(Json::Texto(t)) => t.clone(),
        _ => String::new(),
    };
    let versao = Calculadora::new().versao();
    assert_eq!([versao.motor.as_str(), versao.base.as_str(), versao.data.as_str()], [campo("motor"), campo("base"), campo("dataBase")]);
    Ok(())
}

#[test]
fn rota_desconhecida_devolve_404() {
    let calculadora = Calculadora::new();
    for (rota, nome) in [("/api/calculadora/nada", "nada"), ("nada", "nada"), ("/api/calculadora/base-calculo/x", "base-calculo/x")] {
        let resposta = calculadora.executar(rota, "");
        let corpo = format!(
            r#"{{"detail":"Rota não encontrada: {nome}","instance":"/api/calculadora/{nome}","status":404,"title":"Rota não encontrada","type":"http://localhost/errors/erro-de-sistema-nao-previsto"}}"#
        );
        assert_eq!((resposta.status, resposta.corpo), (404, corpo), "{rota}");
    }
    assert_eq!(calculadora.executar("pedagio", "{}"), calculadora.executar("/api/calculadora/pedagio", "{}"));
}

#[test]
fn numero_com_expoente_positivo() {
    let corpo = r#"{"id":"a","versao":"1.0.0","dataHoraEmissao":"2026-10-10T10:00:00-03:00","municipio":2804102,"uf":"SE","itens":[{"numero":1,"cst":"000","cClassTrib":"000001","baseCalculo":1E+20}]}"#;
    let resposta = Calculadora::new().executar("observabilidade/regime-geral", corpo);
    assert!(resposta.corpo.contains("recebido: '1E+20'"), "{}", resposta.corpo);
}
