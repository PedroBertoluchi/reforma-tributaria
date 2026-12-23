use crate::erro::{ErroDeCalculo, Resultado};
use crate::tabelas::{Base, MunicipioIbge, UnidadeFederativa};

pub(crate) const UNIAO: u8 = 1;

pub(crate) fn municipio_nao_encontrado(base: &Base, codigo: &str) -> ErroDeCalculo {
    base.recusa("MunicipioNaoEncontrado", &[codigo])
}

pub(crate) fn uf_da_sigla<'a>(base: &'a Base, sigla: &str) -> Resultado<&'a UnidadeFederativa> {
    let estado = base.tabelas.ufs.por(&sigla.to_uppercase()).next();
    estado.ok_or_else(|| base.recusa("UfNaoEncontrada", &[sigla]))
}

pub(crate) fn exigir_municipio<'a>(base: &'a Base, codigo: &str) -> Resultado<&'a MunicipioIbge> {
    base.tabelas.municipios.por(codigo).next().ok_or_else(|| municipio_nao_encontrado(base, codigo))
}

pub(crate) fn exigir_municipio_da_uf(
    base: &Base,
    codigo: &str,
    sigla: &str,
    e_da_uf: impl FnOnce(&str) -> bool,
) -> Resultado<()> {
    let municipio = exigir_municipio(base, codigo)?;
    if e_da_uf(&municipio.uf) { Ok(()) } else { Err(base.recusa("MunicipioNaoPertencente", &[codigo, sigla])) }
}
