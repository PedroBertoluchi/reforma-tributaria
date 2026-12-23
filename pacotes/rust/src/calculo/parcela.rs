use super::aliquota_nominal::{self, Nominal};
use super::arredondamento::{arredondar_aliquota, de_percentual, em_centavos, para_percentual, sem_negativo};
use super::enquadramento::Enquadramento;
use super::formula::Variaveis;
use super::item::quantidade_tributavel;
use super::monofasia::{self, Monofasia};
use super::sessao::Contexto;
use crate::decimal::Decimal;
use crate::entrada::ItemLido;
use crate::erro::Resultado;
use crate::tabelas::{Base, ClassificacaoTributaria, Tratamento, Vigente};
use crate::tributo::Tributo;

#[derive(Clone, Default)]
pub(super) struct AliquotaValor {
    pub(super) aliquota: Decimal,
    pub(super) valor: Decimal,
}

#[derive(Clone, Default)]
pub(super) struct Diferimento {
    pub(super) percentual: Decimal,
    pub(super) valor: Decimal,
}

pub(super) struct Reducao {
    pub(super) percentual: Decimal,
    pub(super) efetiva: Decimal,
}

pub(super) struct Parcela {
    pub(super) base: Decimal,
    pub(super) aliquota: Decimal,
    pub(super) devido: Decimal,
    pub(super) reducao: Option<Reducao>,
    pub(super) diferimento: Option<Diferimento>,
    pub(super) regular: Option<AliquotaValor>,
    pub(super) compra: Option<AliquotaValor>,
    pub(super) monofasia: Monofasia,
}

pub(super) struct Incidencia<'a> {
    pub(super) item: &'a ItemLido,
    pub(super) enquadramento: &'a Enquadramento<'a>,
    pub(super) valor_seletivo: &'a Decimal,
    pub(super) redutor: &'a Decimal,
    pub(super) desonerado: bool,
}

pub(super) struct AliquotasCalculadas {
    pub(super) nominal: Option<Decimal>,
    pub(super) efetiva: Option<Decimal>,
}

pub(super) struct Apurado {
    base: Decimal,
    pub(super) calculado: Decimal,
    pub(super) devido: Decimal,
    diferimento: Option<Diferimento>,
}

pub(super) fn calcular(contexto: &Contexto, tributo: Tributo, incidencia: &Incidencia) -> Resultado<Parcela> {
    let &Incidencia { item, enquadramento, desonerado, .. } = incidencia;
    let Enquadramento { classificacao, tratamento } = enquadramento;
    recusar_ajuste(contexto.base, enquadramento)?;
    let fracao_de_reducao = percentual_de_reducao(contexto, tributo, enquadramento)?;
    let nominal = aliquota_nominal::resolver(contexto, tributo, item, enquadramento)?;
    let mut variaveis = variaveis_da_parcela(incidencia, &nominal, fracao_de_reducao.as_ref());
    let aliquotas = aliquotas_da_formula(tratamento, &nominal, &mut variaveis)?;
    let apurado = apurar(tratamento, &mut variaveis)?;
    let regular =
        desonerado.then(|| tributacao_regular(&nominal, &aliquotas, fracao_de_reducao.as_ref(), &apurado.base));
    let reducao = reducao_publicada(contexto, incidencia, &nominal, fracao_de_reducao.as_ref(), &aliquotas);
    let compra = contexto.ente.map(|_| AliquotaValor {
        aliquota: para_percentual(&aliquotas.efetiva.clone().unwrap_or_default()),
        valor: apurado.devido.clone(),
    });
    let quantidade = quantidade_tributavel(item);
    let variacao = &nominal.combustivel.variacao_em_pontos;
    let monofasia = monofasia::da_parcela(classificacao, &quantidade, variacao, &aliquotas, &apurado)?;
    let aliquota = match &aliquotas.nominal {
        Some(fracao) if !desonerado => nominal.publicada(fracao),
        _ => Decimal::default(),
    };
    Ok(Parcela {
        base: apurado.base,
        aliquota,
        devido: if desonerado { Decimal::default() } else { apurado.devido },
        reducao,
        diferimento: apurado.diferimento,
        regular,
        compra,
        monofasia,
    })
}

fn recusar_ajuste(base: &Base, enquadramento: &Enquadramento) -> Resultado<()> {
    if enquadramento.tratamento.possui_ajuste {
        let classificacao = enquadramento.classificacao.codigo.as_str();
        return Err(base.recusa("ErroFaltaImplementacao", &[classificacao]));
    }
    Ok(())
}

fn percentual_de_reducao(
    contexto: &Contexto,
    tributo: Tributo,
    enquadramento: &Enquadramento,
) -> Resultado<Option<Decimal>> {
    if !enquadramento.tratamento.possui_percentual_reducao {
        return Ok(None);
    }
    let id = enquadramento.classificacao.id.as_str();
    let percentual = contexto
        .base
        .tabelas
        .percentuais_reducao
        .por(id)
        .find(|linha| linha.tributo == tributo.id() && linha.vigente(contexto.data))
        .map(|linha| linha.valor.clone())
        .ok_or_else(|| contexto.base.recusa("PercentualReducaoNaoEncontrado", &[id, contexto.data]))?;
    Ok(Some(de_percentual(&percentual)))
}

fn variaveis_da_parcela(incidencia: &Incidencia, nominal: &Nominal, reducao: Option<&Decimal>) -> Variaveis {
    let item = incidencia.item;
    let combustivel = &nominal.combustivel;
    let imposto_informado = item.seletivo.as_ref().and_then(|seletivo| seletivo.imposto_informado.clone());
    Variaveis::from([
        ("quantidade", quantidade_tributavel(item)),
        ("aliquota", nominal.fracao.clone().unwrap_or_default()),
        ("percentualReducao", reducao.cloned().unwrap_or_default()),
        ("pRedutorCompraGov", incidencia.redutor.clone()),
        ("aliquotaAdRemPrincipal", combustivel.ad_rem_principal.clone()),
        ("aliquotaAdRemSecundaria", combustivel.ad_rem_secundaria.clone()),
        ("pBio", combustivel.percentual_de_biocombustivel.clone()),
        ("percentualDiferimento", combustivel.percentual_de_diferimento.clone()),
        ("baseCalculoInformada", item.base_calculo.clone().unwrap_or_default()),
        ("impostoSeletivoInformado", imposto_informado.unwrap_or_default()),
        ("impostoSeletivoCalculado", incidencia.valor_seletivo.clone()),
        ("variacaoPontoPercentual", combustivel.variacao_em_pontos.clone()),
    ])
}

fn aliquotas_da_formula(
    tratamento: &Tratamento,
    nominal: &Nominal,
    variaveis: &mut Variaveis,
) -> Resultado<AliquotasCalculadas> {
    let arredondada = |fracao: Decimal| if nominal.em_percentual { arredondar_aliquota(&fracao) } else { fracao };
    let formula = tratamento.aliquota.as_deref().unwrap_or_default();
    let cita_aliquota = formula.split(|c: char| !c.is_ascii_alphanumeric()).any(|palavra| palavra == "aliquota");
    let calculada = if nominal.informada && !cita_aliquota {
        nominal.fracao.clone()
    } else if !formula.trim().is_empty() {
        Some(variaveis.avaliar(formula)?)
    } else {
        None
    };
    let calculada = calculada.map(arredondada);
    variaveis.definir("aliquota", calculada.clone().unwrap_or_default());
    let formula = tratamento.aliquota_efetiva.as_deref().unwrap_or_default();
    let efetiva = match formula.trim() {
        "" => None,
        _ => Some(arredondada(variaveis.avaliar(formula)?)),
    };
    variaveis.definir("aliquotaEfetiva", efetiva.clone().unwrap_or_default());
    Ok(AliquotasCalculadas { nominal: calculada, efetiva })
}

fn apurar(tratamento: &Tratamento, variaveis: &mut Variaveis) -> Resultado<Apurado> {
    let mut base = variaveis.avaliar(&tratamento.base_calculo)?;
    if !tratamento.possui_monofasia {
        base = em_centavos(&base);
    }
    let base = sem_negativo(base);
    variaveis.definir("baseCalculo", base.clone());
    let exato = variaveis.avaliar(&tratamento.tributo_calculado)?;
    let calculado = em_centavos(&exato);
    variaveis.definir("tributoCalculado", calculado.clone());
    let mut devido = match tratamento.tributo_devido.trim() {
        "" => Decimal::default(),
        formula => em_centavos(&variaveis.avaliar(formula)?),
    };
    let diferimento = diferir(tratamento, exato, variaveis)?;
    if let Some(diferimento) = &diferimento {
        devido = sem_negativo(calculado.menos(&diferimento.valor));
    }
    Ok(Apurado { base, calculado, devido, diferimento })
}

fn diferir(tratamento: &Tratamento, exato: Decimal, variaveis: &mut Variaveis) -> Resultado<Option<Diferimento>> {
    let formula_do_percentual = tratamento.percentual_diferimento.as_deref().unwrap_or_default();
    let formula_do_diferimento = tratamento.valor_diferimento.as_deref().unwrap_or_default();
    if formula_do_percentual.trim().is_empty() || formula_do_diferimento.trim().is_empty() {
        return Ok(None);
    }
    let fracao = arredondar_aliquota(&variaveis.avaliar(formula_do_percentual)?);
    let percentual = para_percentual(&fracao);
    variaveis.definir("percentualDiferimento", fracao);
    variaveis.definir("tributoCalculado", exato);
    let valor = em_centavos(&variaveis.avaliar(formula_do_diferimento)?);
    Ok(Some(Diferimento { percentual, valor }))
}

fn tributacao_regular(
    nominal: &Nominal,
    aliquotas: &AliquotasCalculadas,
    reducao: Option<&Decimal>,
    base: &Decimal,
) -> AliquotaValor {
    let mut fracao = aliquotas.nominal.clone().unwrap_or_default();
    if let Some(reducao) = reducao {
        fracao = fracao.vezes(&Decimal::um().menos(reducao));
    }
    if nominal.em_percentual {
        fracao = arredondar_aliquota(&fracao);
    }
    AliquotaValor { valor: em_centavos(&base.vezes(&fracao)), aliquota: nominal.publicada(&fracao) }
}

fn reducao_publicada(
    contexto: &Contexto,
    incidencia: &Incidencia,
    nominal: &Nominal,
    reducao: Option<&Decimal>,
    aliquotas: &AliquotasCalculadas,
) -> Option<Reducao> {
    let desonerado_sem_compra = incidencia.desonerado && contexto.ente.is_none();
    if desonerado_sem_compra || !admite_reducao(contexto, incidencia.enquadramento.classificacao) {
        return None;
    }
    let efetiva = nominal.publicada(aliquotas.efetiva.as_ref()?);
    Some(Reducao { percentual: para_percentual(reducao?), efetiva })
}

fn admite_reducao(contexto: &Contexto, classificacao: &ClassificacaoTributaria) -> bool {
    let situacoes = &contexto.base.tabelas.situacoes_tributarias;
    situacoes.vigente(&classificacao.situacao, contexto.data).is_some_and(|situacao| situacao.g_red)
}
