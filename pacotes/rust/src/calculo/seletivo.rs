use super::*;

pub(super) struct ImpostoSeletivo {
    pub(super) base: Decimal,
    pub(super) valor: Decimal,
    pub(super) ad_valorem: Option<Decimal>,
    pub(super) ad_rem: Option<Decimal>,
    pub(super) quantidade: Option<Decimal>,
}

pub(super) fn seletivo(item: &Seletivo, t: &Linha, taxa: &AliquotaSeletivo) -> R<ImpostoSeletivo> {
    let ad_valorem = taxa.ad_valorem.as_ref().map(|a| fracao(&a.com_escala(4)));
    let ad_rem = taxa.ad_rem.as_ref().map(|a| a.com_escala(4));
    let n = zero();
    let q = item.quantidade.clone().unwrap_or_default();
    let informada = item.base_calculo.clone().unwrap_or_default();
    let informado = item.imposto_informado.clone().unwrap_or_default();
    let av = ad_valorem.clone().unwrap_or_default();
    let ar = ad_rem.clone().unwrap_or_default();
    let mut v: Vec<(&str, &Decimal)> = vec![
        ("quantidade", &q),
        ("baseCalculoInformada", &informada),
        ("impostoSeletivoInformado", &informado),
        ("impostoSeletivoCalculado", &n),
        ("aliquotaAdValorem", &av),
        ("aliquotaAdRem", &ar),
    ];
    let base = fiscal(&expressao(t.s("baseCalculo"), &v)?);
    v.push(("baseCalculo", &base));
    let calculado = fiscal(&expressao(t.s("tributoCalculado"), &v)?);
    v.push(("tributoCalculado", &calculado));
    let valor = match t.s("tributoDevido") {
        "" => zero(),
        e => fiscal(&expressao(e, &v)?),
    };
    Ok(ImpostoSeletivo { base: base.clone(), valor, ad_valorem, ad_rem, quantidade: item.quantidade.clone() })
}
