use super::aliquotas::{ALIQUOTAS_EFETIVAS, ParDeAliquotas};
use super::atividade::{Atividade, AtividadeConhecida};
use super::coletor::{ALIQUOTA_CBS, ALIQUOTA_IBS, CampoNumerico, Coletor};
use super::entrada::ItemLido;
use super::escolha::{AnexoAplicado, Escolha, Fatos, MotivoDaEscolha, PAR_UNICO, SEM_REDISTRIBUICAO, escolher};
use super::iss;
use super::operacao::LinhaDoContribuinte;
use super::regime::Vocabulario;
use crate::decimal::Decimal;
use crate::json::Json;

#[derive(Clone, Copy)]
pub(super) struct Exigencia {
    pub(super) cbs: bool,
    pub(super) ibs: bool,
}

#[derive(Default)]
pub(super) struct AliquotasResolvidas {
    pub(super) aliquotas: ParDeAliquotas,
    pub(super) resolucao: Option<Json>,
}

pub(super) struct Resolucao<'a> {
    atividade: Option<&'a str>,
    anexo: Option<&'a str>,
    tipo: Option<&'a str>,
    regra: Option<&'a str>,
    aliquotas: ParDeAliquotas,
    motivo: MotivoDaEscolha,
    avisos: Vec<String>,
}

impl<'a> Resolucao<'a> {
    pub(super) fn sem_escolha(atividade: Option<&'a str>, motivo: MotivoDaEscolha) -> Self {
        Self {
            atividade,
            anexo: None,
            tipo: None,
            regra: None,
            aliquotas: ParDeAliquotas::default(),
            motivo,
            avisos: Vec::new(),
        }
    }

    pub(super) fn json(self, numero: Option<i32>) -> Json {
        let texto = |valor: Option<&str>| valor.map_or(Json::Nulo, Json::texto);
        let decimal = |valor: Option<Decimal>| valor.map_or(Json::Nulo, |valor| Json::Texto(valor.texto()));
        let campos = [
            ("numero", numero.map_or(Json::Nulo, |numero| Json::Num(numero.to_string()))),
            ("cAtivSN", texto(self.atividade)),
            ("anexoAplicado", texto(self.anexo)),
            ("tipoAliquota", texto(self.tipo)),
            ("regraAliquota", texto(self.regra)),
            ("pIBSSN", decimal(self.aliquotas.p_ibs)),
            ("pCBSSN", decimal(self.aliquotas.p_cbs)),
            ("motivo", Json::texto(self.motivo.codigo())),
            ("avisos", Json::Lista(self.avisos.into_iter().map(Json::Texto).collect())),
        ];
        Json::Obj(campos.into_iter().map(|(nome, valor)| (nome.to_string(), valor)).collect())
    }
}

pub(super) fn aliquotas_da_linha(
    item: &ItemLido,
    atividade: &Atividade,
    exigencia: Exigencia,
    linha: &LinhaDoContribuinte,
    coletor: &mut Coletor,
) -> AliquotasResolvidas {
    let Atividade::Conhecida(conhecida) = atividade else {
        let resolucao = Resolucao::sem_escolha(atividade.codigo(), MotivoDaEscolha::AtividadeDesconhecida);
        return AliquotasResolvidas { resolucao: Some(resolucao.json(item.numero)), ..Default::default() };
    };
    let mut fatos = linha.fatos.clone();
    let mut avisos = avaliar_iss(item, conhecida, &mut fatos, coletor);
    let escolha = escolher(coletor.contexto, conhecida, &linha.aliquotas, &fatos);
    match &escolha {
        Escolha::FatorRAusente => exigir_fator_r(&conhecida.codigo, coletor),
        Escolha::NoAnexo(aplicado) => {
            if aplicado.sem_redistribuicao_ausente {
                avisos.push(aviso_de_par_ausente(aplicado.sigla));
            }
            exigir_na_linha(aplicado, exigencia, coletor);
        }
        Escolha::AtividadeInadmissivel | Escolha::AtividadeSemAnexo => {}
    }
    let aliquotas = escolha.aliquotas();
    let resolucao = Resolucao {
        atividade: Some(&conhecida.codigo),
        anexo: escolha.anexo(),
        tipo: escolha.tipo(),
        regra: escolha.regra(),
        aliquotas: aliquotas.clone(),
        motivo: escolha.motivo(),
        avisos,
    };
    AliquotasResolvidas { aliquotas, resolucao: Some(resolucao.json(item.numero)) }
}

fn avaliar_iss(
    item: &ItemLido,
    atividade: &AtividadeConhecida,
    fatos: &mut Fatos,
    coletor: &mut Coletor,
) -> Vec<String> {
    if !atividade.admissivel {
        return Vec::new();
    }
    let nfse = coletor.contexto.vocabulario == Some(Vocabulario::Nfse);
    let avaliacao = iss::avaliar(nfse, atividade.linha, item, fatos);
    for recusa in avaliacao.recusas {
        coletor.erro(recusa.codigo, recusa.campo, &recusa.detalhe);
    }
    avaliacao.avisos
}

fn exigir_fator_r(atividade: &str, coletor: &mut Coletor) {
    let detalhe = format!("O fatorR é exigido: a atividade {atividade} é sujeita ao fator \"r\" (Anexo III ou V).");
    coletor.no_ponteiro("VSN-040", &format!("#/{ALIQUOTAS_EFETIVAS}/fatorR"), &detalhe);
}

fn aviso_de_par_ausente(anexo: &str) -> String {
    format!(
        "Par sem redistribuição do ISS ausente no anexo {anexo}; aplicado o par com redistribuição, igual quando o \
         ISS não passa do teto."
    )
}

fn exigir_na_linha(aplicado: &AnexoAplicado, exigencia: Exigencia, coletor: &mut Coletor) {
    let par = aplicado.par.as_ref();
    if exigencia.cbs && par.is_none_or(|par| par.p_cbs.is_none()) {
        recusar_aliquota_ausente(aplicado, &ALIQUOTA_CBS, coletor);
    }
    if exigencia.ibs && par.is_none_or(|par| par.p_ibs.is_none()) {
        recusar_aliquota_ausente(aplicado, &ALIQUOTA_IBS, coletor);
    }
}

fn recusar_aliquota_ausente(aplicado: &AnexoAplicado, aliquota: &CampoNumerico, coletor: &mut Coletor) {
    let AnexoAplicado { sigla, iss, caminho, sem_redistribuicao_ausente, .. } = aplicado;
    let campo = aliquota.campo;
    let complemento = if iss.tipo == PAR_UNICO {
        String::new()
    } else {
        let sem = iss.tipo == SEM_REDISTRIBUICAO && !sem_redistribuicao_ausente;
        format!(" (par {} redistribuição do ISS, regra {})", if sem { "sem" } else { "com" }, iss.regra)
    };
    let detalhe = format!(
        "A alíquota {campo} do anexo {sigla}{complemento} é exigida para o cálculo do item e não está na linha de \
         alíquotas."
    );
    coletor.no_ponteiro(aliquota.ausente, &format!("#/{ALIQUOTAS_EFETIVAS}/{caminho}/{campo}"), &detalhe);
}
