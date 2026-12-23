use super::aliquotas_da_base::{aliquota_de_servico, aliquota_por_classificacao};
use super::arredondamento::{de_percentual, para_percentual};
use super::enquadramento::Enquadramento;
use super::sessao::Contexto;
use crate::aliquota_propria::{Ente, exigir_aliquota, referencia_vigente};
use crate::decimal::Decimal;
use crate::entrada::{AliquotasLidas, ItemLido};
use crate::erro::Resultado;
use crate::tabelas::{Base, ClassificacaoTributaria};
use crate::tributo::{TipoAliquota, Tributo};

const CLASSIFICACAO_DE_ALIQUOTA_PADRAO: &str = "510001";
pub(super) const PERCENTUAL_DE_BIOCOMBUSTIVEL: u64 = 30;
const AD_REM_PRINCIPAL_EM_DECIMOS_DE_MILESIMO: u64 = 7925;
const AD_REM_SECUNDARIA_EM_DECIMOS_DE_MILESIMO: u64 = 1922;
const VARIACAO_EM_PONTOS: u64 = 5;

#[derive(Default)]
pub(super) struct ParametrosDeCombustivel {
    pub(super) ad_rem_principal: Decimal,
    pub(super) ad_rem_secundaria: Decimal,
    pub(super) percentual_de_biocombustivel: Decimal,
    pub(super) percentual_de_diferimento: Decimal,
    pub(super) variacao_em_pontos: Decimal,
}

impl ParametrosDeCombustivel {
    fn monofasicos() -> Self {
        Self {
            ad_rem_principal: Decimal::inteiro(AD_REM_PRINCIPAL_EM_DECIMOS_DE_MILESIMO).mover(4),
            ad_rem_secundaria: Decimal::inteiro(AD_REM_SECUNDARIA_EM_DECIMOS_DE_MILESIMO).mover(4),
            percentual_de_biocombustivel: de_percentual(&Decimal::inteiro(PERCENTUAL_DE_BIOCOMBUSTIVEL)),
            percentual_de_diferimento: Decimal::um(),
            variacao_em_pontos: Decimal::inteiro(VARIACAO_EM_PONTOS),
        }
    }
}

#[derive(Default)]
pub(super) struct Nominal {
    pub(super) fracao: Option<Decimal>,
    pub(super) informada: bool,
    pub(super) em_percentual: bool,
    pub(super) combustivel: ParametrosDeCombustivel,
}

impl Nominal {
    pub(super) fn publicada(&self, fracao: &Decimal) -> Decimal {
        if self.em_percentual { para_percentual(fracao) } else { fracao.clone() }
    }
}

impl AliquotasLidas {
    fn de(&self, tributo: Tributo) -> Option<&Decimal> {
        match tributo {
            Tributo::Seletivo => self.seletivo_ad_valorem.as_ref(),
            Tributo::Cbs => self.cbs.as_ref(),
            Tributo::IbsUf => self.ibs_estadual.as_ref(),
            Tributo::IbsMun => self.ibs_municipal.as_ref(),
        }
    }
}

fn tipo_de_aliquota(base: &Base, classificacao: &ClassificacaoTributaria) -> Resultado<TipoAliquota> {
    if classificacao.codigo == CLASSIFICACAO_DE_ALIQUOTA_PADRAO {
        return Ok(TipoAliquota::Padrao);
    }
    TipoAliquota::da_base(base, &classificacao.tipo_aliquota)
}

pub(super) fn resolver(
    contexto: &Contexto,
    tributo: Tributo,
    item: &ItemLido,
    enquadramento: &Enquadramento,
) -> Resultado<Nominal> {
    let Enquadramento { classificacao, tratamento } = enquadramento;
    let tipo = tipo_de_aliquota(contexto.base, classificacao)?;
    let informada = item.aliquotas.as_ref().and_then(|aliquotas| aliquotas.de(tributo));
    match tipo {
        TipoAliquota::Setorial if tratamento.possui_monofasia => {
            Ok(Nominal { combustivel: ParametrosDeCombustivel::monofasicos(), ..Nominal::default() })
        }
        TipoAliquota::Combinadas => Ok(Nominal::default()),
        _ => {
            let percentual = match informada {
                Some(percentual) => Some(percentual.clone()),
                None => aliquota_da_base(contexto, tributo, tipo, item, classificacao)?,
            };
            Ok(Nominal {
                informada: informada.is_some(),
                em_percentual: percentual.is_some(),
                fracao: Some(percentual.map_or_else(Decimal::default, |valor| de_percentual(&valor))),
                ..Nominal::default()
            })
        }
    }
}

fn aliquota_da_base(
    contexto: &Contexto,
    tributo: Tributo,
    tipo: TipoAliquota,
    item: &ItemLido,
    classificacao: &ClassificacaoTributaria,
) -> Resultado<Option<Decimal>> {
    match tipo {
        TipoAliquota::Padrao => aliquota_padrao(contexto, tributo).map(Some),
        TipoAliquota::ReferenciaNacional => aliquota_nacional(contexto, tributo).map(Some),
        TipoAliquota::Setorial => aliquota_setorial(contexto, tributo, item, classificacao).map(Some),
        TipoAliquota::Fixa => aliquota_fixa(contexto, tributo, classificacao).map(Some),
        TipoAliquota::SemAliquota | TipoAliquota::Combinadas => Ok(None),
    }
}

fn aliquota_padrao(contexto: &Contexto, tributo: Tributo) -> Resultado<Decimal> {
    let ente = Ente::do_tributo(tributo, Some(contexto.uf), Some(&contexto.municipio));
    exigir_aliquota(contexto.base, tributo, contexto.data, ente)
}

fn aliquota_nacional(contexto: &Contexto, tributo: Tributo) -> Resultado<Decimal> {
    referencia_vigente(contexto.base, tributo, contexto.data)
        .ok_or_else(|| contexto.base.recusa("AliquotaReferenciaNaoEncontrada", &[tributo.id(), contexto.data]))
}

fn aliquota_setorial(
    contexto: &Contexto,
    tributo: Tributo,
    item: &ItemLido,
    classificacao: &ClassificacaoTributaria,
) -> Resultado<Decimal> {
    let do_servico = match item.nbs.as_deref() {
        Some(nbs) => aliquota_de_servico(contexto, nbs, tributo, Some(&classificacao.id))?
            .and_then(|aliquota| aliquota.valor.clone()),
        None => None,
    };
    let achada = match do_servico {
        Some(valor) => Some(valor),
        None => aliquota_por_classificacao(contexto, tributo, classificacao)?,
    };
    achada.ok_or_else(|| {
        let mensagem = format!("Alíquota uniforme setorial não encontrada em {}", contexto.data);
        contexto.base.recusa_generica(&mensagem)
    })
}

fn aliquota_fixa(contexto: &Contexto, tributo: Tributo, classificacao: &ClassificacaoTributaria) -> Resultado<Decimal> {
    aliquota_por_classificacao(contexto, tributo, classificacao)?.ok_or_else(|| {
        let mensagem = format!("Alíquota fixa não encontrada em {}", contexto.data);
        contexto.base.recusa_generica(&mensagem)
    })
}
