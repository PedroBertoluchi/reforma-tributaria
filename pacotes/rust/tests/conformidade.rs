use comum::{casos, corpo_da_entrada, divergencia, listar};
use reforma_tributaria::Calculadora;
use reforma_tributaria::json::Json;

mod comum;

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
    let calculadora = Calculadora::new();
    let (mut conferidos, mut falhas, mut mostradas) = (0, 0, 0);
    let filtro = std::env::var("VETOR").unwrap_or_default();
    for pasta in comum::familias_do_motor_oficial()? {
        for arquivo in listar(&pasta)? {
            let casos = casos(&arquivo)?;
            let (mut iguais, mut reordenados) = (0, 0);
            let inicio = std::time::Instant::now();
            for caso in &casos {
                let rota = match caso.campo("caminho") {
                    Some(Json::Texto(t)) => t.as_str(),
                    _ => "/api/calculadora/regime-geral",
                };
                let entrada = corpo_da_entrada(caso);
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
                    println!("{}", divergencia(&nome, resposta.status, &resposta.corpo, &esperado));
                }
            }
            conferidos += casos.len();
            falhas += casos.len() - iguais;
            let nome = arquivo.strip_prefix(pasta.parent().unwrap_or(&pasta)).unwrap_or(&arquivo);
            let media = inicio.elapsed().as_micros() / casos.len().max(1) as u128;
            println!(
                "{}: {iguais}/{} ({media} us por caso, {reordenados} sem ordem nos campos)",
                nome.display(),
                casos.len()
            );
        }
    }
    if falhas == 0 && conferidos > 0 { Ok(()) } else { Err(format!("{falhas} divergencias em {conferidos} casos")) }
}
