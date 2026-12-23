use super::campos::{informado, inteiro};
use super::entrada::ItemLido;
use super::escolha::Fatos;
use crate::tabelas::AtividadeDoSimples;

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

pub(super) fn avaliar(nfse: bool, atividade: &AtividadeDoSimples, item: &ItemLido, fatos: &mut Fatos) -> Iss {
    let mut iss = Iss::default();
    if !nfse {
        iss.desconsiderar_fora_da_nfse(item);
        return iss;
    }
    let tributacao = iss.ler_tributacao(atividade, informado(&item.trib_issqn));
    let retencao = iss.ler_retencao(atividade, informado(&item.tp_ret_issqn), tributacao);
    let beneficio = iss.ler_beneficio(atividade, informado(&item.tp_bm));
    if let (Some(1), Some(retencao @ (2 | 3))) = (beneficio, retencao) {
        iss.avisos.push(format!(
            "tpBM 1 (isenção) com tpRetISSQN {retencao}: combinação recusada pela NFS-e (regra E0594); vale a isenção \
             municipal (par sem redistribuição)."
        ));
    }
    fatos.colocar("tribISSQN", tributacao);
    fatos.colocar("tpRetISSQN", retencao);
    fatos.colocar("tpBM", beneficio);
    iss
}

fn no_dominio(texto: &str, maximo: i32) -> Option<i32> {
    inteiro(texto).filter(|codigo| (1..=maximo).contains(codigo))
}

impl Iss {
    fn recusar(&mut self, codigo: &'static str, campo: &'static str, detalhe: String) {
        self.recusas.push(Recusa { codigo, campo, detalhe });
    }

    fn desconsiderar_fora_da_nfse(&mut self, item: &ItemLido) {
        let campos = [("tribISSQN", &item.trib_issqn), ("tpRetISSQN", &item.tp_ret_issqn), ("tpBM", &item.tp_bm)];
        let desconsiderados: Vec<&str> =
            campos.into_iter().filter(|(_, valor)| informado(valor).is_some()).map(|(campo, _)| campo).collect();
        if !desconsiderados.is_empty() {
            let nomes = desconsiderados.join(", ");
            self.avisos.push(format!("{nomes} desconsiderado(s): os campos do ISS só valem na NFS-e."));
        }
    }

    fn ler_tributacao(&mut self, atividade: &AtividadeDoSimples, texto: Option<&str>) -> Option<i32> {
        let tributacao = texto.and_then(|texto| no_dominio(texto, 4));
        if let Some(texto) = texto.filter(|_| tributacao.is_none()) {
            let detalhe = format!("A tributação do ISSQN (tribISSQN) deve ser 1, 2, 3 ou 4, recebido: '{texto}'.");
            self.recusar("VSN-036", "tribISSQN", detalhe);
        } else if texto.is_none() && atividade.in_iss_no_simples {
            let detalhe = format!(
                "A tributação do ISSQN (tribISSQN) é obrigatória para a atividade {}, que tem ISS no Simples Nacional.",
                atividade.cativsn
            );
            self.recusar("VSN-036", "tribISSQN", detalhe);
        }
        tributacao
    }

    fn ler_retencao(
        &mut self,
        atividade: &AtividadeDoSimples,
        texto: Option<&str>,
        tributacao: Option<i32>,
    ) -> Option<i32> {
        if let (Some(_), Some(tributacao)) = (texto, tributacao.filter(|tributacao| *tributacao != 1)) {
            self.avisos.push(format!(
                "tpRetISSQN desconsiderado: não há retenção do ISS com tribISSQN {tributacao} (a NFS-e recusaria a \
                 combinação: regra E0580)."
            ));
            return None;
        }
        if let Some(texto) = texto {
            let retencao = no_dominio(texto, 3);
            if retencao.is_none() {
                let detalhe =
                    format!("O tipo de retenção do ISSQN (tpRetISSQN) deve ser 1, 2 ou 3, recebido: '{texto}'.");
                self.recusar("VSN-037", "tpRetISSQN", detalhe);
            }
            return retencao;
        }
        if atividade.in_iss_no_simples && tributacao == Some(1) {
            let detalhe = format!(
                "O tipo de retenção do ISSQN (tpRetISSQN) é obrigatório com tribISSQN = 1 na atividade {}, que tem ISS \
                 no Simples Nacional.",
                atividade.cativsn
            );
            self.recusar("VSN-037", "tpRetISSQN", detalhe);
        }
        None
    }

    fn ler_beneficio(&mut self, atividade: &AtividadeDoSimples, texto: Option<&str>) -> Option<i32> {
        let texto = texto?;
        if !atividade.in_admite_beneficio_municipal {
            self.avisos.push(format!(
                "tpBM desconsiderado: a atividade {} não admite benefício municipal do ISS (regra E0536 da NFS-e: só \
                 os subitens 7.02 e 7.05, atividades 12 e 13).",
                atividade.cativsn
            ));
            return None;
        }
        let beneficio = no_dominio(texto, 4);
        if beneficio.is_none() {
            let detalhe = format!("O tipo de benefício municipal (tpBM) deve ser 1, 2, 3 ou 4, recebido: '{texto}'.");
            self.recusar("VSN-038", "tpBM", detalhe);
        }
        beneficio
    }
}
