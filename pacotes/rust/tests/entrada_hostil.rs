use reforma_tributaria::Calculadora;
use reforma_tributaria::json::Json;

const PEDAGIO: &str = "/api/calculadora/pedagio";
const ROTAS: [&str; 2] = ["/api/calculadora/regime-geral", PEDAGIO];
const VALIDO: &str = r#"{"dataHoraEmissao":"2026-10-07T12:00:00-03:00","codigoMunicipioOrigem":2703403,"ufMunicipioOrigem":"AL","cst":"000","cClassTrib":"000001","baseCalculo":44.19,"trechos":[{"numero":1,"municipio":2701100,"uf":"AL","extensao":1}]}"#;

fn recusa(corpo: &str) {
    let calculadora = Calculadora::new();
    for rota in ROTAS {
        let r = calculadora.executar(rota, corpo);
        assert_eq!(r.status, 400, "{rota} {}", corpo.chars().take(80).collect::<String>());
    }
}

#[test]
fn json_enorme() {
    recusa(&format!("{{\"id\":\"{}\"}}", "a".repeat(5 * 1024 * 1024)));
}

#[test]
fn profundidade() {
    recusa(&"[".repeat(1_000_000));
    recusa(&"{\"a\":".repeat(100_000));
}

#[test]
fn numero_com_dez_mil_digitos() {
    let numero = "9".repeat(10_000);
    let calculadora = Calculadora::new();
    for trocado in ["\"baseCalculo\":44.19", "\"extensao\":1", "\"numero\":1", "\"municipio\":2701100"] {
        let nome = trocado.split(':').next().unwrap_or_default();
        let corpo = VALIDO.replace(trocado, &format!("{nome}:{numero}"));
        assert_eq!(calculadora.executar(PEDAGIO, &corpo).status, 400, "{nome}");
    }
    let corpo = VALIDO.replace("44.19", "1e-9223372036854775808");
    assert_eq!(calculadora.executar(PEDAGIO, &corpo).status, 400);
}

#[test]
fn tipo_trocado() {
    let calculadora = Calculadora::new();
    for (de, para) in [("\"000\"", "{}"), ("44.19", "[1]"), ("44.19", "\"abc\""), ("\"numero\":1", "\"numero\":true")] {
        assert_eq!(calculadora.executar(PEDAGIO, &VALIDO.replace(de, para)).status, 400, "{para}");
    }
    assert_eq!(calculadora.executar(PEDAGIO, &VALIDO.replace("\"trechos\":[", "\"trechos\":[null,")).status, 500);
    for corpo in ["", "null", "[]", "\"x\"", "7", "{", "{}x"] {
        recusa(corpo);
    }
}

#[test]
fn campo_repetido_vale_o_ultimo() {
    let calculadora = Calculadora::new();
    let esperado = calculadora.executar(PEDAGIO, VALIDO);
    assert_eq!(esperado.status, 200);
    let repetido = VALIDO.replace("\"baseCalculo\":44.19", "\"baseCalculo\":-1,\"baseCalculo\":44.19");
    assert_eq!(calculadora.executar(PEDAGIO, &repetido), esperado);
}

#[test]
fn corpo_truncado_em_qualquer_ponto() {
    let calculadora = Calculadora::new();
    for fim in 0..VALIDO.len() {
        let corpo = VALIDO.get(..fim).unwrap_or_default();
        assert_eq!(calculadora.executar(PEDAGIO, corpo).status, 400, "{fim}");
    }
}

const SIMPLES: &str = "/api/calculadora/observabilidade/simples-nacional";
const NFSE: &str = "/api/calculadora/base-calculo/base-calculo-unificada-nfse";

fn recusada_por(rota: &str, corpo: &str, detalhe: &str) {
    let r = Calculadora::new().executar(rota, corpo);
    assert_eq!(r.status, 400, "{rota}");
    assert!(r.corpo.contains(&format!("\"detail\":\"JSON parse error: {detalhe}\"")), "{rota} {}", r.corpo);
}

fn vazios(quantidade: usize) -> String {
    format!("[{}]", vec!["{}"; quantidade].join(","))
}

#[test]
fn teto_de_2000_por_lista_e_pela_soma_das_chaves_repetidas() {
    let nao_assistido = format!("{SIMPLES}/nao-assistido");
    let listas = [
        ("/api/calculadora/regime-geral", "itens", "Quantidade de itens acima do limite"),
        ("/api/calculadora/observabilidade/regime-geral", "itens", "Quantidade de itens acima do limite"),
        (SIMPLES, "itens", "Quantidade de itens acima do limite"),
        (nao_assistido.as_str(), "itens", "Quantidade de itens acima do limite"),
        (PEDAGIO, "trechos", "Quantidade de trechos acima do limite"),
        (NFSE, "documentos", "Lista de documentos inválida"),
    ];
    for (rota, nome, detalhe) in listas {
        recusada_por(rota, &format!("{{\"{nome}\":{}}}", vazios(2001)), detalhe);
        recusada_por(rota, &format!("{{\"{nome}\":{},\"{nome}\":{}}}", vazios(1001), vazios(1000)), detalhe);
    }
    for rota in [SIMPLES, nao_assistido.as_str()] {
        assert_ne!(Calculadora::new().executar(rota, &format!("{{\"itens\":{}}}", vazios(2000))).status, 400, "{rota}");
    }
}

#[test]
fn corpo_limitado_a_4_mib_em_utf8() {
    let corpo = |texto: &str| format!("{{\"enchimento\":\"{texto}\"}}");
    let folga = 4 * 1024 * 1024 - corpo("").len();
    for rota in ["/api/calculadora/regime-geral", PEDAGIO, SIMPLES] {
        let cheio = Calculadora::new().executar(rota, &corpo(&"x".repeat(folga)));
        assert!(!cheio.corpo.contains("grande demais"), "{rota}");
        recusada_por(rota, &corpo(&"x".repeat(folga + 1)), "Corpo da requisição grande demais");
        recusada_por(rota, &corpo(&"é".repeat(folga / 2 + 1)), "Corpo da requisição grande demais");
    }
}

#[test]
fn surrogate_solto_nao_consome_o_que_vem_depois() {
    for (escrito, lido) in [
        (r#""\ud800abc""#, "\u{fffd}abc"),
        (r#""\ud800\n""#, "\u{fffd}\n"),
        (r#""\ud800\u0041""#, "\u{fffd}A"),
        (r#""\ud800""#, "\u{fffd}"),
        (r#""\ud800\ud83d\ude00""#, "\u{fffd}\u{1f600}"),
        (r#""\udc00x""#, "\u{fffd}x"),
    ] {
        assert_eq!(Json::ler(escrito), Ok(Json::texto(lido)), "{escrito}");
    }
    for invalido in [r#""\ud800\u12""#, r#""\ud800\"#] {
        assert!(Json::ler(invalido).is_err(), "{invalido}");
    }
}
