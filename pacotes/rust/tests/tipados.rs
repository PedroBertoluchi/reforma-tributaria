use reforma_tributaria::json::Json;
use reforma_tributaria::*;

struct Caso {
    nome: String,
    rota: String,
    entrada: String,
}

fn casos() -> Result<Vec<Caso>, String> {
    let raiz = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../vetores");
    let mut lidos = Vec::new();
    for pasta in std::fs::read_dir(raiz)
        .map_err(|e| e.to_string())?
        .flatten()
        .filter(|p| p.file_name() != "base-alterada" && p.file_name() != "regressao")
    {
        for arquivo in std::fs::read_dir(pasta.path()).map_err(|e| e.to_string())?.flatten() {
            let texto = std::fs::read_to_string(arquivo.path()).map_err(|e| e.to_string())?;
            let Json::Lista(lista) = Json::ler(&texto)? else { return Err("vetor invalido".into()) };
            for caso in lista {
                let texto = |nome: &str| match caso.campo(nome) {
                    Some(Json::Texto(t)) => Some(t.clone()),
                    _ => None,
                };
                let entrada = match caso.campo("entrada") {
                    Some(Json::Texto(t)) if t.starts_with(['{', '[']) => t.clone(),
                    Some(v) => v.para_texto(),
                    None => "null".into(),
                };
                let rota = texto("caminho").unwrap_or_else(|| "/api/calculadora/regime-geral".into());
                lidos.push(Caso { nome: texto("nome").unwrap_or_default(), rota, entrada });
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
            let corpo = Json::ler(&resposta.corpo)?;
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
    if std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("Cargo.toml.orig").exists() {
        return Ok(());
    }
    let calculadora = Calculadora::new();
    let mut conferidos = 0;
    for caso in casos()? {
        let original = calculadora.executar(&caso.rota, &caso.entrada);
        match caso.rota.trim_start_matches("/api/calculadora/") {
            "regime-geral" => conferir!(caso, calculadora, original, Operacao, Roc, |c, e| c.calcular(e)),
            "observabilidade/regime-geral" => conferir!(caso, calculadora, original, Operacao, Observacao, |c, e| c.observar(e)),
            "pedagio" => conferir!(caso, calculadora, original, OperacaoPedagio, Pedagio, |c, e| c.calcular_pedagio(e)),
            "base-calculo/base-calculo-unificada" => {
                conferir!(caso, calculadora, original, BaseUnificada, BaseUnificadaCalculada, |c, e| c.calcular_base(e))
            }
            "base-calculo/base-calculo-unificada-nfse" => {
                conferir!(caso, calculadora, original, BaseNfse, BaseNfseCalculada, |c, e| c.calcular_base(e))
            }
            "base-calculo/cbs-ibs-mercadorias" => {
                conferir!(caso, calculadora, original, BaseCbsIbsMercadorias, BaseMercadoriaCalculada, |c, e| c.calcular_base(e))
            }
            "base-calculo/is-mercadorias" => {
                conferir!(caso, calculadora, original, BaseSeletivoMercadorias, BaseMercadoriaCalculada, |c, e| c.calcular_base(e))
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
    Ok(())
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
