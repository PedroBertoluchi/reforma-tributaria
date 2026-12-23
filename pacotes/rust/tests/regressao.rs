use comum::{casos, do_pacote, texto};
use reforma_tributaria::Calculadora;

mod comum;

#[test]
fn vetores_de_regressao() -> Result<(), String> {
    let casos = casos(&do_pacote("../../vetores/regressao/casos.json"))?;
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
