use reforma_tributaria::Calculadora;
use reforma_tributaria::json::Json;

fn texto(caso: &Json, nome: &str) -> String {
    match caso.campo(nome) {
        Some(Json::Texto(t)) => t.clone(),
        Some(v) => v.para_texto(),
        None => String::new(),
    }
}

#[test]
fn vetores_de_regressao() -> Result<(), String> {
    let pasta = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    if pasta.join("Cargo.toml.orig").exists() {
        return Ok(());
    }
    let lido = std::fs::read_to_string(pasta.join("../../vetores/regressao/casos.json")).map_err(|e| e.to_string())?;
    let Json::Lista(casos) = Json::ler(&lido)? else { return Err("casos invalidos".into()) };
    let calculadora = Calculadora::new();
    let mut falhas = Vec::new();
    for caso in &casos {
        let resposta = calculadora.executar(&texto(caso, "rota"), &texto(caso, "entrada"));
        if texto(caso, "status") != resposta.status.to_string() || resposta.corpo != texto(caso, "saida") {
            falhas.push(format!("{} {} {}", texto(caso, "nome"), resposta.status, resposta.corpo));
        }
    }
    if falhas.is_empty() && !casos.is_empty() { Ok(()) } else { Err(falhas.join("\n")) }
}
