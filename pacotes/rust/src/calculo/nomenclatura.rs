use super::documento::Documento;
use super::item::em_branco;
use super::sessao::Contexto;
use crate::entrada::ItemLido;
use crate::erro::{ErroDeCalculo, Resultado};
use crate::nomenclatura::{FalhaDeNomenclatura, Informada, Nomenclatura, RegraDoDocumento, Vinculo};
use crate::tabelas::{Base, ClassificacaoTributaria};
use crate::tributo::Tributo;

const EXIGEM_NFE_OU_NFSE: [&str; 2] = ["200038", "515001"];

pub(crate) fn anexo_aceita(
    base: &Base,
    nomenclatura: Nomenclatura,
    codigo: &str,
    classificacao: &ClassificacaoTributaria,
    data: &str,
) -> bool {
    Vinculo { base, classificacao, data }.criticar(nomenclatura, codigo).is_ok()
}

pub(super) fn informada(item: &ItemLido) -> Informada<'_> {
    Informada {
        ncm: item.ncm.as_deref().filter(|ncm| !em_branco(Some(ncm))),
        nbs: item.nbs.as_deref().filter(|nbs| !em_branco(Some(nbs))),
    }
}

pub(super) fn validar_nomenclatura(
    contexto: &Contexto,
    classificacao: &ClassificacaoTributaria,
    item: &ItemLido,
    documento: Option<&Documento>,
) -> Resultado<()> {
    let vinculo = Vinculo { base: contexto.base, classificacao, data: contexto.data };
    let validada = match documento {
        Some(documento) => {
            let regra = RegraDoDocumento { sigla: &documento.sigla, exigem_nfe_ou_nfse: &EXIGEM_NFE_OU_NFSE };
            vinculo.validar_no_documento(&regra, informada(item))
        }
        None => validar_sem_documento(&vinculo, informada(item)),
    };
    validada.map_err(|falha| traduzir(contexto.base, classificacao, falha))
}

fn validar_sem_documento<'a>(vinculo: &Vinculo, informada: Informada<'a>) -> Result<(), FalhaDeNomenclatura<'a>> {
    match (informada.ncm, informada.nbs) {
        (None, None) => {
            vinculo.validar_aplicavel(Nomenclatura::Ncm, "")?;
            vinculo.validar_aplicavel(Nomenclatura::Nbs, "")
        }
        (Some(ncm), None) => vinculo.validar_aplicavel(Nomenclatura::Ncm, ncm),
        (None, Some(nbs)) => vinculo.validar_aplicavel(Nomenclatura::Nbs, nbs),
        (Some(_), Some(_)) => Ok(()),
    }
}

fn traduzir(base: &Base, classificacao: &ClassificacaoTributaria, falha: FalhaDeNomenclatura) -> ErroDeCalculo {
    let classificacao = classificacao.codigo.as_str();
    match falha {
        FalhaDeNomenclatura::Incompleta(Nomenclatura::Ncm) => base.recusa("NcmCompletoNaoInformado", &[]),
        FalhaDeNomenclatura::Incompleta(Nomenclatura::Nbs) => base.recusa("NbsCompletoNaoInformado", &[]),
        FalhaDeNomenclatura::NaoVinculada { nomenclatura, codigo } => {
            let excecao = match nomenclatura {
                Nomenclatura::Ncm => "NcmNaoVinculada",
                Nomenclatura::Nbs => "NbsNaoVinculada",
            };
            base.recusa(excecao, &[codigo, classificacao, Tributo::Cbs.descricao()])
        }
        FalhaDeNomenclatura::Incompativel { nomenclatura, sigla } => {
            base.recusa("NomenclaturaIncompativelTipoDfe", &[nomenclatura.nome(), classificacao, sigla])
        }
        FalhaDeNomenclatura::Obrigatoria { sigla } => {
            base.recusa("NomenclaturaObrigatoriaNaoInformada", &[classificacao, sigla])
        }
    }
}
