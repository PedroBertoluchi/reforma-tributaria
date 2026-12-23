use super::aliquotas::ParDeAliquotas;
use crate::decimal::Decimal;
use crate::json::Json;
use crate::localidade::UNIAO;
use crate::saida::{aliquota, moeda, objeto};
use crate::tabelas::{RegimeDeApuracao, TipoDeReceita};

pub(super) struct Compra {
    pub(super) ente: i32,
    pub(super) fator: Decimal,
}

pub(super) struct Insumo<'a> {
    pub(super) regime: &'a RegimeDeApuracao,
    pub(super) receita: &'a TipoDeReceita,
    pub(super) base_calculo: &'a Decimal,
    pub(super) seletivo: Option<&'a Decimal>,
    pub(super) aliquotas: ParDeAliquotas,
    pub(super) compra: Option<&'a Compra>,
    pub(super) casas: Option<i64>,
}

struct Recolhimento {
    devido: Decimal,
    pendente: Decimal,
}

struct Apuracao {
    base_de_calculo: Decimal,
    ibs: Option<Recolhimento>,
    cbs: Recolhimento,
    seletivo: Option<Decimal>,
}

#[derive(Default)]
pub(super) struct Tributos {
    receita_bruta: Decimal,
    apuracao: Option<Apuracao>,
}

pub(super) struct Calculo {
    pub(super) trib_calc: Json,
    pub(super) tributos: Tributos,
}

fn receita_bruta(insumo: &Insumo) -> Decimal {
    if !insumo.receita.in_compoe_receita {
        return Decimal::default();
    }
    let seletivo = insumo.seletivo.filter(|_| insumo.receita.in_is_compoe_receita);
    seletivo.map_or_else(|| insumo.base_calculo.clone(), |seletivo| insumo.base_calculo.mais(seletivo)).com_escala(2)
}

fn repassar_compra_governamental(aliquotas: ParDeAliquotas, compra: &Compra) -> ParDeAliquotas {
    let ibs = aliquotas.p_ibs.unwrap_or_default();
    let cbs = aliquotas.p_cbs.unwrap_or_default();
    if compra.ente == i32::from(UNIAO) {
        return ParDeAliquotas { p_ibs: Some(Decimal::default()), p_cbs: Some(cbs.mais(&ibs)) };
    }
    ParDeAliquotas {
        p_ibs: Some(ibs.mais(&compra.fator.vezes(&cbs))),
        p_cbs: Some(Decimal::um().menos(&compra.fator).vezes(&cbs)),
    }
}

fn aliquotas_aplicadas(insumo: &Insumo) -> ParDeAliquotas {
    let informadas = insumo.aliquotas.clone();
    let alguma = informadas.p_ibs.is_some() || informadas.p_cbs.is_some();
    let ParDeAliquotas { p_cbs, p_ibs } = match insumo.compra.filter(|_| alguma) {
        Some(compra) => repassar_compra_governamental(informadas, compra),
        None => informadas,
    };
    let arredondar = |aliquota: Decimal| match insumo.casas {
        Some(casas) => aliquota.com_escala(casas),
        None => aliquota,
    };
    ParDeAliquotas { p_cbs: p_cbs.map(arredondar), p_ibs: p_ibs.map(arredondar) }
}

fn repartir(regime: &RegimeDeApuracao, valor: Decimal, pendente_suspenso: bool) -> Recolhimento {
    let destino = if pendente_suspenso { &regime.destino_pendente_suspenso } else { &regime.destino_devido };
    let (devido, pendente) = match destino.as_deref() {
        Some("DEVIDO") => (valor, Decimal::default()),
        Some("PENDENTE_SUSPENSO") => (Decimal::default(), valor),
        _ => (Decimal::default(), Decimal::default()),
    };
    Recolhimento { devido, pendente }
}

fn apurar(insumo: &Insumo, receita_bruta: &Decimal, aliquotas: &ParDeAliquotas) -> Apuracao {
    let fator = &insumo.receita.fator_receita;
    let proporcional = receita_bruta.vezes(fator);
    let pendente_suspenso = insumo.receita.in_pendente_suspenso;
    let recolher = |percentual: &Option<Decimal>| {
        let valor = percentual
            .as_ref()
            .filter(|_| !fator.eh_zero())
            .map_or_else(Decimal::default, |percentual| proporcional.vezes(&percentual.mover(2)))
            .com_escala(2);
        repartir(insumo.regime, valor, pendente_suspenso)
    };
    Apuracao {
        base_de_calculo: proporcional.com_escala(2),
        ibs: insumo.regime.gera_ibs().then(|| recolher(&aliquotas.p_ibs)),
        cbs: recolher(&aliquotas.p_cbs),
        seletivo: insumo.seletivo.cloned(),
    }
}

fn memoria(
    descricao: &str,
    receita_bruta: &Decimal,
    base_de_calculo: &Decimal,
    percentual: Option<&Decimal>,
    recolhimento: &Recolhimento,
) -> Json {
    let dinheiro = |valor: &Decimal| valor.brasileiro(2, 2);
    let percentual = percentual.cloned().unwrap_or_default().brasileiro(2, 4);
    Json::Texto(format!(
        "Receita bruta do Simples Nacional de R$ {} ({descricao}). A base de cálculo utilizada é de R$ {}, com \
         alíquota efetiva de {percentual}%. Valor devido de R$ {} e pendente/suspenso de R$ {}.",
        dinheiro(receita_bruta),
        dinheiro(base_de_calculo),
        dinheiro(&recolhimento.devido),
        dinheiro(&recolhimento.pendente)
    ))
}

fn memorias(receita: &TipoDeReceita, receita_bruta: &Decimal, apuracao: &Apuracao, aliquotas: &ParDeAliquotas) -> Json {
    let descrever = |percentual: &Option<Decimal>, recolhimento: &Recolhimento| {
        memoria(&receita.descricao, receita_bruta, &apuracao.base_de_calculo, percentual.as_ref(), recolhimento)
    };
    objeto(vec![
        ("cbs", Some(descrever(&aliquotas.p_cbs, &apuracao.cbs))),
        ("ibs", apuracao.ibs.as_ref().map(|ibs| descrever(&aliquotas.p_ibs, ibs))),
    ])
}

fn campos_da_receita(receita: &TipoDeReceita, receita_bruta: &Decimal) -> Vec<(&'static str, Option<Json>)> {
    vec![
        ("vRBSNitem", Some(moeda(receita_bruta))),
        ("tpRBSN", Some(Json::Num(receita.cd.clone()))),
        ("tpRBSNDescricao", Some(Json::texto(&receita.descricao))),
    ]
}

fn total_do_item(apuracao: &Apuracao) -> Decimal {
    let parcelas = apuracao.ibs.iter().map(|ibs| &ibs.devido).chain(&apuracao.seletivo);
    parcelas.fold(apuracao.cbs.devido.clone(), |total, parcela| total.mais(parcela))
}

fn demonstrar(insumo: &Insumo, receita_bruta: &Decimal, apuracao: &Apuracao, aliquotas: &ParDeAliquotas) -> Json {
    let Apuracao { base_de_calculo, ibs, cbs, seletivo } = apuracao;
    let mut campos = campos_da_receita(insumo.receita, receita_bruta);
    campos.extend([
        ("vBC", Some(moeda(base_de_calculo))),
        ("pIBSSN", aliquotas.p_ibs.as_ref().filter(|_| ibs.is_some()).map(aliquota)),
        ("vIBSSN", ibs.as_ref().map(|ibs| moeda(&ibs.devido))),
        ("vIBSPendSusp", ibs.as_ref().map(|ibs| moeda(&ibs.pendente))),
        ("pCBSSN", aliquotas.p_cbs.as_ref().map(aliquota)),
        ("vCBSSN", Some(moeda(&cbs.devido))),
        ("vCBSPendSusp", Some(moeda(&cbs.pendente))),
        ("IS", seletivo.as_ref().map(|valor| objeto(vec![("valor", Some(moeda(valor)))]))),
        ("totalItem", Some(moeda(&total_do_item(apuracao)))),
        ("memoriaCalculo", Some(memorias(insumo.receita, receita_bruta, apuracao, aliquotas))),
    ]);
    objeto(campos)
}

pub(super) fn sem_calculo(insumo: &Insumo) -> Calculo {
    let receita_bruta = receita_bruta(insumo);
    let trib_calc = objeto(campos_da_receita(insumo.receita, &receita_bruta));
    Calculo { trib_calc, tributos: Tributos { receita_bruta, apuracao: None } }
}

pub(super) fn calcular(insumo: &Insumo) -> Calculo {
    let receita_bruta = receita_bruta(insumo);
    let aliquotas = aliquotas_aplicadas(insumo);
    let apuracao = apurar(insumo, &receita_bruta, &aliquotas);
    let trib_calc = demonstrar(insumo, &receita_bruta, &apuracao, &aliquotas);
    Calculo { trib_calc, tributos: Tributos { receita_bruta, apuracao: Some(apuracao) } }
}

fn somar<'a>(valores: impl Iterator<Item = &'a Decimal>) -> Option<Decimal> {
    valores.fold(None, |soma: Option<Decimal>, valor| Some(soma.map_or_else(|| valor.clone(), |soma| soma.mais(valor))))
}

pub(super) fn totalizar(itens: &[Tributos]) -> Option<Json> {
    if itens.is_empty() {
        return None;
    }
    let apuracoes = || itens.iter().filter_map(|item| item.apuracao.as_ref());
    let recolhimentos_do_ibs = || apuracoes().filter_map(|apuracao| apuracao.ibs.as_ref());
    let recolhimentos_da_cbs = || apuracoes().map(|apuracao| &apuracao.cbs);
    let ibs = somar(recolhimentos_do_ibs().map(|ibs| &ibs.devido));
    let cbs = somar(recolhimentos_da_cbs().map(|cbs| &cbs.devido));
    let seletivo = somar(apuracoes().filter_map(|apuracao| apuracao.seletivo.as_ref()));
    let total = somar([&ibs, &cbs, &seletivo].into_iter().flatten());
    let em_moeda = |valor: Option<Decimal>| valor.as_ref().map(moeda);
    Some(objeto(vec![
        ("vRBSNtot", em_moeda(somar(itens.iter().map(|item| &item.receita_bruta)))),
        ("vBC", em_moeda(somar(apuracoes().map(|apuracao| &apuracao.base_de_calculo)))),
        ("vIBSSNtot", em_moeda(ibs)),
        ("vIBSSNtotPendSusp", em_moeda(somar(recolhimentos_do_ibs().map(|ibs| &ibs.pendente)))),
        ("vCBSSNtot", em_moeda(cbs)),
        ("vCBSSNtotPendSusp", em_moeda(somar(recolhimentos_da_cbs().map(|cbs| &cbs.pendente)))),
        ("totalIs", em_moeda(seletivo)),
        ("totalTributos", em_moeda(total)),
    ]))
}
