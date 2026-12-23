use super::campos::{aparado, informado};
use super::catalogo::recente;
use super::coletor::Coletor;
use super::operacao::Contexto;
use crate::json::Json;
use crate::tabelas::{AtividadeDoSimples, TipoDeReceita, Vigente};

pub(super) struct AtividadeConhecida<'a> {
    pub(super) codigo: String,
    pub(super) linha: &'a AtividadeDoSimples,
    pub(super) admissivel: bool,
}

pub(super) enum Atividade<'a> {
    NaoInformada,
    Desconhecida(String),
    Conhecida(AtividadeConhecida<'a>),
}

impl Atividade<'_> {
    pub(super) fn codigo(&self) -> Option<&str> {
        match self {
            Self::NaoInformada => None,
            Self::Desconhecida(codigo) => Some(codigo),
            Self::Conhecida(conhecida) => Some(&conhecida.codigo),
        }
    }
}

pub(super) fn codigo_atividade(contexto: &Contexto, texto: &Option<String>) -> Option<String> {
    let codigo = aparado(informado(texto)?);
    let um_digito = codigo.len() == 1 && codigo.bytes().all(|byte| byte.is_ascii_digit());
    Some(if contexto.vocabulario.is_some() && um_digito { format!("0{codigo}") } else { codigo.to_string() })
}

pub(super) fn atividade<'a>(
    contexto: &Contexto<'a>,
    texto: &Option<String>,
    receita: Option<&TipoDeReceita>,
    coletor: &mut Coletor,
) -> Atividade<'a> {
    let Some(codigo) = codigo_atividade(contexto, texto) else { return Atividade::NaoInformada };
    let data = contexto.data.as_str();
    let atividades = contexto.catalogo.dados.atividades.vigentes(data);
    let vigentes_do_codigo = atividades.filter(|atividade| atividade.cativsn == codigo);
    let Some(linha) = recente(vigentes_do_codigo) else { return Atividade::Desconhecida(codigo) };
    let admissivel = admissivel_no_documento(contexto, linha);
    let vedada = |receita: &TipoDeReceita| linha.in_nao_tributavel && receita.in_vedado_nao_tributavel;
    if let Some(receita) = receita.filter(|receita| admissivel && vedada(receita)) {
        let detalhe = format!(
            "O código de atividade '{codigo}' (Operações não Tributáveis) é incompatível com cClassTrib de tpRBSN={}.",
            receita.cd
        );
        coletor.erro("VSN-023", "cAtivSN", &detalhe);
    }
    Atividade::Conhecida(AtividadeConhecida { codigo, linha, admissivel })
}

fn admissivel_no_documento(contexto: &Contexto, atividade: &AtividadeDoSimples) -> bool {
    let data = contexto.data.as_str();
    let tipo_doc = contexto.tp_doc.to_string();
    contexto.catalogo.dados.tipos_dfe_atividades.vigentes(data).any(|vinculo| {
        vinculo.atsn_id == atividade.id
            && contexto
                .nucleo
                .tabelas
                .tipos_dfe
                .por(&tipo_doc)
                .any(|tipo| tipo.id == vinculo.tpdf_id && tipo.vigente(data))
    })
}

pub(super) fn motivo(contexto: &Contexto, atividade: &Atividade) -> Option<Json> {
    let catalogo = contexto.catalogo;
    match atividade {
        Atividade::NaoInformada => Some(catalogo.motivo("CATIVSN_AUSENTE", &[])),
        Atividade::Desconhecida(codigo) => Some(catalogo.motivo("CATIVSN_DESCONHECIDO", &[codigo])),
        Atividade::Conhecida(conhecida) => (!conhecida.admissivel).then(|| {
            let sigla = contexto.tipo_de_documento.sigla.as_str();
            let documento = if sigla.is_empty() { "informado" } else { sigla };
            let argumentos = [conhecida.codigo.as_str(), documento, &contexto.tp_doc.to_string()];
            catalogo.motivo("CATIVSN_INADMISSIVEL_NO_DOCUMENTO", &argumentos)
        }),
    }
}
