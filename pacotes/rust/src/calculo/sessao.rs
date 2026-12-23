use super::documento::{Documento, abrir_documento};
use super::item::processar;
use super::totais::Totais;
use crate::decimal::Decimal;
use crate::entrada::{ItemLido, OperacaoLida};
use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;
use crate::localidade::{exigir_municipio, exigir_municipio_da_uf, municipio_nao_encontrado, uf_da_sigla};
use crate::saida::{aliquota, objeto};
use crate::tabelas::{Base, Vigente};

pub(super) struct Contexto<'a> {
    pub(super) base: &'a Base,
    pub(super) data: &'a str,
    pub(super) uf: &'a str,
    pub(super) municipio: String,
    pub(super) ente: Option<u8>,
    redutor: Option<Decimal>,
    pub(super) tipo_documento: Option<u64>,
}

impl Contexto<'_> {
    pub(super) fn redutor(&self) -> Resultado<&Decimal> {
        self.redutor.as_ref().ok_or_else(|| ErroDeCalculo::interno("Redutor de compra governamental não encontrada."))
    }
}

pub(crate) struct Sessao<'a> {
    contexto: Contexto<'a>,
    documento: Option<Documento>,
    totais: Totais,
}

struct Local<'a> {
    uf: &'a str,
    municipio: String,
}

pub(crate) fn abrir<'a>(base: &'a Base, operacao: &'a OperacaoLida) -> Resultado<Sessao<'a>> {
    let Local { uf, municipio } = localizar(base, operacao)?;
    let data = operacao.data.as_deref().ok_or_else(|| base.erro("DataFatoGeradorNaoInformada", "padrao", &[]))?;
    let documento = operacao.tipo_documento.map(|tipo| abrir_documento(base, tipo, data)).transpose()?;
    let contexto = Contexto {
        base,
        data,
        uf,
        municipio,
        ente: operacao.ente,
        redutor: redutor_de_compra(base, operacao.ente, data),
        tipo_documento: operacao.tipo_documento,
    };
    Ok(Sessao { contexto, documento, totais: Totais::default() })
}

fn localizar<'a>(base: &'a Base, operacao: &OperacaoLida) -> Resultado<Local<'a>> {
    let codigo = operacao.municipio.to_string();
    let sigla = match &operacao.uf {
        Some(sigla) => sigla.clone(),
        None => sigla_do_municipio(base, &codigo)?,
    };
    let estado = uf_da_sigla(base, &sigla)?;
    exigir_municipio_da_uf(base, &codigo, &sigla, |do_municipio| do_municipio == estado.codigo)?;
    Ok(Local { uf: &estado.codigo, municipio: codigo })
}

fn sigla_do_municipio(base: &Base, codigo: &str) -> Resultado<String> {
    let municipio = exigir_municipio(base, codigo)?;
    let estado = base.tabelas.ufs.todas().find(|estado| estado.codigo == municipio.uf);
    estado.map(|estado| estado.sigla.clone()).ok_or_else(|| municipio_nao_encontrado(base, codigo))
}

fn redutor_de_compra(base: &Base, ente: Option<u8>, data: &str) -> Option<Decimal> {
    if ente.is_none() {
        return Some(Decimal::default());
    }
    let redutor = base.tabelas.redutores_compra_governamental.todas().find(|redutor| redutor.vigente(data));
    redutor.map(|redutor| redutor.valor.clone())
}

impl Sessao<'_> {
    pub(crate) fn item(&mut self, item: &ItemLido) -> Resultado<Json> {
        let mut totais = self.totais.clone();
        let tributos = processar(&self.contexto, item, self.documento.as_ref(), &mut totais)?;
        self.totais = totais;
        Ok(tributos)
    }

    pub(crate) fn oper(&self, operacao: &OperacaoLida) -> Resultado<Option<Json>> {
        if !operacao.compra_governamental {
            return Ok(None);
        }
        let compra = objeto(vec![
            ("tpEnteGov", operacao.ente.map(|ente| Json::Num(ente.to_string()))),
            ("pRedutor", Some(aliquota(self.contexto.redutor()?))),
            ("tpOperGov", operacao.tipo_operacao.map(|tipo| Json::Num(tipo.to_string()))),
        ]);
        Ok(Some(objeto(vec![("gCompraGov", Some(compra))])))
    }

    pub(crate) fn total(&self) -> Json {
        self.totais.json()
    }
}
