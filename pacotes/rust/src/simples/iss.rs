use super::aliquotas::Fatos;
use super::entrada::Item;
use super::operacao::{branco, inteiro};
use crate::tabelas::Linha;

pub(super) struct Recusa {
    pub(super) codigo: &'static str,
    pub(super) campo: &'static str,
    pub(super) detalhe: String,
}

#[derive(Default)]
pub(super) struct Iss {
    pub(super) recusas: Vec<Recusa>,
    pub(super) avisos: Vec<String>,
}

pub(super) fn avaliar(nfse: bool, atividade: &Linha, item: &Item, fatos: &mut Fatos) -> Iss {
    let informado = |v: &Option<String>| v.clone().filter(|t| !branco(t));
    let (trib, retencao, beneficio) = (informado(&item.trib_issqn), informado(&item.tp_ret_issqn), informado(&item.tp_bm));
    let mut iss = Iss::default();
    if !nfse {
        let desconsiderados: Vec<&str> = [("tribISSQN", &trib), ("tpRetISSQN", &retencao), ("tpBM", &beneficio)]
            .into_iter()
            .filter(|(_, v)| v.is_some())
            .map(|(c, _)| c)
            .collect();
        if !desconsiderados.is_empty() {
            iss.avisos.push(format!("{} desconsiderado(s): os campos do ISS só valem na NFS-e.", desconsiderados.join(", ")));
        }
        return iss;
    }
    let mut recusar = |codigo, campo, detalhe| iss.recusas.push(Recusa { codigo, campo, detalhe });
    let iss_no_simples = atividade.b("inIssNoSimples");
    let cativ = atividade.s("cativsn");
    let dominio = |v: &str, maximo: i32| inteiro(v).filter(|n| (1..=maximo).contains(n));
    let tributacao = trib.as_deref().and_then(|v| dominio(v, 4));
    if let Some(v) = trib.as_deref().filter(|_| tributacao.is_none()) {
        recusar("VSN-036", "tribISSQN", format!("A tributação do ISSQN (tribISSQN) deve ser 1, 2, 3 ou 4, recebido: '{v}'."));
    } else if trib.is_none() && iss_no_simples {
        let detalhe = format!("A tributação do ISSQN (tribISSQN) é obrigatória para a atividade {cativ}, que tem ISS no Simples Nacional.");
        recusar("VSN-036", "tribISSQN", detalhe);
    }
    let mut tp_ret = None;
    if let (Some(_), Some(t)) = (&retencao, tributacao.filter(|t| *t != 1)) {
        iss.avisos.push(format!(
            "tpRetISSQN desconsiderado: não há retenção do ISS com tribISSQN {t} (a NFS-e recusaria a combinação: regra E0580)."
        ));
    } else if let Some(v) = &retencao {
        tp_ret = dominio(v, 3);
        if tp_ret.is_none() {
            recusar("VSN-037", "tpRetISSQN", format!("O tipo de retenção do ISSQN (tpRetISSQN) deve ser 1, 2 ou 3, recebido: '{v}'."));
        }
    } else if iss_no_simples && tributacao == Some(1) {
        let detalhe = format!(
            "O tipo de retenção do ISSQN (tpRetISSQN) é obrigatório com tribISSQN = 1 na atividade {cativ}, que tem ISS no Simples Nacional."
        );
        recusar("VSN-037", "tpRetISSQN", detalhe);
    }
    let mut tp_bm = None;
    if beneficio.is_some() && !atividade.b("inAdmiteBeneficioMunicipal") {
        iss.avisos.push(format!("tpBM desconsiderado: a atividade {cativ} não admite benefício municipal do ISS (regra E0536 da NFS-e: só os subitens 7.02 e 7.05, atividades 12 e 13)."));
    } else if let Some(v) = &beneficio {
        tp_bm = dominio(v, 4);
        if tp_bm.is_none() {
            recusar("VSN-038", "tpBM", format!("O tipo de benefício municipal (tpBM) deve ser 1, 2, 3 ou 4, recebido: '{v}'."));
        }
    }
    if let (Some(1), Some(r @ (2 | 3))) = (tp_bm, tp_ret) {
        iss.avisos.push(format!("tpBM 1 (isenção) com tpRetISSQN {r}: combinação recusada pela NFS-e (regra E0594); vale a isenção municipal (par sem redistribuição)."));
    }
    fatos.colocar("tribISSQN", tributacao);
    fatos.colocar("tpRetISSQN", tp_ret);
    fatos.colocar("tpBM", tp_bm);
    iss
}
