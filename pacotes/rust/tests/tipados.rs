use comum::{casos, corpo_da_entrada, familias_do_motor_oficial, listar};
use reforma_tributaria::decimal::Decimal;
use reforma_tributaria::json::Json;
use reforma_tributaria::*;

mod comum;

struct Caso {
    nome: String,
    rota: String,
    entrada: String,
}

fn casos_tipados() -> Result<Vec<Caso>, String> {
    let mut lidos = Vec::new();
    for familia in familias_do_motor_oficial()? {
        for arquivo in listar(&familia)? {
            for caso in casos(&arquivo)? {
                let texto = |nome: &str| match caso.campo(nome) {
                    Some(Json::Texto(texto)) => Some(texto.clone()),
                    _ => None,
                };
                let rota = texto("caminho").unwrap_or_else(|| "/api/calculadora/regime-geral".into());
                let nome = texto("nome").unwrap_or_default();
                lidos.push(Caso { nome, rota, entrada: corpo_da_entrada(&caso) });
            }
        }
    }
    Ok(lidos)
}

fn comparar<T: PartialEq + std::fmt::Debug>(
    obtido: Result<T, ErroDeCalculo>,
    resposta: &Resposta,
    saida: impl Fn(&str) -> Result<T, ErroDeCalculo>,
    nome: &str,
) -> Result<(), String> {
    match obtido {
        Ok(valor) => {
            assert_eq!(resposta.status, 200, "{nome}");
            assert_eq!(valor, saida(&resposta.corpo).map_err(|e| format!("{nome}: {e}"))?, "{nome}");
        }
        Err(erro) => {
            assert_eq!(erro.status, resposta.status, "{nome}");
            let corpo = Json::ler(&resposta.corpo).map_err(|erro| erro.to_string())?;
            assert_eq!(corpo.campo("title"), Some(&Json::texto(&erro.titulo)), "{nome}");
            assert_eq!(corpo.campo("detail"), Some(&Json::texto(&erro.mensagem)), "{nome}");
        }
    }
    Ok(())
}

macro_rules! conferir {
    ($caso:ident, $calculadora:ident, $original:ident, $entrada:ty, $saida:ty, $chamada:expr) => {{
        let Ok(entrada) = <$entrada>::de_json(&$caso.entrada) else {
            assert_ne!($original.status, 200, "entrada recusada: {}", $caso.nome);
            continue;
        };
        let reescrita = $calculadora.executar(&$caso.rota, &entrada.para_json());
        assert_eq!(reescrita, $original, "entrada: {}", $caso.nome);
        if $original.status == 200 {
            let saida = <$saida>::de_json(&$original.corpo).map_err(|e| format!("{}: {e}", $caso.nome))?;
            assert_eq!(saida.para_json(), $original.corpo, "saida: {}", $caso.nome);
        }
        let chamada: fn(&Calculadora, &$entrada) -> Result<$saida, ErroDeCalculo> = $chamada;
        comparar(chamada(&$calculadora, &entrada), &$original, <$saida>::de_json, &$caso.nome)?;
    }};
}

#[test]
fn vetores_pela_api_tipada() -> Result<(), String> {
    let calculadora = Calculadora::new();
    let mut conferidos = 0;
    for caso in casos_tipados()? {
        let original = calculadora.executar(&caso.rota, &caso.entrada);
        match caso.rota.trim_start_matches("/api/calculadora/") {
            "regime-geral" => conferir!(caso, calculadora, original, Operacao, Roc, |c, e| c.calcular(e)),
            "observabilidade/regime-geral" => {
                conferir!(caso, calculadora, original, Operacao, Observacao, |c, e| c.observar(e))
            }
            "pedagio" => conferir!(caso, calculadora, original, OperacaoPedagio, Pedagio, |c, e| c.calcular_pedagio(e)),
            "base-calculo/base-calculo-unificada" => {
                conferir!(caso, calculadora, original, BaseUnificada, BaseUnificadaCalculada, |c, e| c.calcular_base(e))
            }
            "base-calculo/base-calculo-unificada-nfse" => {
                conferir!(caso, calculadora, original, BaseNfse, BaseNfseCalculada, |c, e| c.calcular_base(e))
            }
            "base-calculo/cbs-ibs-mercadorias" => {
                conferir!(caso, calculadora, original, BaseCbsIbsMercadorias, BaseMercadoriaCalculada, |c, e| c
                    .calcular_base(e))
            }
            "base-calculo/is-mercadorias" => {
                conferir!(caso, calculadora, original, BaseSeletivoMercadorias, BaseMercadoriaCalculada, |c, e| c
                    .calcular_base(e))
            }
            "observabilidade/simples-nacional" => {
                conferir!(caso, calculadora, original, OperacaoSimples, SimplesNacional, |c, e| {
                    c.calcular_simples_nacional(e, Apuracao::Assistida)
                })
            }
            "observabilidade/simples-nacional/nao-assistido" => {
                conferir!(caso, calculadora, original, OperacaoSimples, SimplesNacional, |c, e| {
                    c.calcular_simples_nacional(e, Apuracao::NaoAssistida)
                })
            }
            outra => return Err(format!("rota sem tipo: {outra}")),
        }
        conferidos += 1;
    }
    println!("conferidos pela API tipada: {conferidos}");
    if conferidos > 0 { Ok(()) } else { Err("nenhum caso conferido".into()) }
}

#[test]
fn monofasia_e_numeros_em_notacao_cientifica() -> Result<(), ErroDeCalculo> {
    let grupo = concat!(
        r#"{"gMonoPadrao":{"qBCMono":"10.0000","adRemIBS":"1.0000","adRemCBS":"2.0000","vIBSMono":"10.00","vCBSMono":"20.00"},"#,
        r#""gMonoDif":{"pDifIBS":"10.00","vIBSMonoDif":"1.00","pDifCBS":"10.00","vCBSMonoDif":"2.00"},"#,
        r#""vTotIBSMonoItem":"9.00","vTotCBSMonoItem":"18.00"}"#
    );
    assert_eq!(GrupoMonofasia::de_json(grupo)?.para_json(), grupo);
    for numero in ["1E+3", "1E-7", "0.00", "-0.5", "1895.00"] {
        let trecho = format!(r#"{{"extensao":{numero}}}"#);
        assert_eq!(TrechoPedagio::de_json(&trecho)?.para_json(), trecho);
    }
    Ok(())
}

fn operacao_com_erros(itens: usize) -> Operacao {
    let codigo = || Some("x".to_string());
    let seletivo = ImpostoSeletivo {
        cst: codigo(),
        c_class_trib: codigo(),
        base_calculo: Decimal::ler("-1.001"),
        ..ImpostoSeletivo::default()
    };
    let item = Item {
        cst: codigo(),
        c_class_trib: codigo(),
        base_calculo: Decimal::ler("-1.001"),
        imposto_seletivo: Some(seletivo),
        ..Item::default()
    };
    Operacao { itens: vec![item; itens], ..Operacao::default() }
}

#[test]
fn resposta_acima_de_4_mib_chega_pela_api_tipada() -> Result<(), ErroDeCalculo> {
    let calculadora = Calculadora::new();
    let operacao = Operacao {
        id: Some("a".into()),
        versao: Some("1".into()),
        data_hora_emissao: Some("2027-01-01T10:00:00-03:00".into()),
        municipio: Some(3_550_308),
        uf: Some("SP".into()),
        ..operacao_com_erros(2000)
    };
    let rota = "/api/calculadora/observabilidade/regime-geral";
    let resposta = calculadora.executar(rota, &operacao.para_json());
    assert!(resposta.corpo.len() > 4 * 1024 * 1024, "{:.600}", resposta.corpo);
    let observacao = calculadora.observar(&operacao)?;
    assert_eq!(resposta.status, 200);
    assert_eq!(observacao.para_json().len(), resposta.corpo.len());
    assert_eq!(Observacao::de_json(&observacao.para_json())?, observacao);
    Ok(())
}

#[test]
fn erro_tipado_reproduz_o_corpo_de_executar() {
    let calculadora = Calculadora::new();
    let conferir = |rota: &str, corpo: String, erro: Option<ErroDeCalculo>| {
        let resposta = calculadora.executar(rota, &corpo);
        let obtido = erro.map(|erro| (erro.status, erro.para_json(rota)));
        assert_eq!(obtido, Some((resposta.status, resposta.corpo)), "{rota}");
    };
    for operacao in [Operacao::default(), operacao_com_erros(1), operacao_com_erros(2001)] {
        let rota = "/api/calculadora/regime-geral";
        conferir(rota, operacao.para_json(), calculadora.calcular(&operacao).err());
        let rota = "/api/calculadora/observabilidade/regime-geral";
        conferir(rota, operacao.para_json(), calculadora.observar(&operacao).err());
    }
    let demais = Some(vec![ItemSimples::default(); 2001]);
    for operacao in [OperacaoSimples::default(), OperacaoSimples { itens: demais, ..OperacaoSimples::default() }] {
        for (rota, apuracao) in [
            ("/api/calculadora/observabilidade/simples-nacional", Apuracao::Assistida),
            ("/api/calculadora/observabilidade/simples-nacional/nao-assistido", Apuracao::NaoAssistida),
            ("observabilidade/simples-nacional", Apuracao::Assistida),
            ("calculadora/observabilidade/simples-nacional/nao-assistido", Apuracao::NaoAssistida),
        ] {
            let erro = calculadora.calcular_simples_nacional(&operacao, apuracao).err();
            conferir(rota, operacao.para_json(), erro);
        }
    }
}

#[test]
fn de_json_estrito_diz_o_campo() {
    for (corpo, campo) in [
        (r#"{"municipio":" 2804102"}"#, "municipio"),
        (r#"{"municipio":2804102.0}"#, "municipio"),
        (r#"{"itens":[{},{"baseCalculo":""}]}"#, "itens[1].baseCalculo"),
        (r#"{"itens":[{"impostoSeletivo":{"quantidade":"x"}}]}"#, "itens[0].impostoSeletivo.quantidade"),
        (r#"{"itens":{}}"#, "itens"),
    ] {
        let mensagem = Operacao::de_json(corpo).err().map(|erro| erro.mensagem).unwrap_or_default();
        assert!(mensagem.ends_with(&format!("no campo {campo}")), "{corpo}: {mensagem}");
    }
}

#[test]
fn apelido_em_maiusculas_preenche_o_mesmo_campo() -> Result<(), reforma_tributaria::ErroDeCalculo> {
    let item = reforma_tributaria::ItemSimples::de_json(r#"{"NCM":"01012100","NBS":"101011100"}"#)?;
    assert_eq!(item.ncm.as_deref(), Some("01012100"));
    assert_eq!(item.nbs.as_deref(), Some("101011100"));
    let repetido = reforma_tributaria::ItemSimples::de_json(r#"{"ncm":"1","NCM":"2"}"#)?;
    assert_eq!(repetido.ncm.as_deref(), Some("2"));
    let anulado = reforma_tributaria::ItemSimples::de_json(r#"{"ncm":"1","NCM":null}"#)?;
    assert_eq!(anulado.ncm, None);
    Ok(())
}

#[test]
fn simples_nao_assistido_devolve_numero_nulo_no_item_sem_numero() -> Result<(), ErroDeCalculo> {
    let operacao = OperacaoSimples::de_json(
        r#"{"id":"caso","versao":"3.0.0","data":"2030-10-06","tpDoc":"57","CRT":"2",
            "aliquotasEfetivas":{"anexoI":{"pCBSSN":"0","pIBSSN":"0.1714"}},
            "itens":[{"cAtivSN":"90","cClassTrib":"410003","baseCalculo":"4.67","valorImpostoSeletivo":"0.00"}]}"#,
    )?;
    let saida = Calculadora::new().calcular_simples_nacional(&operacao, Apuracao::NaoAssistida)?;
    assert!(saida.para_json().contains(r#""itens":[{"numero":null,"#));
    assert_eq!(Ok(&saida), SimplesNacional::de_json(&saida.para_json()).as_ref());
    Ok(())
}
