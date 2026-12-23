use super::operacao::Contexto;
use crate::nomenclatura::{FalhaDeNomenclatura, Informada, Nomenclatura, RegraDoDocumento, Vinculo};
use crate::tabelas::{Base, ClassificacaoTributaria};

const EXIGEM_NFE_OU_NFSE: &[&str] = &["200038"];

pub(super) struct Falha {
    pub(super) codigo: &'static str,
    pub(super) campo: Option<&'static str>,
    pub(super) mensagem: String,
}

struct Codigos {
    incompleta: &'static str,
    nao_vinculada: &'static str,
    nao_encontrada: &'static str,
}

const fn codigos(nomenclatura: Nomenclatura) -> Codigos {
    match nomenclatura {
        Nomenclatura::Ncm => Codigos { incompleta: "VSN-042", nao_vinculada: "VSN-047", nao_encontrada: "VSN-049" },
        Nomenclatura::Nbs => Codigos { incompleta: "VSN-043", nao_vinculada: "VSN-048", nao_encontrada: "VSN-050" },
    }
}

pub(super) fn informada<'a>(ncm: Option<&'a str>, nbs: Option<&'a str>, ncm_zero: bool) -> Informada<'a> {
    let preenchido = |codigo: Option<&'a str>| codigo.filter(|codigo| !codigo.is_empty());
    let ncm = ncm.filter(|codigo| !(ncm_zero && matches!(*codigo, "00" | "00000000")));
    Informada { ncm: preenchido(ncm), nbs: preenchido(nbs) }
}

pub(super) fn estrutura(base: &Base, informada: Informada, data: &str) -> Result<(), Falha> {
    let Informada { ncm, nbs } = informada;
    if ncm.is_some() && nbs.is_some() {
        return Err(Falha {
            codigo: "VSN-041",
            campo: Some(Nomenclatura::Ncm.campo()),
            mensagem: "Não é permitido informar NCM e NBS simultaneamente para um item".into(),
        });
    }
    let codigos_informados = [(ncm, Nomenclatura::Ncm), (nbs, Nomenclatura::Nbs)];
    for (codigo, nomenclatura) in codigos_informados {
        if codigo.is_some_and(|codigo| !formato_valido(nomenclatura, codigo)) {
            return Err(fora_do_formato(nomenclatura));
        }
    }
    for (codigo, nomenclatura) in codigos_informados {
        let existe = |codigo: &str| nomenclatura.cadastro(base).vigente(codigo, data).is_some();
        if let Some(codigo) = codigo.filter(|codigo| !existe(codigo)) {
            return Err(nao_encontrada(nomenclatura, codigo, data));
        }
    }
    Ok(())
}

fn formato_valido(nomenclatura: Nomenclatura, codigo: &str) -> bool {
    codigo.len() == nomenclatura.tamanho() && codigo.bytes().all(|byte| byte.is_ascii_digit())
}

fn fora_do_formato(nomenclatura: Nomenclatura) -> Falha {
    let mensagem = format!(
        "O {} deve conter exclusivamente {} dígitos ASCII, sem espaços ou símbolos.",
        nomenclatura.nome(),
        nomenclatura.tamanho()
    );
    Falha { codigo: "VSN-051", campo: Some(nomenclatura.campo()), mensagem }
}

fn nao_encontrada(nomenclatura: Nomenclatura, codigo: &str, data: &str) -> Falha {
    Falha {
        codigo: codigos(nomenclatura).nao_encontrada,
        campo: Some(nomenclatura.campo()),
        mensagem: format!("{} de código {codigo} não encontrada para a data {data}", nomenclatura.nome()),
    }
}

pub(super) fn por_classificacao(
    contexto: &Contexto,
    classificacao: &ClassificacaoTributaria,
    informada: Informada,
) -> Result<(), Falha> {
    let vinculo = Vinculo { base: contexto.nucleo, classificacao, data: &contexto.data };
    let documento =
        RegraDoDocumento { sigla: &contexto.tipo_de_documento.sigla, exigem_nfe_ou_nfse: EXIGEM_NFE_OU_NFSE };
    vinculo.validar_no_documento(&documento, informada).map_err(|falha| traduzir(falha, classificacao, informada))
}

fn traduzir(falha: FalhaDeNomenclatura, classificacao: &ClassificacaoTributaria, informada: Informada) -> Falha {
    let classificacao = classificacao.codigo.as_str();
    match falha {
        FalhaDeNomenclatura::Incompleta(nomenclatura) => Falha {
            codigo: codigos(nomenclatura).incompleta,
            campo: Some(nomenclatura.campo()),
            mensagem: format!("{} completo não informado", nomenclatura.nome()),
        },
        FalhaDeNomenclatura::NaoVinculada { nomenclatura, codigo } => Falha {
            codigo: codigos(nomenclatura).nao_vinculada,
            campo: Some(nomenclatura.campo()),
            mensagem: format!(
                "{} de código {codigo} não vinculada à Classificação Tributária de código {classificacao} (CBS e IBS)",
                nomenclatura.nome()
            ),
        },
        FalhaDeNomenclatura::Incompativel { nomenclatura, sigla } => Falha {
            codigo: "VSN-045",
            campo: campo_informado(informada),
            mensagem: format!(
                "{} não permitida para a Classificação Tributária de código {classificacao} no tipo de documento \
                 {sigla}",
                nomenclatura.nome()
            ),
        },
        FalhaDeNomenclatura::Obrigatoria { sigla } => Falha {
            codigo: "VSN-044",
            campo: None,
            mensagem: format!(
                "A Classificação Tributária de código {classificacao} exige NCM ou NBS completo para o tipo de \
                 documento {sigla}"
            ),
        },
    }
}

fn campo_informado(informada: Informada) -> Option<&'static str> {
    let ncm = informada.ncm.map(|_| Nomenclatura::Ncm.campo());
    ncm.or_else(|| informada.nbs.map(|_| Nomenclatura::Nbs.campo()))
}
