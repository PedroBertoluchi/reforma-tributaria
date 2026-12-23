use reforma_tributaria::Calculadora;

fn main() {
    let corpo = r#"{"id":"caso","versao":"1.0.0","dhFatoGerador":"2026-10-10T10:00:00-03:00","municipio":2804102,"uf":"SE","itens":[{"numero":1,"cst":"000","cClassTrib":"000001","baseCalculo":1895.00,"quantidade":0.0001,"unidade":"KG"}]}"#;
    let resposta = Calculadora::new().executar("/api/calculadora/regime-geral", corpo);
    println!("{} {}", resposta.status, resposta.corpo);
}
