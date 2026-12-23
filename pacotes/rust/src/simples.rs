mod aliquotas;
mod atividade;
mod campos;
mod catalogo;
mod classificacao;
mod coletor;
mod conta;
mod entrada;
mod escolha;
mod iss;
mod item;
mod nomenclatura;
mod operacao;
mod regime;
mod resolucao;
mod validacao;

use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;
use crate::saida::objeto;
use crate::tabelas::Base;
use crate::{Apuracao, Servico, Violacao};
use catalogo::Catalogo;
use entrada::{ItemLido, OperacaoLida};
use item::Processado;
use operacao::{Contexto, Fonte, Preparo};

pub(crate) const ROTA: &str = "/api/calculadora/observabilidade/simples-nacional";
pub(crate) const SUFIXO_NAO_ASSISTIDO: &str = "/nao-assistido";
const TITULO_DA_RECUSA: &str = "Erros no processamento do cálculo do Simples Nacional";

pub(crate) fn servico(sufixo: &str) -> Option<Servico> {
    match sufixo {
        "" => Some(Servico {
            ler: |corpo| entrada::raiz(corpo, Apuracao::Assistida),
            calcular: |nucleo, raiz| calcular(nucleo, raiz, Apuracao::Assistida),
        }),
        SUFIXO_NAO_ASSISTIDO => Some(Servico {
            ler: |corpo| entrada::raiz(corpo, Apuracao::NaoAssistida),
            calcular: |nucleo, raiz| calcular(nucleo, raiz, Apuracao::NaoAssistida),
        }),
        _ => None,
    }
}

pub(crate) fn atende(rota: &str) -> bool {
    rota.strip_prefix(ROTA).and_then(servico).is_some()
}

fn resolucao_das_aliquotas(fonte: &Fonte, processados: &mut [Processado], avisos: Vec<String>) -> Option<Json> {
    let Fonte::Linha(linha) = fonte else { return None };
    let itens = processados.iter_mut().filter_map(|processado| processado.resolucao.take()).collect();
    Some(objeto(vec![
        ("fatorR", Some(linha.aliquotas.fator_r.map_or(Json::Nulo, Json::Bool))),
        ("indSublimite", Some(Json::Bool(linha.aliquotas.impedimento))),
        ("itens", Some(Json::Lista(itens))),
        ("avisos", Some(Json::Lista(avisos.into_iter().map(Json::Texto).collect()))),
    ]))
}

fn operacao_recebida(operacao: &OperacaoLida, contexto: &Contexto) -> Json {
    let texto = |campo: &Option<String>| campo.as_deref().map(Json::texto);
    let regime = contexto.vocabulario.is_some().then(|| Json::texto(&contexto.regime.cd));
    objeto(vec![
        ("data", texto(&operacao.data)),
        ("tpDoc", texto(&operacao.tp_doc)),
        ("CRT", texto(&operacao.crt)),
        ("tpRegimeIBSCBS", texto(&operacao.tp_regime)),
        ("opSimpNac", texto(&operacao.op_simp_nac).filter(|_| regime.is_some())),
        ("regApIBSCBSSN", texto(&operacao.reg_ap_ibs_cbs).filter(|_| regime.is_some())),
        ("regApTribSN", texto(&operacao.reg_ap_trib).filter(|_| regime.is_some())),
        ("tpEnteGov", texto(&operacao.tp_ente_gov)),
        ("regimeApuracao", regime),
    ])
}

fn montar(operacao: &OperacaoLida, itens: &[&ItemLido], preparo: Preparo) -> Json {
    let Preparo { contexto, fonte, avisos } = preparo;
    let mut processados: Vec<Processado> =
        itens.iter().enumerate().map(|(indice, item)| item::processar(&contexto, &fonte, item, indice)).collect();
    let resolucao = resolucao_das_aliquotas(&fonte, &mut processados, avisos);
    processados.sort_by_key(|processado| processado.numero);
    let mut objetos = Vec::with_capacity(processados.len());
    let mut tributos = Vec::new();
    for processado in processados {
        objetos.push(processado.objeto);
        tributos.extend(processado.tributos);
    }
    objeto(vec![
        ("oper", Some(operacao_recebida(operacao, &contexto))),
        ("resolucaoAliquotas", resolucao),
        ("objetos", Some(Json::Lista(objetos))),
        ("total", conta::totalizar(&tributos)),
    ])
}

fn calcular(nucleo: &Base, raiz: &Json, apuracao: Apuracao) -> Resultado<Json> {
    let operacao = OperacaoLida::ler(raiz, apuracao).map_err(ErroDeCalculo::incompreensivel)?;
    let catalogo = Catalogo::embutido()?;
    let preparo = match apuracao {
        Apuracao::Assistida => operacao::assistido(nucleo, catalogo, &operacao),
        Apuracao::NaoAssistida => operacao::nao_assistido(nucleo, catalogo, &operacao),
    };
    let recusa = |erros: Vec<Violacao>| ErroDeCalculo::recusa_de_itens(TITULO_DA_RECUSA, erros);
    let preparo = preparo.map_err(recusa)?;
    let itens: Option<Vec<&ItemLido>> = operacao.itens.iter().flatten().map(Option::as_ref).collect();
    let Some(itens) = itens else {
        return Err(ErroDeCalculo::interno(
            "Cannot invoke \"br.gov.serpro.rtc.api.simplesnacional.model.input.ItemSimplesInput.numero()\" \
             because \"item\" is null",
        ));
    };
    Ok(montar(&operacao, &itens, preparo))
}
