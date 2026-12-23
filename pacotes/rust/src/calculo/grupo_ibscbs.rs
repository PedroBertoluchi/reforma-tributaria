use super::compra::{aplicar_compra, compra_efetiva};
use super::parcela::{AliquotaValor, Parcela};
use super::sessao::Contexto;
use super::totais::Totais;
use crate::entrada::{ItemLido, SelecaoLida};
use crate::erro::Resultado;
use crate::json::Json;
use crate::saida::{aliquota, moeda, objeto};
use crate::tributo::PorTributo;

pub(super) fn grupo_ibscbs(
    contexto: &Contexto,
    item: &ItemLido,
    mut parcelas: PorTributo<Parcela>,
    totais: &mut Totais,
) -> Resultado<Json> {
    let base_de_calculo = parcelas.cbs.base.clone();
    let efetiva = compra_efetiva(contexto, &parcelas, &base_de_calculo)?;
    if let Some(efetiva) = &efetiva {
        aplicar_compra(&mut parcelas, efetiva, &base_de_calculo);
    }
    let regular = item.regular.as_ref().and_then(|informada| tributacao_regular_json(informada, &parcelas));
    let compra = efetiva.map(|_| compra_json(&parcelas, regular.is_some()));
    let valor_ibs = parcelas.ibs_uf.devido.mais(&parcelas.ibs_mun.devido);
    totais.somar_parcelas(&base_de_calculo, &valor_ibs, &parcelas);
    Ok(objeto(vec![
        ("vBC", Some(moeda(&base_de_calculo))),
        ("gIBSUF", Some(grupo_do_tributo(&parcelas.ibs_uf, "pIBSUF", "vIBSUF"))),
        ("gIBSMun", Some(grupo_do_tributo(&parcelas.ibs_mun, "pIBSMun", "vIBSMun"))),
        ("vIBS", Some(moeda(&valor_ibs))),
        ("gCBS", Some(grupo_do_tributo(&parcelas.cbs, "pCBS", "vCBS"))),
        ("gTribRegular", regular),
        ("gTribCompraGov", compra),
    ]))
}

fn grupo_do_tributo(parcela: &Parcela, nome_aliquota: &str, nome_valor: &str) -> Json {
    let diferimento = parcela.diferimento.as_ref().map(|diferimento| {
        objeto(vec![("pDif", Some(aliquota(&diferimento.percentual))), ("vDif", Some(moeda(&diferimento.valor)))])
    });
    let reducao = parcela.reducao.as_ref().map(|reducao| {
        objeto(vec![("pRedAliq", Some(aliquota(&reducao.percentual))), ("pAliqEfet", Some(aliquota(&reducao.efetiva)))])
    });
    objeto(vec![
        (nome_aliquota, Some(aliquota(&parcela.aliquota))),
        ("gDif", diferimento),
        ("gRed", reducao),
        (nome_valor, Some(moeda(&parcela.devido))),
    ])
}

fn tributacao_regular_json(informada: &SelecaoLida, parcelas: &PorTributo<Parcela>) -> Option<Json> {
    let [Some(cbs), Some(ibs_uf), Some(ibs_mun)] = parcelas.todos().map(|parcela| parcela.regular.as_ref()) else {
        return None;
    };
    Some(objeto(vec![
        ("CSTReg", Some(Json::texto(&informada.cst))),
        ("cClassTribReg", Some(Json::texto(&informada.classificacao))),
        ("pAliqEfetRegIBSUF", Some(aliquota(&ibs_uf.aliquota))),
        ("vTribRegIBSUF", Some(moeda(&ibs_uf.valor))),
        ("pAliqEfetRegIBSMun", Some(aliquota(&ibs_mun.aliquota))),
        ("vTribRegIBSMun", Some(moeda(&ibs_mun.valor))),
        ("pAliqEfetRegCBS", Some(aliquota(&cbs.aliquota))),
        ("vTribRegCBS", Some(moeda(&cbs.valor))),
    ]))
}

fn compra_json(parcelas: &PorTributo<Parcela>, com_tributacao_regular: bool) -> Json {
    let [cbs, ibs_uf, ibs_mun] = parcelas.todos().map(|parcela| {
        if com_tributacao_regular { AliquotaValor::default() } else { parcela.compra.clone().unwrap_or_default() }
    });
    objeto(vec![
        ("pAliqIBSUF", Some(aliquota(&ibs_uf.aliquota))),
        ("vTribIBSUF", Some(moeda(&ibs_uf.valor))),
        ("pAliqIBSMun", Some(aliquota(&ibs_mun.aliquota))),
        ("vTribIBSMun", Some(moeda(&ibs_mun.valor))),
        ("pAliqCBS", Some(aliquota(&cbs.aliquota))),
        ("vTribCBS", Some(moeda(&cbs.valor))),
    ])
}
