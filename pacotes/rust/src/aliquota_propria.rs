use crate::decimal::Decimal;
use crate::erro::{ErroDeCalculo, NULO_DO_JAVA, Resultado};
use crate::tabelas::{AliquotaPadrao, AliquotaReferencia, Base, Vigente};
use crate::tributo::Tributo;

const INSTANCIACAO: &str = "Error instantiating class 'br.gov.serpro.rtc.domain.model.dto.AliquotaResultadoDTO'";

#[derive(Clone, Copy, Default, PartialEq)]
pub(crate) struct Ente<'a> {
    pub(crate) uf: Option<&'a str>,
    pub(crate) municipio: Option<&'a str>,
}

impl<'a> Ente<'a> {
    pub(crate) fn do_tributo(tributo: Tributo, uf: Option<&'a str>, municipio: Option<&'a str>) -> Self {
        Self {
            uf: uf.filter(|_| tributo == Tributo::IbsUf),
            municipio: municipio.filter(|_| tributo == Tributo::IbsMun),
        }
    }
}

pub(crate) fn referencia_vigente(base: &Base, tributo: Tributo, data: &str) -> Option<Decimal> {
    let referencia = base.tabelas.aliquotas_referencia.vigente(tributo.id(), data);
    referencia.and_then(|referencia| referencia.valor.clone())
}

fn combinar(referencia: &AliquotaReferencia, propria: Option<&AliquotaPadrao>) -> Option<Decimal> {
    let referencia = referencia.valor.clone().filter(|valor| !valor.eh_negativo())?;
    let Some(propria) = propria else { return Some(referencia) };
    let forma = propria.forma_aplicacao.as_deref().unwrap_or_default();
    let Some(valor) = propria.valor.clone() else { return forma.is_empty().then_some(referencia) };
    if valor.eh_negativo() {
        return None;
    }
    let aplicavel = match forma {
        "ACRESCIMO" => referencia.mais(&valor),
        "DECRESCIMO" => referencia.menos(&valor),
        "SUBSTITUICAO" => valor,
        _ => return None,
    };
    (!aplicavel.eh_negativo()).then_some(aplicavel)
}

pub(crate) fn aliquota_aplicavel(base: &Base, tributo: Tributo, data: &str, ente: Ente) -> Resultado<Option<Decimal>> {
    let mut achadas = Vec::new();
    let referencias = base.tabelas.aliquotas_referencia.por(tributo.id());
    for referencia in referencias.filter(|referencia| referencia.vigente(data)) {
        let mut proprias = base
            .tabelas
            .aliquotas_padrao
            .por(&referencia.id)
            .filter(|propria| {
                propria.uf.as_deref() == ente.uf
                    && propria.municipio.as_deref() == ente.municipio
                    && propria.vigente(data)
            })
            .peekable();
        if proprias.peek().is_none() {
            achadas.push(combinar(referencia, None));
        } else {
            achadas.extend(proprias.map(|propria| combinar(referencia, Some(propria))));
        }
    }
    if achadas.iter().any(Option::is_none) {
        return Err(ErroDeCalculo::interno(INSTANCIACAO));
    }
    if achadas.len() > 1 {
        return Err(ErroDeCalculo::interno(&format!(
            "Query did not return a unique result: {} results were returned",
            achadas.len()
        )));
    }
    Ok(achadas.pop().flatten())
}

pub(crate) fn exigir_aliquota(base: &Base, tributo: Tributo, data: &str, ente: Ente) -> Resultado<Decimal> {
    aliquota_aplicavel(base, tributo, data, ente)?.ok_or_else(|| {
        let uf = ente.uf.unwrap_or(NULO_DO_JAVA);
        let municipio = ente.municipio.unwrap_or(NULO_DO_JAVA);
        base.recusa("AliquotaNaoEncontrada", &[tributo.id(), uf, municipio, data])
    })
}
