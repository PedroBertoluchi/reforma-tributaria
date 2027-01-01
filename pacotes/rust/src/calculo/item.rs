use super::componentes::aplicar_componentes;
use super::documento::Documento;
use super::enquadramento::{Enquadramentos, enquadrar, situacao};
use super::grupo_ibscbs::grupo_ibscbs;
use super::memoria::memorias;
use super::monofasia;
use super::nomenclatura::informada;
use super::parcela::{self, Incidencia};
use super::seletivo::{self, SeletivoApurado};
use super::sessao::Contexto;
use super::totais::Totais;
use super::{INICIO_DA_COBRANCA, INICIO_DAS_ALIQUOTAS_NOMINAIS};
use crate::decimal::Decimal;
use crate::entrada::{AliquotasLidas, ItemLido, aparado};
use crate::erro::Resultado;
use crate::json::Json;
use crate::saida::{numero, objeto};
use crate::tabelas::Base;
use crate::tributo::{PorTributo, Tributo};

pub(super) fn em_branco(texto: Option<&str>) -> bool {
    texto.is_none_or(|texto| aparado(texto).is_empty())
}

pub(super) fn quantidade_tributavel(item: &ItemLido) -> Decimal {
    item.quantidade.clone().unwrap_or_else(Decimal::um)
}

pub(super) fn processar(
    contexto: &Contexto,
    lido: &ItemLido,
    documento: Option<&Documento>,
    totais: &mut Totais,
) -> Resultado<Json> {
    let item = normalizar_item(contexto, lido, documento)?;
    validar_codigos(contexto, &item)?;
    let com_grupo = validar_situacao(contexto, &item)?;
    validar_aliquotas_informadas(contexto, &item, com_grupo)?;
    let enquadramentos = enquadrar(contexto, &item, documento)?;
    let redutor = contexto.redutor()?;
    let seletivo = apurar_seletivo(contexto, &item, &enquadramentos, totais)?;
    let valor_seletivo = seletivo.as_ref().map(|seletivo| seletivo.valor.clone()).unwrap_or_default();
    let incidencia = Incidencia {
        item: &item,
        enquadramento: &enquadramentos.principal,
        valor_seletivo: &valor_seletivo,
        redutor,
        desonerado: enquadramentos.desonerado.is_some(),
    };
    let parcelas = PorTributo::tentar_de(|tributo| parcela::calcular(contexto, tributo, &incidencia))?;
    let parcelas = com_grupo.then_some(parcelas);
    let memorias = memorias(contexto, &item, &enquadramentos, parcelas.as_ref())?;
    let monofasia = parcelas.as_ref().and_then(|parcelas| monofasia::grupo(parcelas, totais));
    let grupo = match parcelas {
        Some(parcelas) if monofasia.is_none() => Some(grupo_ibscbs(contexto, &item, parcelas, totais)?),
        _ => None,
    };
    let ibscbs = objeto(vec![
        ("CST", Some(Json::texto(&item.selecao.cst))),
        ("cClassTrib", Some(Json::texto(&item.selecao.classificacao))),
        ("gIBSCBS", grupo),
        ("gIBSCBSMono", monofasia),
        ("memoriaCalculo", Some(memorias)),
    ]);
    Ok(objeto(vec![("IS", seletivo.map(|seletivo| seletivo.grupo)), ("IBSCBS", Some(ibscbs))]))
}

fn apurar_seletivo(
    contexto: &Contexto,
    item: &ItemLido,
    enquadramentos: &Enquadramentos,
    totais: &mut Totais,
) -> Resultado<Option<SeletivoApurado>> {
    let (Some(enquadrado), Some(informado)) = (&enquadramentos.seletivo, &item.seletivo) else { return Ok(None) };
    let apurado = seletivo::apurar(contexto, informado, enquadrado)?;
    totais.somar_seletivo(&apurado.valor);
    Ok(Some(apurado))
}

fn normalizar_item(contexto: &Contexto, lido: &ItemLido, documento: Option<&Documento>) -> Resultado<ItemLido> {
    let mut item = lido.clone();
    let admite_ncm_zero = documento.is_some_and(|documento| documento.ncm_zero);
    if admite_ncm_zero && matches!(item.ncm.as_deref(), Some("00" | "00000000")) {
        item.ncm = None;
    }
    match item.componentes.take() {
        Some(componentes) => aplicar_componentes(contexto, &componentes, &mut item)?,
        None => conciliar_base_informada(contexto.base, &mut item)?,
    }
    Ok(item)
}

fn conciliar_base_informada(base: &Base, item: &mut ItemLido) -> Resultado<()> {
    let Some(seletivo) = &item.seletivo else {
        return match item.base_calculo {
            Some(_) => Ok(()),
            None => Err(base.recusa("BaseCalculoNaoInformada", &[])),
        };
    };
    let Some(do_seletivo) = &seletivo.base_calculo else {
        let mensagem = "A base de cálculo do Imposto Seletivo deve ser informada quando o grupo de Imposto Seletivo \
                        é informado";
        return Err(base.recusa_generica(mensagem));
    };
    match (&item.base_calculo, &seletivo.imposto_informado) {
        (None, imposto) => item.base_calculo = Some(do_seletivo.mais(&imposto.clone().unwrap_or_default())),
        (Some(informada), Some(imposto)) if *informada != do_seletivo.mais(imposto) => {
            let argumentos = [informada, do_seletivo, imposto].map(|valor| numero(valor).para_texto());
            let argumentos = argumentos.each_ref().map(String::as_str);
            return Err(base.recusa("BaseCalculoInconsistente", &argumentos));
        }
        (Some(informada), None) if informada < do_seletivo => {
            let argumentos = [informada, do_seletivo].map(|valor| numero(valor).para_texto());
            let argumentos = argumentos.each_ref().map(String::as_str);
            return Err(base.recusa("BaseCalculoMenorBaseCalculoImpostoSeletivo", &argumentos));
        }
        _ => {}
    }
    Ok(())
}

fn validar_codigos(contexto: &Contexto, item: &ItemLido) -> Resultado<()> {
    let (base, data) = (contexto.base, contexto.data);
    let informada = informada(item);
    if informada.ncm.is_some() && informada.nbs.is_some() {
        return Err(base.recusa("NcmNbsSimultaneas", &[]));
    }
    if let Some(ncm) = informada.ncm
        && base.tabelas.ncm.vigente(ncm, data).is_none()
    {
        return Err(base.recusa("NcmNaoEncontrada", &[ncm, data]));
    }
    if let Some(nbs) = informada.nbs
        && base.tabelas.nbs.vigente(nbs, data).is_none()
    {
        return Err(base.recusa("NbsNaoEncontrada", &[nbs, data]));
    }
    Ok(())
}

fn validar_situacao(contexto: &Contexto, item: &ItemLido) -> Resultado<bool> {
    let cst = item.selecao.cst.as_str();
    let Some(situacao) = situacao(contexto.base, cst, Tributo::Cbs, contexto.data) else {
        let argumentos = [cst, contexto.data, Tributo::Cbs.descricao()];
        return Err(contexto.base.recusa("SituacaoTributariaNaoEncontrada", &argumentos));
    };
    Ok(situacao.g_ibs_cbs)
}

fn validar_aliquotas_informadas(contexto: &Contexto, item: &ItemLido, com_grupo: bool) -> Resultado<()> {
    let informadas = item.aliquotas.as_ref();
    if contexto.data < INICIO_DAS_ALIQUOTAS_NOMINAIS {
        let antes_do_seletivo = contexto.data < INICIO_DA_COBRANCA;
        if informadas.is_some_and(|aliquotas| alguma_informada(aliquotas, antes_do_seletivo)) {
            return Err(contexto.base.recusa("AliquotasNominaisInformadasIndevidamente", &[]));
        }
    } else if com_grupo && informadas.is_none_or(falta_aliquota_do_grupo) {
        return Err(contexto.base.recusa("AliquotasNominaisNaoInformadas", &[]));
    }
    Ok(())
}

fn alguma_informada(informadas: &AliquotasLidas, com_seletivo: bool) -> bool {
    let do_grupo = [&informadas.cbs, &informadas.ibs_estadual, &informadas.ibs_municipal];
    let do_seletivo = [&informadas.seletivo_ad_valorem, &informadas.seletivo_ad_rem];
    do_grupo.iter().any(|aliquota| aliquota.is_some())
        || com_seletivo && do_seletivo.iter().any(|aliquota| aliquota.is_some())
}

fn falta_aliquota_do_grupo(informadas: &AliquotasLidas) -> bool {
    informadas.cbs.is_none() || informadas.ibs_estadual.is_none() || informadas.ibs_municipal.is_none()
}
