use super::enquadramento::{Enquadramento, Enquadramentos};
use super::item::quantidade_tributavel;
use super::parcela::Parcela;
use super::sessao::Contexto;
use crate::decimal::Decimal;
use crate::entrada::ItemLido;
use crate::erro::Resultado;
use crate::json::Json;
use crate::saida::objeto;
use crate::tabelas::ClassificacaoTributaria;
use crate::tributo::PorTributo;

pub(super) fn memoria(
    contexto: &Contexto,
    classificacao: &ClassificacaoTributaria,
    valores: &[(&str, String)],
) -> Resultado<String> {
    let id = classificacao.id.as_str();
    let fundamento = contexto
        .base
        .tabelas
        .fundamentacoes
        .vigente(id, contexto.data)
        .ok_or_else(|| contexto.base.recusa("FundamentacaoClassificacaoNaoEncontrada", &[id, contexto.data]))?;
    let texto = classificacao.memoria_calculo.as_str();
    if texto.trim().is_empty() {
        return Ok("Texto de memória de cálculo não encontrado".into());
    }
    let mut saida = String::new();
    let mut resto = texto;
    while let Some((antes, depois)) = resto.split_once('[') {
        let Some((nome, cauda)) = depois.split_once(']') else { break };
        saida.push_str(antes);
        if nome == "norma" {
            saida.push_str(&fundamento.texto_curto);
        } else {
            saida.push_str(valores.iter().find(|(marcador, _)| *marcador == nome).map_or("", |(_, valor)| valor));
        }
        resto = cauda;
    }
    saida.push_str(resto);
    Ok(saida)
}

pub(super) fn memorias(
    contexto: &Contexto,
    item: &ItemLido,
    enquadramentos: &Enquadramentos,
    parcelas: Option<&PorTributo<Parcela>>,
) -> Resultado<Json> {
    let enquadramento = enquadramentos.desonerado.as_ref().unwrap_or(&enquadramentos.principal);
    let texto = |parcela| memoria_da_parcela(contexto, enquadramento, parcela, item).map(Json::Texto);
    Ok(objeto(vec![
        ("cbs", Some(texto(parcelas.map(|parcelas| &parcelas.cbs))?)),
        ("ibsUF", Some(texto(parcelas.map(|parcelas| &parcelas.ibs_uf))?)),
        ("ibsMun", Some(texto(parcelas.map(|parcelas| &parcelas.ibs_mun))?)),
    ]))
}

fn memoria_da_parcela(
    contexto: &Contexto,
    enquadramento: &Enquadramento,
    parcela: Option<&Parcela>,
    item: &ItemLido,
) -> Resultado<String> {
    let moeda_br = |valor: &Decimal| valor.brasileiro(2, 2);
    let taxa = |valor: Option<&Decimal>| valor.cloned().unwrap_or_default().brasileiro(2, 4);
    let informada = item.base_calculo.clone().unwrap_or_default();
    let diferimento = parcela.and_then(|parcela| parcela.diferimento.as_ref());
    let reducao = parcela.and_then(|parcela| parcela.reducao.as_ref());
    let monofasico = parcela.and_then(|parcela| parcela.monofasia.padrao.as_ref());
    let valores = [
        ("tratamento", enquadramento.tratamento.descricao.clone()),
        ("base_calculo", moeda_br(parcela.map_or(&informada, |parcela| &parcela.base))),
        ("aliquota_ad_valorem", taxa(parcela.map(|parcela| &parcela.aliquota))),
        ("aliquota_ad_rem", taxa(monofasico.map(|monofasico| &monofasico.ad_rem))),
        ("quantidade", quantidade_tributavel(item).texto()),
        ("unidade", item.unidade.clone().unwrap_or_else(|| "UN".into())),
        ("percentual_reducao", taxa(reducao.map(|reducao| &reducao.percentual))),
        ("percentual_diferimento", taxa(diferimento.map(|diferimento| &diferimento.percentual))),
        ("valor_diferimento", moeda_br(&diferimento.map(|diferimento| diferimento.valor.clone()).unwrap_or_default())),
        ("aliquota_desoneracao", taxa(None)),
        ("montante_desoneracao", moeda_br(&Decimal::default())),
    ];
    memoria(contexto, enquadramento.classificacao, &valores)
}
