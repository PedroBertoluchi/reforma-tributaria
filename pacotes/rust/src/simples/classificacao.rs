use super::campos::{aparado, informado};
use super::catalogo::recente;
use super::coletor::Coletor;
use super::operacao::Contexto;
use super::regime::Vocabulario;
use crate::tabelas::{ClassificacaoTributaria, TipoDeReceita, Vigente};
use crate::tributo::Tributo;

const CAMPO: &str = "cClassTrib";

#[derive(Clone, Copy)]
pub(super) struct Classificada<'a> {
    pub(super) classificacao: &'a ClassificacaoTributaria,
    pub(super) receita: Option<&'a TipoDeReceita>,
}

pub(super) fn nao_implementado(contexto: &Contexto, codigo: &str) -> bool {
    let (base, data) = (contexto.nucleo, contexto.data.as_str());
    com_cbs(contexto, codigo).filter(|classificacao| classificacao.vigente(data)).any(|classificacao| {
        base.tabelas.tratamentos_classificacoes.por(&classificacao.id).filter(|vinculo| vinculo.vigente(data)).any(
            |vinculo| {
                base.tabelas
                    .tratamentos
                    .por(&vinculo.tratamento)
                    .any(|tratamento| tratamento.possui_ajuste && tratamento.vigente(data))
            },
        )
    })
}

pub(super) fn classificar<'a>(
    contexto: &Contexto<'a>,
    texto: &Option<String>,
    coletor: &mut Coletor,
) -> Option<Classificada<'a>> {
    let Some(codigo) = informado(texto).map(aparado) else {
        coletor.erro(
            "VSN-020",
            CAMPO,
            "O código de classificação tributária (cClassTrib) é obrigatório e não foi informado.",
        );
        return None;
    };
    let (data, tp_doc) = (contexto.data.as_str(), contexto.tp_doc);
    let vigentes = com_cbs(contexto, codigo).filter(|classificacao| classificacao.vigente(data));
    let Some(classificacao) = recente(vigentes) else {
        let detalhe = format!(
            "O cClassTrib '{codigo}' não existe ou não está vigente na data '{data}': o tpRBSN não pôde ser \
             determinado."
        );
        coletor.erro("VSN-021", CAMPO, &detalhe);
        return None;
    };
    if !admitida_no_documento(contexto, codigo) {
        let detalhe = format!("O cClassTrib '{codigo}' não é admissível para o tipo de documento fiscal {tp_doc}.");
        coletor.erro("VSN-022", CAMPO, &detalhe);
        return None;
    }
    let tp_rbsn = classificacao.tp_rbsn.as_str();
    let receita = tipo_receita(contexto, tp_rbsn);
    if receita.is_none() {
        let detalhe = format!(
            "Não há parametrização de efeito vigente para o tipo de receita bruta tpRBSN={tp_rbsn} na data '{data}'."
        );
        coletor.erro("VSN-026", CAMPO, &detalhe);
    }
    Some(Classificada { classificacao, receita })
}

fn com_cbs<'a>(contexto: &Contexto<'a>, codigo: &str) -> impl Iterator<Item = &'a ClassificacaoTributaria> {
    contexto.nucleo.tabelas.classificacoes.por(codigo).filter(|classificacao| tributa_cbs(contexto, classificacao))
}

fn tributa_cbs(contexto: &Contexto, classificacao: &ClassificacaoTributaria) -> bool {
    contexto
        .nucleo
        .tabelas
        .tributos_situacoes
        .por(Tributo::Cbs.id())
        .any(|vinculo| vinculo.situacao == classificacao.situacao)
}

fn admitida_no_documento(contexto: &Contexto, codigo: &str) -> bool {
    let (tabelas, data) = (&contexto.nucleo.tabelas, contexto.data.as_str());
    let tipo_doc = contexto.tp_doc.to_string();
    com_cbs(contexto, codigo).any(|classificacao| {
        tabelas.tipos_dfe_classificacoes.por(&classificacao.id).any(|vinculo| {
            vinculo.vigente(data)
                && tabelas.tipos_dfe.por(&tipo_doc).any(|tipo| tipo.id == vinculo.tipo_dfe && tipo.vigente(data))
        })
    })
}

fn tipo_receita<'a>(contexto: &Contexto<'a>, codigo: &str) -> Option<&'a TipoDeReceita> {
    let vocabulario = contexto.vocabulario.map(Vocabulario::codigo);
    let precedencia = |receita: &'a TipoDeReceita| (receita.vocabulario_regime.is_some(), receita.inicio.as_str());
    contexto
        .catalogo
        .dados
        .tipos_receita_bruta
        .vigentes(&contexto.data)
        .filter(|receita| {
            let proprio = receita.vocabulario_regime.as_deref();
            receita.cd == codigo && (proprio.is_none() || proprio == vocabulario)
        })
        .reduce(|atual, outra| if precedencia(outra) > precedencia(atual) { outra } else { atual })
}
