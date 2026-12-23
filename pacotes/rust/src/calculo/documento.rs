use super::sessao::Contexto;
use crate::erro::Resultado;
use crate::nomenclatura::{FamiliaDeDfe, normalizar_sigla};
use crate::tabelas::{Base, ClassificacaoTributaria, Vigente};
use crate::tributo::Tributo;

pub(super) struct Documento {
    id: String,
    pub(super) tipo: String,
    pub(super) sigla: String,
    pub(super) de_mercadoria: bool,
    pub(super) ncm_zero: bool,
}

impl Documento {
    pub(super) fn exigir_vinculo(&self, contexto: &Contexto, classificacao: &ClassificacaoTributaria) -> Resultado<()> {
        let vinculada = contexto
            .base
            .tabelas
            .tipos_dfe_classificacoes
            .por(&classificacao.id)
            .any(|vinculo| vinculo.vigente(contexto.data) && vinculo.tipo_dfe == self.id);
        if vinculada {
            return Ok(());
        }
        let argumentos = [classificacao.codigo.as_str(), &self.tipo, Tributo::Cbs.descricao()];
        Err(contexto.base.recusa("ClassificacaoTributariaNaoVinculadaTipoDfe", &argumentos))
    }
}

pub(super) fn abrir_documento(base: &Base, tipo: u64, data: &str) -> Resultado<Documento> {
    let tipo = tipo.to_string();
    let linha = base
        .tabelas
        .tipos_dfe
        .vigente(&tipo, data)
        .ok_or_else(|| base.recusa("TipoDfeNaoEncontrado", &[&tipo, data]))?;
    let sigla = linha.sigla.as_str();
    if !linha.possui_tratamento {
        return Err(base.recusa("TipoDfeNaoTratado", &[&tipo, sigla]));
    }
    Ok(Documento {
        id: linha.id.clone(),
        sigla: sigla.into(),
        de_mercadoria: FamiliaDeDfe::de(&normalizar_sigla(sigla)) == FamiliaDeDfe::Mercadoria,
        ncm_zero: linha.permite_ncm_zero,
        tipo,
    })
}
