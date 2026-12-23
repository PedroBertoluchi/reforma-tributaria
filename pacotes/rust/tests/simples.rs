use reforma_tributaria::Calculadora;
use reforma_tributaria::json::Json;

const ASSISTIDO: &str = "/api/calculadora/observabilidade/simples-nacional";
const NAO_ASSISTIDO: &str = "/api/calculadora/observabilidade/simples-nacional/nao-assistido";

#[test]
fn vetores_do_simples_nacional() -> Result<(), String> {
    if std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("Cargo.toml.orig").exists() {
        return Ok(());
    }
    let pasta = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../vetores/simples-nacional");
    let calculadora = Calculadora::new();
    let (mut total, mut iguais, mut mostradas) = (0, 0, 0);
    for arquivo in ["gerados.json", "oficiais.json"] {
        let texto = std::fs::read_to_string(pasta.join(arquivo)).map_err(|e| e.to_string())?;
        let Json::Lista(casos) = Json::ler(&texto)? else { return Err("vetor invalido".into()) };
        for caso in &casos {
            let Some(Json::Texto(rota)) = caso.campo("caminho") else { return Err("caso sem caminho".into()) };
            let entrada = match caso.campo("entrada") {
                Some(Json::Texto(t)) => t.clone(),
                Some(v) => v.para_texto(),
                None => "null".into(),
            };
            let resposta = calculadora.executar(rota, &entrada);
            let esperado = caso.campo("saida").map(Json::para_texto).unwrap_or_default();
            total += 1;
            if caso.campo("status") == Some(&Json::Num(resposta.status.to_string())) && resposta.corpo == esperado {
                iguais += 1;
            } else if mostradas < 10 {
                mostradas += 1;
                let nome = caso.campo("nome").map(Json::para_texto).unwrap_or_default();
                let ponto = resposta.corpo.chars().zip(esperado.chars()).take_while(|(a, b)| a == b).count();
                let trecho = |s: &str| s.chars().skip(ponto.saturating_sub(80)).take(220).collect::<String>();
                println!(
                    "{arquivo} {nome} status {}\n  obtido   {}\n  esperado {}",
                    resposta.status,
                    trecho(&resposta.corpo),
                    trecho(&esperado)
                );
            }
        }
    }
    println!("simples-nacional: {iguais}/{total}");
    if total > 0 && iguais == total { Ok(()) } else { Err(format!("{iguais}/{total}")) }
}

#[test]
fn entrada_malformada_nao_derruba() {
    let calculadora = Calculadora::new();
    for rota in [ASSISTIDO, NAO_ASSISTIDO] {
        for corpo in ["", "null", "[]", "\"x\"", "{", "{\"itens\":1}", "{\"itens\":[1]}", "{\"itens\":[{\"numero\":\"a\"}]}"] {
            assert_eq!(calculadora.executar(rota, corpo).status, 400, "{rota} {corpo}");
        }
        assert_eq!(calculadora.executar(rota, "{}").status, 422, "{rota}");
        assert_eq!(calculadora.executar(rota, "{\"itens\":[null]}").status, 422, "{rota}");
    }
}

#[test]
fn item_nulo_e_valores_extremos() {
    let calculadora = Calculadora::new();
    let corpo = "{\"id\":\"x\",\"versao\":\"1\",\"data\":\"2027-03-15\",\"tpDoc\":\"55\",\"CRT\":\"1\",\"itens\":[null,{\"numero\":-2147483648,\"cAtivSN\":\"01\",\"cClassTrib\":\"000001\",\"baseCalculo\":\"9999999999999.99\",\"valorImpostoSeletivo\":\"0\",\"pIBSSN\":\"999.9999999999999999999999999999999999\",\"pCBSSN\":\"0\"}]}";
    assert_eq!(calculadora.executar(ASSISTIDO, corpo).status, 500);
    let resposta = calculadora.executar(ASSISTIDO, &corpo.replace("\"itens\":[null,", "\"itens\":["));
    assert_eq!(resposta.status, 200, "{}", resposta.corpo);
    assert!(resposta.corpo.contains("\"estadoItem\":\"CALCULADO\""), "{}", resposta.corpo);
}
