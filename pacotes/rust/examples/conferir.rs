use std::io::{BufRead, Write};

use reforma_tributaria::Calculadora;
use reforma_tributaria::json::Json;

fn texto<'a>(caso: &'a Json, nome: &str) -> &'a str {
    match caso.campo(nome) {
        Some(Json::Texto(t)) => t,
        _ => "",
    }
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let calculadora = Calculadora::new();
    let mut saida = std::io::BufWriter::new(std::io::stdout().lock());
    for linha in std::io::stdin().lock().lines() {
        let caso = Json::ler(&linha?)?;
        let resposta = std::panic::catch_unwind(|| calculadora.executar(texto(&caso, "rota"), texto(&caso, "entrada")));
        let (status, corpo) = match resposta {
            Ok(r) => (r.status, r.corpo),
            Err(_) => (0, "panico".to_string()),
        };
        let registro = Json::Obj(vec![("status".into(), Json::Num(status.to_string())), ("corpo".into(), Json::Texto(corpo))]);
        writeln!(saida, "{}", registro.para_texto())?;
    }
    Ok(())
}
