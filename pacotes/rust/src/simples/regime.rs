use super::campos::{numero, ou_nulo};
use super::catalogo::{Catalogo, recente};
use super::entrada::OperacaoLida;
use super::escolha::Fatos;
use crate::tabelas::{DocumentoDoCalculo, EnquadramentoDeRegime, RegimeDeApuracao, Vigente};

#[derive(Clone, Copy, PartialEq)]
pub(super) enum Vocabulario {
    Crt,
    Nfse,
}

impl Vocabulario {
    pub(super) fn de(documento: &DocumentoDoCalculo) -> Self {
        if documento.vocabulario_regime == Self::Nfse.codigo() { Self::Nfse } else { Self::Crt }
    }

    pub(super) const fn codigo(self) -> &'static str {
        match self {
            Self::Crt => "CRT",
            Self::Nfse => "NFSE",
        }
    }
}

#[derive(Clone, Copy, Default)]
pub(super) struct RegimeInformado {
    pub(super) crt: Option<i32>,
    pub(super) tp_regime: Option<i32>,
    pub(super) op_simp_nac: Option<i32>,
    pub(super) reg_ap_ibs_cbs: Option<i32>,
    pub(super) reg_ap_trib: Option<i32>,
}

impl RegimeInformado {
    pub(super) fn ler(operacao: &OperacaoLida) -> Self {
        Self {
            crt: numero(&operacao.crt),
            tp_regime: numero(&operacao.tp_regime),
            op_simp_nac: numero(&operacao.op_simp_nac),
            reg_ap_ibs_cbs: numero(&operacao.reg_ap_ibs_cbs),
            reg_ap_trib: numero(&operacao.reg_ap_trib),
        }
    }

    pub(super) fn descrever(self, vocabulario: Vocabulario) -> String {
        if vocabulario == Vocabulario::Nfse {
            let (opcao, apuracao) = (ou_nulo(self.op_simp_nac), ou_nulo(self.reg_ap_ibs_cbs));
            return format!("opSimpNac={opcao}, regApIBSCBSSN={apuracao}");
        }
        match self.tp_regime {
            None => format!("CRT={}", ou_nulo(self.crt)),
            Some(tipo) => format!("CRT={}, tpRegimeIBSCBS={tipo}", ou_nulo(self.crt)),
        }
    }

    pub(super) fn fatos(self) -> Fatos {
        let mut fatos = Fatos::default();
        fatos.colocar("CRT", self.crt);
        fatos.colocar("regApIBSCBSSN", self.reg_ap_ibs_cbs);
        fatos.colocar("regApTribSN", self.reg_ap_trib);
        fatos
    }

    pub(super) fn apuracao<'a>(
        self,
        catalogo: &'a Catalogo,
        vocabulario: Vocabulario,
        data: &str,
    ) -> Option<&'a RegimeDeApuracao> {
        let apuracao_de = |enquadramento: &EnquadramentoDeRegime| {
            let mut regimes = catalogo.dados.regimes_apuracao.todas();
            regimes.find(|regime| regime.id == enquadramento.rasn_id && regime.vigente(data))
        };
        let enquadramentos = catalogo.dados.enquadramentos_regime.vigentes(data).filter(|enquadramento| {
            enquadramento.vocabulario_regime == vocabulario.codigo()
                && self.atende(enquadramento)
                && apuracao_de(enquadramento).is_some()
        });
        recente(enquadramentos).and_then(apuracao_de)
    }

    fn atende(self, enquadramento: &EnquadramentoDeRegime) -> bool {
        enquadramento.crt == self.crt
            && enquadramento.tp_regime == self.tp_regime
            && enquadramento.op_simp_nac == self.op_simp_nac
            && enquadramento.reg_ap_ibs_cbs == self.reg_ap_ibs_cbs
    }
}
