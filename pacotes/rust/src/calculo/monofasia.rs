use super::aliquota_nominal::PERCENTUAL_DE_BIOCOMBUSTIVEL;
use super::arredondamento::{de_percentual, para_percentual};
use super::parcela::{AliquotasCalculadas, Apurado, Diferimento, Parcela};
use super::totais::{Totais, ValoresMonofasicos};
use crate::decimal::Decimal;
use crate::erro::{DIVISAO_INDEFINIDA, ErroDeCalculo, Resultado};
use crate::json::Json;
use crate::saida::{aliquota, moeda, objeto, quantidade};
use crate::tabelas::ClassificacaoTributaria;
use crate::tributo::PorTributo;

#[derive(Clone, Default)]
pub(super) struct Monofasico {
    quantidade: Decimal,
    pub(super) ad_rem: Decimal,
    valor: Decimal,
}

pub(super) struct Monofasia {
    pub(super) padrao: Option<Monofasico>,
    retencao: Option<Monofasico>,
    retido: Option<Monofasico>,
    diferido: Option<Diferimento>,
}

struct NomesDaEtapa {
    quantidade: &'static str,
    ad_rem_ibs: &'static str,
    valor_ibs: &'static str,
    ad_rem_cbs: &'static str,
    valor_cbs: &'static str,
    ad_rem_cbs_antes_do_valor_ibs: bool,
}

const PADRAO: NomesDaEtapa = NomesDaEtapa {
    quantidade: "qBCMono",
    ad_rem_ibs: "adRemIBS",
    valor_ibs: "vIBSMono",
    ad_rem_cbs: "adRemCBS",
    valor_cbs: "vCBSMono",
    ad_rem_cbs_antes_do_valor_ibs: true,
};

const RETENCAO: NomesDaEtapa = NomesDaEtapa {
    quantidade: "qBCMonoReten",
    ad_rem_ibs: "adRemIBSReten",
    valor_ibs: "vIBSMonoReten",
    ad_rem_cbs: "adRemCBSReten",
    valor_cbs: "vCBSMonoReten",
    ad_rem_cbs_antes_do_valor_ibs: false,
};

const RETIDO: NomesDaEtapa = NomesDaEtapa {
    quantidade: "qBCMonoRet",
    ad_rem_ibs: "adRemIBSRet",
    valor_ibs: "vIBSMonoRet",
    ad_rem_cbs: "adRemCBSRet",
    valor_cbs: "vCBSMonoRet",
    ad_rem_cbs_antes_do_valor_ibs: false,
};

struct GrupoDaEtapa {
    json: Json,
    valores: ValoresMonofasicos,
}

pub(super) fn da_parcela(
    classificacao: &ClassificacaoTributaria,
    quantidade: &Decimal,
    variacao_em_pontos: &Decimal,
    aliquotas: &AliquotasCalculadas,
    apurado: &Apurado,
) -> Resultado<Monofasia> {
    let nominal = aliquotas.nominal.clone().unwrap_or_default().com_escala(4);
    let efetiva = aliquotas.efetiva.clone().unwrap_or_default().com_escala(4);
    let retido_anteriormente = classificacao.g_mono_ret;
    let padrao = classificacao.g_mono_padrao.then(|| {
        let (quantidade, ad_rem) = if retido_anteriormente {
            (de_percentual(&quantidade.vezes(variacao_em_pontos)), efetiva.clone())
        } else {
            (quantidade.clone(), nominal.clone())
        };
        Monofasico { quantidade, ad_rem, valor: apurado.calculado.clone() }
    });
    let retencao = classificacao.g_mono_reten.then(|| quantidade_retida(quantidade)).transpose()?;
    let retencao = retencao.map(|quantidade| Monofasico { quantidade, ad_rem: efetiva, valor: apurado.devido.clone() });
    let retido = retido_anteriormente.then(|| Monofasico {
        quantidade: quantidade.clone(),
        ad_rem: nominal,
        valor: apurado.devido.clone(),
    });
    let diferido = classificacao.g_mono_dif.then(|| diferimento_monofasico(apurado)).transpose()?;
    Ok(Monofasia { padrao, retencao, retido, diferido })
}

fn quantidade_retida(quantidade: &Decimal) -> Resultado<Decimal> {
    let biocombustivel = Decimal::inteiro(PERCENTUAL_DE_BIOCOMBUSTIVEL);
    let proporcao = biocombustivel.dividir(&Decimal::inteiro(100).menos(&biocombustivel));
    let proporcao = proporcao.ok_or_else(|| ErroDeCalculo::interno(DIVISAO_INDEFINIDA))?;
    Ok(quantidade.vezes(&proporcao))
}

fn diferimento_monofasico(apurado: &Apurado) -> Resultado<Diferimento> {
    let valor = apurado.calculado.menos(&apurado.devido);
    let fracao = valor.dividir(&apurado.calculado).ok_or_else(|| ErroDeCalculo::interno(DIVISAO_INDEFINIDA))?;
    Ok(Diferimento { percentual: para_percentual(&fracao).com_escala(4), valor })
}

pub(super) fn grupo(parcelas: &PorTributo<Parcela>, totais: &mut Totais) -> Option<Json> {
    let (cbs, ibs) = (&parcelas.cbs.monofasia, &parcelas.ibs_uf.monofasia);
    let padrao = etapa(&PADRAO, ibs.padrao.as_ref(), cbs.padrao.as_ref());
    let retencao = etapa(&RETENCAO, ibs.retencao.as_ref(), cbs.retencao.as_ref());
    let retido = etapa(&RETIDO, ibs.retido.as_ref(), cbs.retido.as_ref());
    let diferido = etapa_do_diferimento(ibs.diferido.as_ref(), cbs.diferido.as_ref());
    if padrao.is_none() && retencao.is_none() && retido.is_none() && diferido.is_none() {
        return None;
    }
    let valores = |etapa: &Option<GrupoDaEtapa>| etapa.as_ref().map(|etapa| etapa.valores.clone()).unwrap_or_default();
    let (do_padrao, da_retencao) = (valores(&padrao), valores(&retencao));
    totais.monofasia.padrao = totais.monofasia.padrao.mais(&do_padrao);
    totais.monofasia.retencao = totais.monofasia.retencao.mais(&da_retencao);
    totais.monofasia.retido = totais.monofasia.retido.mais(&valores(&retido));
    let total_do_item = do_padrao.mais(&da_retencao).menos(&valores(&diferido));
    Some(objeto(vec![
        ("gMonoPadrao", padrao.map(|etapa| etapa.json)),
        ("gMonoReten", retencao.map(|etapa| etapa.json)),
        ("gMonoRet", retido.map(|etapa| etapa.json)),
        ("gMonoDif", diferido.map(|etapa| etapa.json)),
        ("vTotIBSMonoItem", Some(moeda(&total_do_item.ibs))),
        ("vTotCBSMonoItem", Some(moeda(&total_do_item.cbs))),
    ]))
}

fn etapa(nomes: &NomesDaEtapa, ibs: Option<&Monofasico>, cbs: Option<&Monofasico>) -> Option<GrupoDaEtapa> {
    let base_da_quantidade = ibs.or(cbs)?;
    let (ibs_apurado, cbs_apurada) = (ibs.cloned().unwrap_or_default(), cbs.cloned().unwrap_or_default());
    let mut campos = vec![
        (nomes.quantidade, Some(quantidade(&base_da_quantidade.quantidade))),
        (nomes.ad_rem_ibs, Some(aliquota(&ibs_apurado.ad_rem))),
    ];
    let valor_ibs = (nomes.valor_ibs, Some(moeda(&ibs_apurado.valor)));
    let ad_rem_cbs = (nomes.ad_rem_cbs, Some(aliquota(&cbs_apurada.ad_rem)));
    if nomes.ad_rem_cbs_antes_do_valor_ibs {
        campos.extend([ad_rem_cbs, valor_ibs]);
    } else {
        campos.extend([valor_ibs, ad_rem_cbs]);
    }
    campos.push((nomes.valor_cbs, Some(moeda(&cbs_apurada.valor))));
    let valores = ValoresMonofasicos { ibs: ibs_apurado.valor, cbs: cbs_apurada.valor };
    Some(GrupoDaEtapa { json: objeto(campos), valores })
}

fn etapa_do_diferimento(ibs: Option<&Diferimento>, cbs: Option<&Diferimento>) -> Option<GrupoDaEtapa> {
    ibs.or(cbs)?;
    let (ibs, cbs) = (ibs.cloned().unwrap_or_default(), cbs.cloned().unwrap_or_default());
    let json = objeto(vec![
        ("pDifIBS", Some(aliquota(&ibs.percentual))),
        ("vIBSMonoDif", Some(moeda(&ibs.valor))),
        ("pDifCBS", Some(aliquota(&cbs.percentual))),
        ("vCBSMonoDif", Some(moeda(&cbs.valor))),
    ]);
    Some(GrupoDaEtapa { json, valores: ValoresMonofasicos { ibs: ibs.valor, cbs: cbs.valor } })
}
