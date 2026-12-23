use super::aliquotas::{Anexo, Linhas, ParDeAliquotas, SEM_REDISTRIBUICAO_ISS};
use super::atividade::AtividadeConhecida;
use super::operacao::Contexto;
use crate::decimal::Decimal;
use crate::tabelas::{AtividadeDoSimples, SituacaoDoIss};

pub(super) const SEM_REDISTRIBUICAO: &str = "SEM_REDISTRIBUICAO";
pub(super) const PAR_UNICO: &str = "PAR_UNICO";

#[derive(PartialEq, Eq, PartialOrd, Ord)]
struct Precedencia {
    ordem: i64,
    id: i64,
}

#[derive(Default, Clone)]
pub(super) struct Fatos(Vec<(&'static str, i32)>);

impl Fatos {
    pub(super) fn colocar(&mut self, campo: &'static str, valor: Option<i32>) {
        if let Some(valor) = valor {
            self.0.push((campo, valor));
        }
    }

    fn valor(&self, campo: &str) -> Option<i32> {
        self.0.iter().find(|(nome, _)| *nome == campo).map(|(_, valor)| *valor)
    }
}

#[derive(Clone, Copy)]
pub(super) enum MotivoDaEscolha {
    Resolvida,
    AnexoSemAliquota,
    AtividadeInadmissivel,
    AtividadeSemAnexo,
    FatorRAusente,
    AtividadeDesconhecida,
    ItemNaoImplementado,
}

impl MotivoDaEscolha {
    pub(super) const fn codigo(self) -> &'static str {
        match self {
            Self::Resolvida => "RESOLVIDA",
            Self::AnexoSemAliquota => "ANEXO_SEM_ALIQUOTA",
            Self::AtividadeInadmissivel => "ATIVIDADE_INADMISSIVEL_NO_DOCUMENTO",
            Self::AtividadeSemAnexo => "ATIVIDADE_SEM_ANEXO",
            Self::FatorRAusente => "FATOR_R_AUSENTE",
            Self::AtividadeDesconhecida => "ATIVIDADE_DESCONHECIDA",
            Self::ItemNaoImplementado => "ITEM_NAO_IMPLEMENTADO",
        }
    }
}

#[derive(Clone, Copy)]
pub(super) struct RegraDeIss<'a> {
    pub(super) regra: &'a str,
    pub(super) tipo: &'a str,
}

impl RegraDeIss<'static> {
    const fn sem_redistribuicao(regra: &'static str) -> Self {
        Self { regra, tipo: SEM_REDISTRIBUICAO }
    }
}

pub(super) struct AnexoAplicado<'a> {
    pub(super) sigla: &'a str,
    pub(super) iss: RegraDeIss<'a>,
    pub(super) par: Option<ParDeAliquotas>,
    pub(super) caminho: String,
    pub(super) sem_redistribuicao_ausente: bool,
}

pub(super) enum Escolha<'a> {
    AtividadeInadmissivel,
    AtividadeSemAnexo,
    FatorRAusente,
    NoAnexo(AnexoAplicado<'a>),
}

impl Escolha<'_> {
    pub(super) fn motivo(&self) -> MotivoDaEscolha {
        match self {
            Self::AtividadeInadmissivel => MotivoDaEscolha::AtividadeInadmissivel,
            Self::AtividadeSemAnexo => MotivoDaEscolha::AtividadeSemAnexo,
            Self::FatorRAusente => MotivoDaEscolha::FatorRAusente,
            Self::NoAnexo(aplicado) if aplicado.par.as_ref().is_some_and(|par| par.p_cbs.is_some()) => {
                MotivoDaEscolha::Resolvida
            }
            Self::NoAnexo(_) => MotivoDaEscolha::AnexoSemAliquota,
        }
    }

    pub(super) fn anexo(&self) -> Option<&str> {
        match self {
            Self::NoAnexo(aplicado) => Some(aplicado.sigla),
            _ => None,
        }
    }

    pub(super) fn tipo(&self) -> Option<&str> {
        match self {
            Self::AtividadeSemAnexo => Some("SEM_ALIQUOTA"),
            Self::NoAnexo(aplicado) => Some(aplicado.iss.tipo),
            Self::AtividadeInadmissivel | Self::FatorRAusente => None,
        }
    }

    pub(super) fn regra(&self) -> Option<&str> {
        match self {
            Self::AtividadeInadmissivel => Some("DOCUMENTO"),
            Self::AtividadeSemAnexo => Some("ATIVIDADE_NAO_TRIBUTADA"),
            Self::NoAnexo(aplicado) => Some(aplicado.iss.regra),
            Self::FatorRAusente => None,
        }
    }

    pub(super) fn aliquotas(&self) -> ParDeAliquotas {
        match self {
            Self::AtividadeSemAnexo => {
                ParDeAliquotas { p_cbs: Some(Decimal::default()), p_ibs: Some(Decimal::default()) }
            }
            Self::NoAnexo(aplicado) => aplicado.par.clone().unwrap_or_default(),
            Self::AtividadeInadmissivel | Self::FatorRAusente => ParDeAliquotas::default(),
        }
    }
}

pub(super) fn escolher<'a>(
    contexto: &Contexto<'a>,
    atividade: &AtividadeConhecida<'a>,
    linhas: &Linhas,
    fatos: &Fatos,
) -> Escolha<'a> {
    if !atividade.admissivel {
        return Escolha::AtividadeInadmissivel;
    }
    let linha = atividade.linha;
    let sigla = match (linha.anexo_com_fator_r.as_deref(), linha.anexo_sem_fator_r.as_deref()) {
        (None, None) => return Escolha::AtividadeSemAnexo,
        (Some(com_fator), sem_fator) => match linhas.fator_r {
            None => return Escolha::FatorRAusente,
            Some(true) => com_fator,
            Some(false) => sem_fator.unwrap_or(""),
        },
        (None, Some(sem_fator)) => sem_fator,
    };
    let iss = if matches!(sigla, "III" | "IV" | "V") {
        regra_de_iss(contexto, linha, linhas.impedimento, fatos)
    } else {
        RegraDeIss { regra: "ANEXO_SEM_ISS", tipo: PAR_UNICO }
    };
    Escolha::NoAnexo(aplicar(sigla, iss, linhas.anexo(sigla)))
}

fn regra_de_iss<'a>(
    contexto: &Contexto<'a>,
    atividade: &AtividadeDoSimples,
    impedimento: bool,
    fatos: &Fatos,
) -> RegraDeIss<'a> {
    let fora_do_simples = "ISS_FORA_DO_SIMPLES";
    if impedimento {
        return RegraDeIss::sem_redistribuicao(fora_do_simples);
    }
    if let Some(iss) = situacao(contexto, fora_do_simples, fatos) {
        return iss;
    }
    if !atividade.in_iss_no_simples {
        return RegraDeIss::sem_redistribuicao("ATIVIDADE_SEM_ISS");
    }
    ["ISS_NAO_INCIDE", "ISENCAO_MUNICIPAL", "ISS_RETIDO"]
        .into_iter()
        .find_map(|regra| situacao(contexto, regra, fatos))
        .unwrap_or(RegraDeIss { regra: "PADRAO", tipo: "COM_REDISTRIBUICAO" })
}

fn precedencia(situacao: &SituacaoDoIss) -> Precedencia {
    Precedencia { ordem: situacao.ordem, id: situacao.id }
}

fn situacao<'a>(contexto: &Contexto<'a>, regra: &str, fatos: &Fatos) -> Option<RegraDeIss<'a>> {
    contexto
        .catalogo
        .dados
        .situacoes_iss_par_aliquota
        .vigentes(&contexto.data)
        .filter(|situacao| situacao.regra == regra && fatos.valor(&situacao.campo) == Some(situacao.valor))
        .min_by_key(|situacao| precedencia(situacao))
        .map(|situacao| RegraDeIss { regra: &situacao.regra, tipo: &situacao.tipo_aliquota })
}

fn aplicar<'a>(sigla: &'a str, iss: RegraDeIss<'a>, anexo: Option<&Anexo>) -> AnexoAplicado<'a> {
    let caminho = format!("anexo{sigla}");
    let pede_sem_redistribuicao = iss.tipo == SEM_REDISTRIBUICAO;
    let sem_redistribuicao =
        anexo.and_then(|anexo| anexo.sem_redistribuicao.clone()).filter(|_| pede_sem_redistribuicao);
    match sem_redistribuicao {
        Some(par) => AnexoAplicado {
            sigla,
            iss,
            par: Some(par),
            caminho: format!("{caminho}/{SEM_REDISTRIBUICAO_ISS}"),
            sem_redistribuicao_ausente: false,
        },
        None => AnexoAplicado {
            sigla,
            iss,
            par: anexo.map(|anexo| anexo.par.clone()),
            caminho,
            sem_redistribuicao_ausente: pede_sem_redistribuicao,
        },
    }
}
