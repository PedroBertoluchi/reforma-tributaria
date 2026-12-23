use reforma_tributaria::Calculadora;
use reforma_tributaria::json::Json;

fn sem_ordem(corpo: &str) -> Option<String> {
    if !corpo.contains(r#""title":"Campos inválidos.""#) {
        return None;
    }
    let (antes, resto) = corpo.split_once("inválidos - ")?;
    let (lista, depois) = resto.split_once(r#"","instance""#)?;
    let mut partes: Vec<&str> = lista.split_inclusive("] ").collect();
    partes.sort();
    Some(format!("{antes}{}{depois}", partes.concat()))
}

#[test]
fn vetores() -> Result<(), String> {
    if std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("Cargo.toml.orig").exists() {
        return Ok(());
    }
    let raiz = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../vetores");
    let calculadora = Calculadora::new();
    let (mut falhas, mut mostradas) = (0, 0);
    let filtro = std::env::var("VETOR").unwrap_or_default();
    let mut pastas: Vec<_> = std::fs::read_dir(raiz)
        .map_err(|e| e.to_string())?
        .flatten()
        .map(|e| e.path())
        .filter(|p| !p.ends_with("base-alterada") && !p.ends_with("regressao"))
        .collect();
    pastas.sort();
    for pasta in pastas {
        let mut arquivos: Vec<_> = std::fs::read_dir(&pasta).map_err(|e| e.to_string())?.flatten().map(|e| e.path()).collect();
        arquivos.sort();
        for arquivo in arquivos {
            let texto = std::fs::read_to_string(&arquivo).map_err(|e| e.to_string())?;
            let Json::Lista(casos) = Json::ler(&texto)? else { return Err("vetor invalido".into()) };
            let (mut iguais, mut reordenados) = (0, 0);
            let inicio = std::time::Instant::now();
            for caso in &casos {
                let rota = match caso.campo("caminho") {
                    Some(Json::Texto(t)) => t.as_str(),
                    _ => "/api/calculadora/regime-geral",
                };
                let entrada = match caso.campo("entrada") {
                    Some(Json::Texto(t)) if t.starts_with(['{', '[']) => t.clone(),
                    Some(v) => v.para_texto(),
                    None => "null".into(),
                };
                let resposta = calculadora.executar(rota, &entrada);
                let status = Json::Num(resposta.status.to_string());
                let esperado = caso.campo("saida").map(Json::para_texto).unwrap_or_default();
                if caso.campo("status") == Some(&status) && resposta.corpo == esperado {
                    iguais += 1;
                } else if caso.campo("status") == Some(&status)
                    && sem_ordem(&esperado).is_some_and(|e| sem_ordem(&resposta.corpo) == Some(e))
                {
                    iguais += 1;
                    reordenados += 1;
                } else if mostradas < 10 && arquivo.to_string_lossy().contains(&filtro) {
                    mostradas += 1;
                    let nome = caso.campo("nome").map(Json::para_texto).unwrap_or_default();
                    let ponto = resposta.corpo.chars().zip(esperado.chars()).take_while(|(a, b)| a == b).count();
                    let trecho = |s: &str| s.chars().skip(ponto.saturating_sub(60)).take(160).collect::<String>();
                    println!("{nome} status {}\n  obtido   {}\n  esperado {}", resposta.status, trecho(&resposta.corpo), trecho(&esperado));
                }
            }
            falhas += casos.len() - iguais;
            let nome = arquivo.strip_prefix(pasta.parent().unwrap_or(&pasta)).unwrap_or(&arquivo);
            let media = inicio.elapsed().as_micros() / casos.len().max(1) as u128;
            println!("{}: {iguais}/{} ({media} us por caso, {reordenados} sem ordem nos campos)", nome.display(), casos.len());
        }
    }
    if falhas == 0 { Ok(()) } else { Err(format!("{falhas} divergencias")) }
}
