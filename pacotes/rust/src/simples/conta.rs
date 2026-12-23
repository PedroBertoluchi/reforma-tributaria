use crate::decimal::Decimal;
use crate::json::Json;
use crate::saida::{aliquota, moeda, objeto};
use crate::tabelas::Linha;

pub(super) struct Compra {
    pub(super) ente: i32,
    pub(super) fator: Decimal,
}

pub(super) struct Insumo<'a> {
    pub(super) regime: Linha<'a>,
    pub(super) receita: Linha<'a>,
    pub(super) base_calculo: &'a Decimal,
    pub(super) seletivo: Option<&'a Decimal>,
    pub(super) p_ibs: Option<Decimal>,
    pub(super) p_cbs: Option<Decimal>,
    pub(super) compra: Option<&'a Compra>,
    pub(super) casas: Option<i64>,
}

#[derive(Default)]
pub(super) struct Tributos {
    v_rbsn: Decimal,
    v_bc: Option<Decimal>,
    ibs: Option<(Decimal, Decimal)>,
    cbs: Option<(Decimal, Decimal)>,
    seletivo: Option<Decimal>,
}

fn receita_bruta(i: &Insumo) -> Decimal {
    if !i.receita.b("inCompoeReceita") {
        return Decimal::default();
    }
    let seletivo = i.seletivo.filter(|_| i.receita.b("inIsCompoeReceita"));
    seletivo.map_or_else(|| i.base_calculo.clone(), |s| i.base_calculo.mais(s)).com_escala(2)
}

fn aliquotas(i: &Insumo) -> (Option<Decimal>, Option<Decimal>) {
    let (mut p_ibs, mut p_cbs) = (i.p_ibs.clone(), i.p_cbs.clone());
    if let Some(compra) = i.compra.filter(|_| p_ibs.is_some() || p_cbs.is_some()) {
        let ibs = p_ibs.unwrap_or_default();
        let cbs = p_cbs.unwrap_or_default();
        if compra.ente == 1 {
            p_ibs = Some(Decimal::default());
            p_cbs = Some(cbs.mais(&ibs));
        } else {
            p_ibs = Some(ibs.mais(&compra.fator.vezes(&cbs)));
            p_cbs = Some(Decimal::um().menos(&compra.fator).vezes(&cbs));
        }
    }
    let arredondar = |a: Decimal| match i.casas {
        Some(casas) => a.com_escala(casas),
        None => a,
    };
    (p_ibs.map(arredondar), p_cbs.map(arredondar))
}

fn repartir(regime: &Linha, valor: Decimal, pendente: bool) -> (Decimal, Decimal) {
    match regime.s(if pendente { "destinoPendenteSuspenso" } else { "destinoDevido" }) {
        "DEVIDO" => (valor, Decimal::default()),
        "PENDENTE_SUSPENSO" => (Decimal::default(), valor),
        _ => (Decimal::default(), Decimal::default()),
    }
}

fn memoria(descricao: &str, v_rbsn: &Decimal, v_bc: &Decimal, percentual: Option<&Decimal>, valor: &(Decimal, Decimal)) -> Json {
    let dinheiro = |v: &Decimal| v.brasileiro(2, 2);
    let percentual = percentual.cloned().unwrap_or_default().brasileiro(2, 4);
    Json::Texto(format!(
        "Receita bruta do Simples Nacional de R$ {} ({descricao}). A base de cálculo utilizada é de R$ {}, com alíquota efetiva de {percentual}%. Valor devido de R$ {} e pendente/suspenso de R$ {}.",
        dinheiro(v_rbsn),
        dinheiro(v_bc),
        dinheiro(&valor.0),
        dinheiro(&valor.1)
    ))
}

fn inicio<'a>(receita: &Linha, v_rbsn: &Decimal) -> Vec<(&'a str, Option<Json>)> {
    vec![
        ("vRBSNitem", Some(moeda(v_rbsn))),
        ("tpRBSN", Some(Json::Num(receita.s("cd").to_string()))),
        ("tpRBSNDescricao", Some(Json::texto(receita.s("descricao")))),
    ]
}

pub(super) fn sem_calculo(i: &Insumo) -> (Json, Tributos) {
    let v_rbsn = receita_bruta(i);
    (objeto(inicio(&i.receita, &v_rbsn)), Tributos { v_rbsn, ..Tributos::default() })
}

pub(super) fn calcular(i: &Insumo) -> (Json, Tributos) {
    let v_rbsn = receita_bruta(i);
    let (p_ibs, p_cbs) = aliquotas(i);
    let fator = i.receita.d("fatorReceita").unwrap_or_default();
    let pendente = i.receita.b("inPendenteSuspenso");
    let proporcional = v_rbsn.vezes(&fator);
    let v_bc = proporcional.com_escala(2);
    let tributo = |p: &Option<Decimal>| {
        p.as_ref().filter(|_| !fator.eh_zero()).map_or_else(Decimal::default, |p| proporcional.vezes(&p.mover(2))).com_escala(2)
    };
    let gera_ibs = i.regime.b("inGeraIbs");
    let ibs = gera_ibs.then(|| repartir(&i.regime, tributo(&p_ibs), pendente));
    let cbs = repartir(&i.regime, tributo(&p_cbs), pendente);
    let seletivo = i.seletivo.cloned();
    let mut total = cbs.0.clone();
    for parcela in ibs.iter().map(|v| &v.0).chain(&seletivo) {
        total = total.mais(parcela);
    }
    let descricao = i.receita.s("descricao");
    let mut campos = inicio(&i.receita, &v_rbsn);
    campos.extend([
        ("vBC", Some(moeda(&v_bc))),
        ("pIBSSN", p_ibs.as_ref().filter(|_| gera_ibs).map(aliquota)),
        ("vIBSSN", ibs.as_ref().map(|v| moeda(&v.0))),
        ("vIBSPendSusp", ibs.as_ref().map(|v| moeda(&v.1))),
        ("pCBSSN", p_cbs.as_ref().map(aliquota)),
        ("vCBSSN", Some(moeda(&cbs.0))),
        ("vCBSPendSusp", Some(moeda(&cbs.1))),
        ("IS", seletivo.as_ref().map(|v| objeto(vec![("valor", Some(moeda(v)))]))),
        ("totalItem", Some(moeda(&total))),
        (
            "memoriaCalculo",
            Some(objeto(vec![
                ("cbs", Some(memoria(descricao, &v_rbsn, &v_bc, p_cbs.as_ref(), &cbs))),
                ("ibs", ibs.as_ref().map(|v| memoria(descricao, &v_rbsn, &v_bc, p_ibs.as_ref(), v))),
            ])),
        ),
    ]);
    (objeto(campos), Tributos { v_rbsn, v_bc: Some(v_bc), ibs, cbs: Some(cbs), seletivo })
}

fn somar<'a>(valores: impl Iterator<Item = &'a Decimal>) -> Option<Decimal> {
    valores.fold(None, |soma: Option<Decimal>, v| Some(soma.map_or_else(|| v.clone(), |s| s.mais(v))))
}

pub(super) fn totalizar(itens: &[Tributos]) -> Option<Json> {
    if itens.is_empty() {
        return None;
    }
    let ibs = somar(itens.iter().filter_map(|t| t.ibs.as_ref().map(|v| &v.0)));
    let cbs = somar(itens.iter().filter_map(|t| t.cbs.as_ref().map(|v| &v.0)));
    let seletivo = somar(itens.iter().filter_map(|t| t.seletivo.as_ref()));
    let total = somar([&ibs, &cbs, &seletivo].into_iter().flatten());
    let em_moeda = |v: Option<Decimal>| v.as_ref().map(moeda);
    Some(objeto(vec![
        ("vRBSNtot", em_moeda(somar(itens.iter().map(|t| &t.v_rbsn)))),
        ("vBC", em_moeda(somar(itens.iter().filter_map(|t| t.v_bc.as_ref())))),
        ("vIBSSNtot", em_moeda(ibs)),
        ("vIBSSNtotPendSusp", em_moeda(somar(itens.iter().filter_map(|t| t.ibs.as_ref().map(|v| &v.1))))),
        ("vCBSSNtot", em_moeda(cbs)),
        ("vCBSSNtotPendSusp", em_moeda(somar(itens.iter().filter_map(|t| t.cbs.as_ref().map(|v| &v.1))))),
        ("totalIs", em_moeda(seletivo)),
        ("totalTributos", em_moeda(total)),
    ]))
}
