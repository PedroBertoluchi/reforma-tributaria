use super::arredondamento::{de_percentual, em_centavos};
use super::enquadramento_seletivo::SeletivoEnquadrado;
use super::formula::Variaveis;
use super::memoria::memoria;
use super::sessao::Contexto;
use crate::decimal::Decimal;
use crate::entrada::SeletivoLido;
use crate::erro::Resultado;
use crate::json::Json;
use crate::saida::{aliquota, moeda, objeto, quantidade};

pub(super) struct SeletivoApurado {
    pub(super) valor: Decimal,
    pub(super) grupo: Json,
}

struct ImpostoSeletivo {
    base: Decimal,
    valor: Decimal,
    ad_valorem: Option<Decimal>,
    ad_rem: Option<Decimal>,
}

pub(super) fn apurar(
    contexto: &Contexto,
    informado: &SeletivoLido,
    enquadrado: &SeletivoEnquadrado,
) -> Resultado<SeletivoApurado> {
    let imposto = calcular_imposto(informado, enquadrado)?;
    let memoria = memoria_do_seletivo(contexto, informado, enquadrado, &imposto)?;
    let grupo = grupo_do_seletivo(informado, &imposto, memoria);
    Ok(SeletivoApurado { valor: imposto.valor, grupo })
}

fn calcular_imposto(informado: &SeletivoLido, enquadrado: &SeletivoEnquadrado) -> Resultado<ImpostoSeletivo> {
    let tratamento = &enquadrado.enquadramento.tratamento;
    let ad_valorem = enquadrado.aliquota.ad_valorem.as_ref().map(|percentual| percentual.com_escala(4));
    let ad_rem = enquadrado.aliquota.ad_rem.as_ref().map(|ad_rem| ad_rem.com_escala(4));
    let mut variaveis = Variaveis::from([
        ("quantidade", informado.quantidade.clone().unwrap_or_default()),
        ("baseCalculoInformada", informado.base_calculo.clone().unwrap_or_default()),
        ("impostoSeletivoInformado", informado.imposto_informado.clone().unwrap_or_default()),
        ("impostoSeletivoCalculado", Decimal::default()),
        ("aliquotaAdValorem", ad_valorem.as_ref().map(de_percentual).unwrap_or_default()),
        ("aliquotaAdRem", ad_rem.clone().unwrap_or_default()),
    ]);
    let base = em_centavos(&variaveis.avaliar(&tratamento.base_calculo)?);
    variaveis.definir("baseCalculo", base.clone());
    let calculado = em_centavos(&variaveis.avaliar(&tratamento.tributo_calculado)?);
    variaveis.definir("tributoCalculado", calculado);
    let valor = match tratamento.tributo_devido.as_str() {
        "" => Decimal::default(),
        formula => em_centavos(&variaveis.avaliar(formula)?),
    };
    Ok(ImpostoSeletivo { base, valor, ad_valorem, ad_rem })
}

fn memoria_do_seletivo(
    contexto: &Contexto,
    informado: &SeletivoLido,
    enquadrado: &SeletivoEnquadrado,
    imposto: &ImpostoSeletivo,
) -> Resultado<String> {
    let enquadramento = &enquadrado.enquadramento;
    let taxa = |aliquota: &Option<Decimal>| aliquota.clone().unwrap_or_default().brasileiro(2, 4);
    let valores = [
        ("tratamento", enquadramento.tratamento.descricao.clone()),
        ("base_calculo", imposto.base.brasileiro(2, 2)),
        ("aliquota_ad_valorem", taxa(&imposto.ad_valorem)),
        ("aliquota_ad_rem", taxa(&imposto.ad_rem)),
        ("quantidade", informado.quantidade.as_ref().map(Decimal::texto).unwrap_or_default()),
        ("unidade", informado.unidade.clone().unwrap_or_default()),
    ];
    memoria(contexto, enquadramento.classificacao, &valores)
}

fn grupo_do_seletivo(informado: &SeletivoLido, imposto: &ImpostoSeletivo, memoria: String) -> Json {
    objeto(vec![
        ("CSTIS", Some(Json::texto(&informado.selecao.cst))),
        ("cClassTribIS", Some(Json::texto(&informado.selecao.classificacao))),
        ("vBCIS", Some(moeda(&imposto.base))),
        ("pIS", imposto.ad_valorem.as_ref().map(aliquota)),
        ("pISEspec", imposto.ad_rem.as_ref().map(aliquota)),
        ("adRemIS", imposto.ad_rem.as_ref().map(aliquota)),
        ("uTrib", informado.unidade.as_deref().map(Json::texto)),
        ("qTrib", informado.quantidade.as_ref().map(quantidade)),
        ("vIS", Some(moeda(&imposto.valor))),
        ("memoriaCalculo", Some(Json::Texto(memoria))),
    ])
}
