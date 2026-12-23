mod aliquotas;
mod catalogo;
mod conta;
mod entrada;
mod iss;
mod item;
mod nomenclatura;
mod operacao;

use crate::Resposta;
use crate::erro::ErroDeCalculo;
use crate::json::Json;
use crate::saida::objeto;
use crate::tabelas::Base;
use catalogo::Catalogo;
use entrada::Operacao;
use operacao::{Fonte, Preparo};

pub(crate) const ROTA: &str = "/api/calculadora/observabilidade/simples-nacional";

fn recusa(rota: &str, erros: Vec<Json>) -> Resposta {
    let corpo = Json::Obj(vec![
        ("type".into(), Json::texto("about:blank")),
        ("title".into(), Json::texto("Erros no processamento do cálculo do Simples Nacional")),
        ("status".into(), Json::Num("422".into())),
        ("detail".into(), Json::Texto(format!("O cálculo contém {} erro(s).", erros.len()))),
        ("instance".into(), Json::texto(rota)),
        ("errors".into(), Json::Lista(erros)),
    ]);
    Resposta { status: 422, corpo: corpo.para_texto() }
}

fn montar(entrada: &Operacao, preparo: Preparo) -> Json {
    let Preparo { contexto, fonte, avisos } = preparo;
    let itens = entrada.itens.as_deref().unwrap_or_default();
    let mut processados: Vec<_> = itens.iter().enumerate().map(|(i, item)| item::processar(&contexto, &fonte, item, i)).collect();
    let resolucao = match &fonte {
        Fonte::Linha(linha, _) => Some(objeto(vec![
            ("fatorR", Some(linha.fator_r.map_or(Json::Nulo, Json::Bool))),
            ("indSublimite", Some(Json::Bool(linha.impedimento))),
            ("itens", Some(Json::Lista(processados.iter_mut().filter_map(|p| p.resolucao.take()).collect()))),
            ("avisos", Some(Json::Lista(avisos.into_iter().map(Json::Texto).collect()))),
        ])),
        _ => None,
    };
    processados.sort_by_key(|p| p.numero);
    let mut objetos = Vec::with_capacity(processados.len());
    let mut tributos = Vec::new();
    for p in processados {
        objetos.push(p.objeto);
        tributos.extend(p.tributos);
    }
    let texto = |v: &Option<String>| v.as_deref().map(Json::texto);
    let regime = contexto.vocabulario.is_some().then(|| Json::texto(contexto.regime.s("cd")));
    let oper = objeto(vec![
        ("data", texto(&entrada.data)),
        ("tpDoc", texto(&entrada.tp_doc)),
        ("CRT", texto(&entrada.crt)),
        ("tpRegimeIBSCBS", texto(&entrada.tp_regime)),
        ("opSimpNac", texto(&entrada.op_simp_nac).filter(|_| regime.is_some())),
        ("regApIBSCBSSN", texto(&entrada.reg_ap_ibs_cbs).filter(|_| regime.is_some())),
        ("regApTribSN", texto(&entrada.reg_ap_trib).filter(|_| regime.is_some())),
        ("tpEnteGov", texto(&entrada.tp_ente_gov)),
        ("regimeApuracao", regime),
    ]);
    objeto(vec![
        ("oper", Some(oper)),
        ("resolucaoAliquotas", resolucao),
        ("objetos", Some(Json::Lista(objetos))),
        ("total", conta::totalizar(&tributos)),
    ])
}

pub(crate) fn falha(rota: &str, erro: &ErroDeCalculo) -> Resposta {
    let leitura = erro.status == 400;
    let tipo = if leitura { "mensagem-incompreensivel" } else { erro.caminho.as_str() };
    let titulo = if leitura { "Mensagem incompreensível" } else { erro.titulo.as_str() };
    let corpo = Json::Obj(vec![
        ("type".into(), Json::Texto(format!("http://localhost/errors/{tipo}"))),
        ("title".into(), Json::texto(titulo)),
        ("status".into(), Json::Num(erro.status.to_string())),
        ("detail".into(), Json::texto(&erro.mensagem)),
        ("instance".into(), Json::texto(rota)),
    ]);
    Resposta { status: erro.status, corpo: corpo.para_texto() }
}

pub(crate) fn calcular(nucleo: &Base, rota: &str, corpo: &str) -> Result<Resposta, ErroDeCalculo> {
    let assistido = rota == ROTA;
    let entrada = Operacao::de_json(corpo, assistido)?;
    let catalogo = Catalogo::embutido()?;
    let preparo =
        if assistido { operacao::assistido(nucleo, catalogo, &entrada) } else { operacao::nao_assistido(nucleo, catalogo, &entrada) };
    Ok(match preparo {
        Ok(_) if entrada.itens.iter().flatten().any(|i| i.nulo) => {
            return Err(ErroDeCalculo::interno(
                "Cannot invoke \"br.gov.serpro.rtc.api.simplesnacional.model.input.ItemSimplesInput.numero()\" because \"item\" is null",
            ));
        }
        Ok(preparo) => Resposta { status: 200, corpo: montar(&entrada, preparo).para_texto() },
        Err(erros) => recusa(rota, erros),
    })
}
