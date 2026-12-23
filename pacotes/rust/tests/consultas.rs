use reforma_tributaria::consultas::{AliquotaDoSeletivo, Nomenclatura, Origem, SeletivoDoItem, TipoAliquota};
use reforma_tributaria::json::Json;
use reforma_tributaria::{Calculadora, ErroDeCalculo};

#[test]
fn municipios_por_uf() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();
    let rondonia = calculadora.municipios("ro")?;
    assert!(rondonia.contains(&1100015));
    assert!(rondonia.windows(2).all(|p| p.first() < p.last()));
    assert_eq!(calculadora.municipios("RO")?, rondonia);
    let erro = calculadora.municipios("XX").err().map(|e| e.mensagem).unwrap_or_default();
    assert!(erro.contains("XX"), "{erro}");
    Ok(())
}

#[test]
fn classificacoes_e_situacoes_vigentes() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();
    let classificacoes = calculadora.classificacoes("2027-03-15")?;
    assert!(classificacoes.iter().any(|c| c.codigo == "000001" && c.cst == "000"));
    assert!(classificacoes.windows(2).all(|p| p.first().map(|c| &c.codigo) <= p.last().map(|c| &c.codigo)));
    assert!(calculadora.situacoes("2027-03-15")?.iter().any(|s| s.cst == "000" && s.g_ibs_cbs));
    assert!(calculadora.classificacoes("1990-01-01")?.is_empty());
    for data in ["", "2027-02-29", "2027-3-15", "15/03/2027"] {
        assert_eq!(calculadora.classificacoes(data).err().map(|e| e.status), Some(400), "{data}");
        assert_eq!(calculadora.situacoes(data).err().map(|e| e.status), Some(400), "{data}");
    }
    Ok(())
}

#[test]
fn aliquotas_com_origem() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();
    let ver = |data: &str| calculadora.aliquotas_vigentes(data, "RO", 1100015);
    let valores: Vec<_> = ver("2026-06-01")?.into_iter().map(|a| (a.tributo.to_string(), a.origem)).collect();
    let oficial = |v: &str| Origem::Oficial { valor: v.into() };
    let esperados = [("CBS", "0.90"), ("IBSUF", "0.10"), ("IBSMun", "0.00")];
    assert_eq!(valores, esperados.map(|(sigla, valor)| (sigla.to_string(), oficial(valor))));
    let futuras = ver("2027-12-01")?;
    let cbs = futuras.first().map(|a| a.origem.clone());
    assert!(
        matches!(&cbs, Some(Origem::Complemento { valor, fonte })
            if valor == "10.40" && fonte.data == "2026-12-10" && fonte.url.starts_with("https://")),
        "{cbs:?}"
    );
    assert!(
        futuras.iter().skip(1).all(|a| matches!(&a.origem, Origem::Complemento { valor, fonte }
            if valor == "0.05" && fonte.data == "2023-12-20" && fonte.url.starts_with("https://"))),
        "{futuras:?}"
    );
    assert!(ver("2030-06-01")?.iter().all(|a| a.origem == Origem::Indefinida));
    Ok(())
}

#[test]
fn local_invalido_e_local_que_muda_valor() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();
    for (uf, municipio) in [("XX", 1100015), ("SP", 1100015), ("RO", 1)] {
        let erro = calculadora.aliquotas_vigentes("2026-06-01", uf, municipio).err();
        assert!(erro.is_some_and(|e| !e.mensagem.contains("MESSAGE")), "{uf} {municipio}");
    }
    assert!(!calculadora.local_muda_valor("2026-06-01")?);
    Ok(())
}

fn aliquota_do_seletivo(codigo: &str, data: &str) -> Option<AliquotaDoSeletivo> {
    match Calculadora::new().aliquota_do_seletivo(codigo, data) {
        Ok(Some(SeletivoDoItem::Aliquota(aliquota))) => Some(aliquota),
        _ => None,
    }
}

#[test]
fn cobranca_devolve_o_bloco_do_dado() -> Result<(), Box<dyn std::error::Error>> {
    let cobranca = Calculadora::new().cobranca()?;
    let dado =
        Json::ler(&std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../../dados/complementos.json"))?)?;
    let bloco = dado.campo("cobranca");
    let campo = |o: Option<&Json>, nome: &str| match o.and_then(|o| o.campo(nome)) {
        Some(Json::Texto(t)) => t.clone(),
        _ => String::new(),
    };
    let fonte = bloco.and_then(|b| b.campo("fonte"));
    assert_eq!(
        [cobranca.inicio, cobranca.situacao.to_string(), cobranca.texto, cobranca.antes],
        [campo(bloco, "inicio"), campo(bloco, "situacao"), campo(bloco, "texto"), campo(bloco, "antes")]
    );
    assert_eq!([cobranca.fonte.data, cobranca.fonte.url], [campo(fonte, "data"), campo(fonte, "url")]);
    assert!(cobranca.fonte.trecho.is_some());
    Ok(())
}

#[test]
fn seletivo_traz_aliquota_variantes_e_fonte() {
    let cerveja = aliquota_do_seletivo("2203.00.00", "2027-12-15");
    assert!(cerveja.is_some_and(|c| c.ad_valorem == "4.2"
        && c.ad_rem.is_none()
        && !c.variantes.is_empty()
        && c.fonte.url.starts_with("https://")));
    let cigarro = aliquota_do_seletivo("24022000", "2027-12-15");
    assert!(cigarro.is_some_and(|c| c.ad_rem.as_deref() == Some("3.50") && c.unidade.as_deref() == Some("VN")));
    assert_eq!(aliquota_do_seletivo("125080000", "2027-12-15").map(|s| s.ad_valorem).as_deref(), Some("0.5"));
    assert_ne!(
        aliquota_do_seletivo("22084000", "2027-12-15").map(|a| a.ad_valorem),
        aliquota_do_seletivo("22083020", "2027-12-15").map(|a| a.ad_valorem)
    );
}

#[test]
fn seletivo_sem_percentual_excecoes_vigencia_e_entradas_ruins() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();
    for codigo in ["87032100", "87042100"] {
        let achado = calculadora.aliquota_do_seletivo(codigo, "2027-12-15")?;
        assert!(
            matches!(&achado, Some(SeletivoDoItem::SemPercentualFixo(s))
                if s.texto.contains("Caminhão de carga não paga") && !s.fonte.url.is_empty()),
            "{achado:?}"
        );
    }
    for (codigo, data) in [
        ("87042200", "2027-12-15"),
        ("88026000", "2027-12-15"),
        ("89031200", "2027-12-15"),
        ("22030000", "2027-02-01"),
        ("22030000", "2028-01-01"),
        ("87032100", "2027-02-01"),
        ("", "2027-12-15"),
        ("abc", "2027-12-15"),
        ("10063021", "2027-12-15"),
        ("2203                 ", "2027-12-15"),
    ] {
        assert_eq!(calculadora.aliquota_do_seletivo(codigo, data)?, None, "{codigo} {data}");
    }
    assert_eq!(calculadora.aliquota_do_seletivo(&"1".repeat(100_000), "2027-12-15")?, None);
    assert_eq!(calculadora.aliquota_do_seletivo("2203", "2027-02-30").err().map(|e| e.status), Some(400));
    Ok(())
}

#[test]
fn classificacao_traz_tipos_fechados() -> Result<(), ErroDeCalculo> {
    let classificacoes = Calculadora::new().classificacoes("2027-03-15")?;
    let padrao = classificacoes.iter().find(|c| c.codigo == "000001");
    assert_eq!(padrao.map(|c| c.tipo_aliquota.to_string()).as_deref(), Some("Padrão"));
    assert!(classificacoes.iter().any(|c| c.tipo_aliquota == TipoAliquota::Fixa));
    assert!(classificacoes.iter().any(|c| c.nomenclaturas == [Nomenclatura::Ncm, Nomenclatura::Nbs]));
    Ok(())
}
