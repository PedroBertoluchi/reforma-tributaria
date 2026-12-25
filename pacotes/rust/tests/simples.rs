use reforma_tributaria::Calculadora;

const ASSISTIDO: &str = "/api/calculadora/observabilidade/simples-nacional";
const NAO_ASSISTIDO: &str = "/api/calculadora/observabilidade/simples-nacional/nao-assistido";

#[test]
fn entrada_malformada_nao_derruba() {
    let calculadora = Calculadora::new();
    for rota in [ASSISTIDO, NAO_ASSISTIDO] {
        for corpo in
            ["", "null", "[]", "\"x\"", "{", "{\"itens\":1}", "{\"itens\":[1]}", "{\"itens\":[{\"numero\":\"a\"}]}"]
        {
            assert_eq!(calculadora.executar(rota, corpo).status, 400, "{rota} {corpo}");
        }
        for espaco in ["\u{2003}", "\u{a0}"] {
            let corpo = format!("{{\"aliquotasEfetivas\":{{\"fatorR\":\"{espaco}true\"}}}}");
            let esperado = if rota == NAO_ASSISTIDO { 400 } else { 422 };
            assert_eq!(calculadora.executar(rota, &corpo).status, esperado, "{rota} {corpo}");
        }
        assert_eq!(calculadora.executar(rota, "{}").status, 422, "{rota}");
        assert_eq!(calculadora.executar(rota, "{\"itens\":[null]}").status, 422, "{rota}");
    }
}

#[test]
fn item_nulo_e_valores_extremos() {
    let calculadora = Calculadora::new();
    let corpo = "{\"id\":\"x\",\"versao\":\"1\",\"data\":\"2027-03-15\",\"tpDoc\":\"55\",\"CRT\":\"1\",\
        \"itens\":[null,{\"numero\":-2147483648,\"cAtivSN\":\"01\",\"cClassTrib\":\"000001\",\"baseCalculo\":\"9999999999999.99\",\
        \"valorImpostoSeletivo\":\"0\",\"pIBSSN\":\"999.9999999999999999999999999999999999\",\"pCBSSN\":\"0\"}]}";
    assert_eq!(calculadora.executar(ASSISTIDO, corpo).status, 500);
    let resposta = calculadora.executar(ASSISTIDO, &corpo.replace("\"itens\":[null,", "\"itens\":["));
    assert_eq!(resposta.status, 200, "{}", resposta.corpo);
    assert!(resposta.corpo.contains("\"estadoItem\":\"CALCULADO\""), "{}", resposta.corpo);
}
