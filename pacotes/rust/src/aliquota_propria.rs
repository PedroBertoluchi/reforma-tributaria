use crate::decimal::Decimal;
use crate::erro::ErroDeCalculo;
use crate::tabelas::{Base, Linha};

const INSTANCIACAO: &str = "Error instantiating class 'br.gov.serpro.rtc.domain.model.dto.AliquotaResultadoDTO'";

fn combinar(referencia: &Linha, propria: Option<&Linha>) -> Option<Decimal> {
    let referencia = referencia.d("valor").filter(|v| !v.eh_negativo())?;
    let Some(p) = propria else { return Some(referencia) };
    let forma = p.s("formaAplicacao");
    let Some(valor) = p.d("valor") else { return forma.is_empty().then_some(referencia) };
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

pub(crate) fn aliquota_aplicavel(
    base: &Base,
    tributo: &str,
    data: &str,
    uf: &str,
    municipio: &str,
) -> Result<Option<Decimal>, ErroDeCalculo> {
    let mut achadas = Vec::new();
    for r in base.por("aliquotasReferencia", tributo).filter(|r| r.vigente(data)) {
        let mut proprias = base
            .por("aliquotasPadrao", r.s("id"))
            .filter(|p| p.s("uf") == uf && p.s("municipio") == municipio && p.vigente(data))
            .peekable();
        if proprias.peek().is_none() {
            achadas.push(combinar(&r, None));
        } else {
            achadas.extend(proprias.map(|p| combinar(&r, Some(&p))));
        }
    }
    if achadas.iter().any(Option::is_none) {
        return Err(ErroDeCalculo::interno(INSTANCIACAO));
    }
    if achadas.len() > 1 {
        return Err(ErroDeCalculo::interno(&format!("Query did not return a unique result: {} results were returned", achadas.len())));
    }
    Ok(achadas.pop().flatten())
}
