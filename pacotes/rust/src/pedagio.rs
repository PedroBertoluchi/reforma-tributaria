use crate::Servico;
use crate::aliquota_propria::{Ente, exigir_aliquota};
use crate::decimal::Decimal;
use crate::erro::{DIVISAO_INDEFINIDA, ErroDeCalculo, Resultado};
use crate::json::Json;
use crate::localidade::exigir_municipio_da_uf;
use crate::saida::{moeda, numero, objeto};
use crate::tabelas::Base;
use crate::tributo::{PorTributo, Tributo};
use leitura::{PedagioLido, TrechoLido};
use std::collections::HashSet;

mod leitura;

struct Percurso<'a> {
    base_calculo: &'a Decimal,
    trechos: Vec<&'a TrechoLido>,
    extensao_total: Decimal,
}

struct Rateio {
    linhas: Vec<Json>,
    total: Json,
}

pub(crate) const SERVICO: Servico = Servico { ler: leitura::raiz, calcular };

fn calcular(base: &Base, raiz: &Json) -> Resultado<Json> {
    let pedagio = leitura::ler(raiz)?;
    let percurso = percorrer(base, &pedagio)?;
    let data = pedagio.emissao.get(..10).unwrap_or_default();
    let aliquotas = aliquotas_por_trecho(base, data, &percurso.trechos)?;
    let rateios = PorTributo {
        cbs: ratear_tributo(&percurso, &aliquotas.cbs)?,
        ibs_uf: ratear_tributo(&percurso, &aliquotas.ibs_uf)?,
        ibs_mun: ratear_tributo(&percurso, &aliquotas.ibs_mun)?,
    };
    Ok(pedagio_json(&pedagio, &percurso, rateios))
}

fn percorrer<'a>(base: &Base, pedagio: &'a PedagioLido) -> Resultado<Percurso<'a>> {
    let mut trechos = validar_trechos(base, pedagio)?;
    validar_municipio(base, pedagio.origem, &pedagio.uf_origem)?;
    for trecho in &trechos {
        validar_municipio(base, trecho.municipio, &trecho.uf)?;
    }
    let extensao_total = trechos.iter().fold(Decimal::default(), |soma, trecho| soma.mais(&trecho.extensao));
    trechos.sort_by_key(|trecho| trecho.numero);
    Ok(Percurso { base_calculo: &pedagio.base_calculo, trechos, extensao_total })
}

fn validar_trechos<'a>(base: &Base, pedagio: &'a PedagioLido) -> Resultado<Vec<&'a TrechoLido>> {
    let mut vistos = HashSet::new();
    pedagio
        .trechos
        .iter()
        .map(|lido| {
            let trecho = lido.as_ref().ok_or_else(|| ErroDeCalculo::interno(""))?;
            if !vistos.insert(trecho.numero) {
                let mensagem = format!("Número de trecho duplicado: {}", trecho.numero);
                return Err(base.campo_invalido(&mensagem));
            }
            Ok(trecho)
        })
        .collect()
}

fn validar_municipio(base: &Base, municipio: u64, sigla: &str) -> Resultado<()> {
    exigir_municipio_da_uf(base, &municipio.to_string(), sigla, |do_municipio| {
        base.tabelas
            .ufs
            .todas()
            .any(|estado| estado.codigo == do_municipio && estado.sigla.to_lowercase() == sigla.to_lowercase())
    })
}

fn aliquotas_por_trecho(base: &Base, data: &str, trechos: &[&TrechoLido]) -> Resultado<PorTributo<Vec<Decimal>>> {
    let mut aliquotas = PorTributo::<Vec<Decimal>>::default();
    for trecho in trechos {
        let do_trecho = PorTributo::tentar_de(|tributo| aliquota_do_trecho(base, tributo, data, trecho))?;
        aliquotas.cbs.push(do_trecho.cbs);
        aliquotas.ibs_uf.push(do_trecho.ibs_uf);
        aliquotas.ibs_mun.push(do_trecho.ibs_mun);
    }
    Ok(aliquotas)
}

fn aliquota_do_trecho(base: &Base, tributo: Tributo, data: &str, trecho: &TrechoLido) -> Resultado<Decimal> {
    let estado = base.tabelas.ufs.por(&trecho.uf.to_uppercase()).next();
    let municipio = trecho.municipio.to_string();
    let ente = Ente::do_tributo(tributo, estado.map(|estado| estado.codigo.as_str()), Some(&municipio));
    exigir_aliquota(base, tributo, data, ente)
}

fn centavo() -> Decimal {
    Decimal::inteiro(1).mover(2)
}

fn truncar(valor: &Decimal) -> Decimal {
    let arredondado = valor.com_escala(2);
    if !valor.eh_negativo() && arredondado > *valor {
        arredondado.menos(&centavo())
    } else if valor.eh_negativo() && arredondado < *valor {
        arredondado.mais(&centavo())
    } else {
        arredondado
    }
}

fn somar(valores: &[Decimal]) -> Decimal {
    valores.iter().fold(Decimal::default(), |soma, valor| soma.mais(valor))
}

fn ratear(exatas: &[Decimal]) -> Vec<Decimal> {
    let mut parcelas: Vec<Decimal> = exatas.iter().map(truncar).collect();
    let restos: Vec<Decimal> = exatas.iter().zip(&parcelas).map(|(exata, parcela)| exata.menos(parcela)).collect();
    let mut ordem: Vec<(usize, &Decimal)> = restos.iter().enumerate().collect();
    ordem.sort_by(|(_, primeiro), (_, segundo)| segundo.cmp(primeiro));
    let mut falta = somar(exatas).com_escala(2).menos(&somar(&parcelas));
    for &(indice, _) in ordem.iter().cycle() {
        if falta <= Decimal::default() {
            break;
        }
        if let Some(parcela) = parcelas.get_mut(indice) {
            *parcela = parcela.mais(&centavo());
        }
        falta = falta.menos(&centavo());
    }
    parcelas
}

fn ratear_tributo(percurso: &Percurso, aliquotas: &[Decimal]) -> Resultado<Rateio> {
    let dividir = |dividendo: Decimal| {
        dividendo.dividir(&percurso.extensao_total).ok_or_else(|| {
            ErroDeCalculo::interno(if dividendo.eh_zero() { DIVISAO_INDEFINIDA } else { "Division by zero" })
        })
    };
    let mut exatas = Vec::with_capacity(aliquotas.len());
    for (trecho, aliquota) in percurso.trechos.iter().zip(aliquotas) {
        exatas.push(dividir(percurso.base_calculo.vezes(&aliquota.mover(2)).vezes(&trecho.extensao))?);
    }
    let parcelas = ratear(&exatas);
    let mut linhas = Vec::with_capacity(aliquotas.len());
    for ((trecho, aliquota), parcela) in percurso.trechos.iter().zip(aliquotas).zip(&parcelas) {
        let efetiva = dividir(aliquota.mover(2).vezes(&trecho.extensao))?.mover(-2).com_escala(4);
        linhas.push(objeto(vec![
            ("aliquota", Some(numero(&aliquota.com_escala(aliquota.escala().max(0))))),
            ("aliquotaEfetiva", Some(numero(&efetiva))),
            ("tributoCalculado", Some(numero(parcela))),
        ]));
    }
    let soma = somar(&parcelas);
    let total = objeto(vec![
        ("baseCalculo", Some(moeda(percurso.base_calculo))),
        ("valorApurado", Some(moeda(&soma))),
        ("valorDevido", Some(moeda(&soma))),
        ("valorTributo", Some(moeda(&soma))),
    ]);
    Ok(Rateio { linhas, total })
}

fn trecho_json(base_calculo: &Decimal, trecho: &TrechoLido, linhas: PorTributo<Json>) -> Json {
    objeto(vec![
        ("baseCalculo", Some(numero(base_calculo))),
        ("cbs", Some(linhas.cbs)),
        ("extensaoTrecho", Some(numero(&trecho.extensao))),
        ("ibsEstadual", Some(linhas.ibs_uf)),
        ("ibsMunicipal", Some(linhas.ibs_mun)),
        ("municipio", Some(Json::Num(trecho.municipio.to_string()))),
        ("numero", Some(Json::Num(trecho.numero.to_string()))),
        ("uf", Some(Json::texto(&trecho.uf))),
    ])
}

fn pedagio_json(pedagio: &PedagioLido, percurso: &Percurso, rateios: PorTributo<Rateio>) -> Json {
    let PorTributo { cbs, ibs_uf, ibs_mun } = rateios;
    let linhas = cbs.linhas.into_iter().zip(ibs_uf.linhas).zip(ibs_mun.linhas);
    let trechos = percurso
        .trechos
        .iter()
        .zip(linhas)
        .map(|(trecho, ((cbs, ibs_uf), ibs_mun))| {
            trecho_json(percurso.base_calculo, trecho, PorTributo { cbs, ibs_uf, ibs_mun })
        })
        .collect();
    let totais = objeto(vec![
        ("cbsTotal", Some(cbs.total)),
        ("ibsEstadualTotal", Some(ibs_uf.total)),
        ("ibsMunicipalTotal", Some(ibs_mun.total)),
    ]);
    objeto(vec![
        ("baseCalculo", Some(numero(percurso.base_calculo))),
        ("cClassTrib", Some(Json::texto(&pedagio.classificacao))),
        ("cst", Some(Json::texto(&pedagio.cst))),
        ("dataHoraEmissao", Some(Json::texto(&pedagio.emissao))),
        ("extensaoTotal", Some(numero(&percurso.extensao_total))),
        ("municipioOrigem", Some(Json::Num(pedagio.origem.to_string()))),
        ("total", Some(totais)),
        ("trechos", Some(Json::Lista(trechos))),
        ("ufMunicipioOrigem", Some(Json::texto(&pedagio.uf_origem))),
    ])
}
