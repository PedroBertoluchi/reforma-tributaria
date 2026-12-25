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
    let colado = calculadora.tratamentos_do_item("1006\u{a0}30 21", "2027-03-15")?;
    assert_eq!(format!("{colado:?}"), format!("{lista:?}"));
    assert!(!lista.is_empty());
    assert!(lista.windows(2).all(|p| p.first().map(|t| t.prefixo.len()) >= p.last().map(|t| t.prefixo.len())));
    for (codigo, status) in [
        ("", 400),
        ("1", 400),
        ("abcd", 400),
        ("1234567890", 400),
        ("00000000", 404),
        ("000000000", 404),
        ("10063021            xyz", 400),
        ("1006\u{2003}30 21", 400),
    ] {
        assert_eq!(
            calculadora.tratamentos_do_item(codigo, "2027-03-15").err().map(|e| e.status),
            Some(status),
            "{codigo}"
        );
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
    let versao = Calculadora::versao_embutida();
    assert_eq!(
        [versao.motor.as_str(), versao.base.as_str(), versao.data.as_str()],
        [campo("motor"), campo("base"), campo("dataBase")]
    );
    Ok(())
}

#[test]
fn rota_desconhecida_devolve_404() {
    let calculadora = Calculadora::new();
    for (rota, nome) in
        [("/api/calculadora/nada", "nada"), ("nada", "nada"), ("/api/calculadora/base-calculo/x", "base-calculo/x")]
    {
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

fn campo_mutavel<'a>(objeto: &'a mut Json, nome: &str) -> Option<&'a mut Json> {
    match objeto {
        Json::Obj(campos) => campos.iter_mut().find(|(campo, _)| campo == nome).map(|(_, valor)| valor),
        _ => None,
    }
}

fn trocar_primeira_linha(nucleo: &mut Json, tabela: &str, linha: Json) -> Option<()> {
    let linhas = campo_mutavel(campo_mutavel(campo_mutavel(nucleo, "tabelas")?, tabela)?, "linhas")?;
    let Json::Lista(linhas) = linhas else { return None };
    *linhas.first_mut()? = linha;
    Some(())
}

#[test]
fn com_nucleo_recusa_base_quebrada() -> Result<(), String> {
    let arquivo = concat!(env!("CARGO_MANIFEST_DIR"), "/dados/nucleo.json");
    let oficial = Json::ler(&std::fs::read_to_string(arquivo).map_err(|erro| erro.to_string())?)
        .map_err(|erro| erro.to_string())?;
    let recusa = |nucleo: &str| Calculadora::com_nucleo(nucleo).err().map(|erro| erro.mensagem).unwrap_or_default();
    assert!(recusa(r#"{"tabelas":{},"erros":{}}"#).contains("aliquotasAdRem"));
    for linha in [Json::texto("SP"), Json::Lista(Vec::new())] {
        let mut nucleo = oficial.clone();
        trocar_primeira_linha(&mut nucleo, "ufs", linha).ok_or("sem linha")?;
        assert!(recusa(&nucleo.para_texto()).contains("tabela ufs"));
    }
    let sem_chave = oficial.para_texto().replace("\"sigla\"", "\"abreviatura\"");
    assert!(recusa(&sem_chave).contains("tabela"));
    for (coluna, tabela) in [("possuiPercentualReducao", "tratamentos"), ("gIBSCBS", "situacoesTributarias")] {
        let renomeada = oficial.para_texto().replacen(&format!("\"{coluna}\""), "\"outra\"", 1);
        let mensagem = recusa(&renomeada);
        assert!(mensagem.contains(tabela) && mensagem.contains(coluna), "{mensagem}");
    }
    assert!(Calculadora::com_nucleo(&oficial.para_texto()).is_ok());
    Ok(())
}

#[test]
fn com_nucleo_recusa_base_sem_lista_de_problemas() -> Result<(), String> {
    let arquivo = concat!(env!("CARGO_MANIFEST_DIR"), "/dados/nucleo.json");
    let nucleo = std::fs::read_to_string(arquivo).map_err(|erro| erro.to_string())?;
    let sem_problemas = nucleo.replacen("\"problemas\"", "\"outros\"", 1);
    assert_ne!(sem_problemas, nucleo);
    let recusa = Calculadora::com_nucleo(&sem_problemas).err().map(|erro| erro.mensagem);
    assert!(recusa.is_some_and(|mensagem| mensagem.contains("problemas")));
    Ok(())
}

#[test]
fn com_nucleo_recusa_catalogo_de_erros_quebrado() -> Result<(), String> {
    let arquivo = concat!(env!("CARGO_MANIFEST_DIR"), "/dados/nucleo.json");
    let nucleo = std::fs::read_to_string(arquivo).map_err(|erro| erro.to_string())?;
    let oficial = Json::ler(&nucleo).map_err(|erro| erro.to_string())?.para_texto();
    for chave in ["excecoes", "mensagens", "status", "excecao", "titulo", "caminho", "estado"] {
        let quebrada = oficial.replace(&format!("\"{chave}\":"), "\"outra\":");
        assert_ne!(quebrada, oficial, "{chave}");
        let recusa = Calculadora::com_nucleo(&quebrada).err().map(|erro| erro.mensagem);
        assert!(recusa.as_ref().is_some_and(|mensagem| mensagem.contains("erros")), "{chave} {recusa:?}");
    }
    Ok(())
}

#[test]
fn excecao_ou_mensagem_ausente_do_catalogo_vira_base_invalida() -> Result<(), String> {
    let arquivo = concat!(env!("CARGO_MANIFEST_DIR"), "/dados/nucleo.json");
    let nucleo = std::fs::read_to_string(arquivo).map_err(|erro| erro.to_string())?;
    let oficial = Json::ler(&nucleo).map_err(|erro| erro.to_string())?.para_texto();
    for (nome, outro) in [("\"UfNaoEncontradaException\":", "\"Outra\":"), ("\"MESSAGE\":", "\"OUTRA\":")] {
        let calculadora = Calculadora::com_nucleo(&oficial.replace(nome, outro)).map_err(|erro| erro.mensagem)?;
        let erro = calculadora.municipios("XX").err().ok_or("aceitou a UF")?;
        assert_eq!(erro.status, 500, "{nome}");
        assert!(erro.mensagem.contains("UfNaoEncontradaException"), "{}", erro.mensagem);
    }
    Ok(())
}

#[test]
fn compra_governamental_sem_redutor_vigente_e_recusada() {
    let operacao = r#"{
        "id": "1", "versao": "1.0.0", "dhFatoGerador": "2025-03-01T10:00:00-03:00", "municipio": 3550308, "uf": "SP",
        "gCompraGov": {"tpEnteGov": 1, "tpOperGov": 1},
        "itens": [{"numero": 1, "ncm": "10063021", "cst": "000", "cClassTrib": "000001", "baseCalculo": 100}]
    }"#;
    let resposta = Calculadora::new().executar("/api/calculadora/observabilidade/regime-geral", operacao);
    assert_eq!(resposta.status, 500, "{}", resposta.corpo);
}

#[test]
fn debug_nao_despeja_a_base() {
    assert_eq!(format!("{:?}", Calculadora::new().clone()), "Calculadora { base_propria: false }");
}

#[test]
fn versao_embutida_vem_preenchida() {
    let versao = Calculadora::versao_embutida();
    assert!([versao.motor, versao.base, versao.data].iter().all(|campo| !campo.is_empty()));
}
