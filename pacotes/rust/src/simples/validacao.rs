use super::aliquotas::ALIQUOTAS_EFETIVAS;
use super::campos::{aparado, cru, informado, inteiro, numero, ou_nulo};
use super::catalogo::{Catalogo, recente};
use super::conta::Compra;
use super::entrada::OperacaoLida;
use super::regime::{RegimeInformado, Vocabulario};
use crate::Violacao;
use crate::decimal::Decimal;
use crate::localidade::UNIAO;
use crate::tabelas::{Base, DocumentoDoCalculo, Vigente};

const MEI_SEM_TP_REGIME: &str = "CRT=4 (MEI) não admite tpRegimeIBSCBS algum (regra C21a-30 da NT 2026.005).";
const REGIME_NORMAL_COM_TP_REGIME_1: &str = "CRT=3 não admite tpRegimeIBSCBS=1 (regra C21a-20 da NT 2026.005).";
const MEI_FORA_DO_EVENTO: &str = "MEI (CRT=4) está fora do Evento de Tributação do Simples Nacional.";
const REGIME_NORMAL_PURO: &str = "CRT=3 sem tpRegimeIBSCBS=2 (regime normal puro) não é Simples Nacional.";

pub(super) struct Rejeitado;

pub(super) struct DocumentoDeCalculo<'a> {
    pub(super) tp_doc: i32,
    pub(super) linha: &'a DocumentoDoCalculo,
}

pub(super) struct Validacao<'a> {
    pub(super) catalogo: &'a Catalogo,
    erros: Vec<Violacao>,
}

fn simples_sem_tp_regime_2(crt: i32) -> String {
    format!("CRT={crt} não admite tpRegimeIBSCBS=2 (regra C21a-10 da NT 2026.005).")
}

fn documento_calculo<'a>(
    base: &Base,
    catalogo: &'a Catalogo,
    tp_doc: i32,
    data: &str,
) -> Option<&'a DocumentoDoCalculo> {
    let tipo_doc = tp_doc.to_string();
    let linhas = catalogo.dados.tipos_dfe_calculo.vigentes(data).filter(|documento| {
        base.tabelas.tipos_dfe.por(&tipo_doc).any(|tipo| tipo.id == documento.tpdf_id && tipo.vigente(data))
    });
    recente(linhas)
}

impl<'a> Validacao<'a> {
    pub(super) fn nova(catalogo: &'a Catalogo) -> Self {
        Self { catalogo, erros: Vec::new() }
    }

    pub(super) fn aceita(&self) -> bool {
        self.erros.is_empty()
    }

    pub(super) fn recusar(self) -> Vec<Violacao> {
        self.erros
    }

    fn incluir(&mut self, codigo: &str, campo: &str, detalhe: &str) {
        self.erros.push(self.catalogo.global(codigo, campo, detalhe));
    }

    pub(super) fn identificacao(&mut self, operacao: &OperacaoLida) {
        if informado(&operacao.id).is_none() {
            self.incluir("VSN-013", "id", "O identificador da operação (id) é obrigatório.");
        }
        if informado(&operacao.versao).is_none() {
            self.incluir("VSN-013", "versao", "A versão do payload (versao) é obrigatória.");
        }
    }

    pub(super) fn data(&mut self, operacao: &OperacaoLida) -> Option<String> {
        let Some(texto) = informado(&operacao.data) else {
            self.incluir("VSN-012", "data", "A data do fato gerador é obrigatória.");
            return None;
        };
        let aparada = aparado(texto);
        let data = crate::entrada::data_valida(aparada).then(|| aparada.to_string());
        if data.is_none() {
            let detalhe = format!("Data inválida, recebido: '{}' (esperado YYYY-MM-DD).", cru(&operacao.data));
            self.incluir("VSN-012", "data", &detalhe);
        }
        data
    }

    pub(super) fn ente(&mut self, operacao: &OperacaoLida) {
        if let Some(texto) = informado(&operacao.tp_ente_gov)
            && !inteiro(texto).is_some_and(|ente| (1..=4).contains(&ente))
        {
            let detalhe = format!("Tipo de ente governamental inválido, recebido: '{texto}' (esperado 1, 2, 3 ou 4).");
            self.incluir("VSN-024", "tpEnteGov", &detalhe);
        }
    }

    pub(super) fn itens(&mut self, operacao: &OperacaoLida) {
        if operacao.itens.as_ref().is_none_or(Vec::is_empty) {
            self.incluir("VSN-011", "itens", "A lista de itens é obrigatória e não pode estar vazia.");
        }
    }

    pub(super) fn documento(
        &mut self,
        base: &Base,
        operacao: &OperacaoLida,
        data: Option<&str>,
    ) -> Option<DocumentoDeCalculo<'a>> {
        let Some(texto) = informado(&operacao.tp_doc) else {
            self.incluir("VSN-014", "tpDoc", "O tipo de documento fiscal (tpDoc) é obrigatório e não foi informado.");
            return None;
        };
        let Some(tp_doc) = inteiro(texto) else {
            self.documento_nao_suportado(operacao);
            return None;
        };
        let data = data?;
        if self.documento_sem_tratamento(base, tp_doc, data) {
            return None;
        }
        let linha = documento_calculo(base, self.catalogo, tp_doc, data);
        if linha.is_none() {
            self.documento_nao_suportado(operacao);
        }
        linha.map(|linha| DocumentoDeCalculo { tp_doc, linha })
    }

    fn documento_nao_suportado(&mut self, operacao: &OperacaoLida) {
        let detalhe = format!(
            "Tipo de documento não suportado pelo cálculo do Simples Nacional, recebido: '{}'.",
            cru(&operacao.tp_doc)
        );
        self.incluir("VSN-015", "tpDoc", &detalhe);
    }

    fn documento_sem_tratamento(&mut self, base: &Base, tp_doc: i32, data: &str) -> bool {
        let pendente =
            base.tabelas.tipos_dfe.por(&tp_doc.to_string()).any(|tipo| !tipo.possui_tratamento && tipo.vigente(data));
        if pendente {
            let detalhe = format!(
                "Tipo de documento fiscal (tpDoc) de código {tp_doc} ainda não possui tratamento implementado no \
                 cálculo do Simples Nacional."
            );
            self.incluir("VSN-015", "tpDoc", &detalhe);
        }
        pendente
    }

    fn crt(&mut self, operacao: &OperacaoLida) -> Option<i32> {
        let crt = numero(&operacao.crt).filter(|crt| (1..=4).contains(crt));
        if crt.is_none() {
            let detalhe = format!(
                "O Código de Regime Tributário (CRT) é obrigatório e deve ser 1, 2, 3 ou 4, recebido: '{}'.",
                cru(&operacao.crt)
            );
            self.incluir("VSN-016", "CRT", &detalhe);
        }
        crt
    }

    fn tp_regime(&mut self, operacao: &OperacaoLida) -> Result<Option<i32>, Rejeitado> {
        let Some(texto) = informado(&operacao.tp_regime) else { return Ok(None) };
        let tipo = inteiro(texto).filter(|tipo| *tipo == 1 || *tipo == 2);
        if tipo.is_none() {
            let detalhe =
                format!("Tipo de regime de apuração do IBS/CBS inválido, recebido: '{texto}' (esperado 1 ou 2).");
            self.incluir("VSN-017", "tpRegimeIBSCBS", &detalhe);
            return Err(Rejeitado);
        }
        Ok(tipo)
    }

    fn incompativel(&mut self, detalhe: &str) {
        self.incluir("VSN-018", "tpRegimeIBSCBS", detalhe);
    }

    fn escopo(&mut self, campo: &str, motivo: &str) {
        self.incluir("VSN-019", campo, &format!("Operação fora do escopo do cálculo do Simples Nacional: {motivo}"));
    }

    pub(super) fn regime_assistido(&mut self, operacao: &OperacaoLida) {
        let Some(crt) = self.crt(operacao) else { return };
        let Ok(tipo) = self.tp_regime(operacao) else { return };
        match (crt, tipo) {
            (4, Some(_)) => self.incompativel(MEI_SEM_TP_REGIME),
            (1 | 2, Some(2)) => self.incompativel(&simples_sem_tp_regime_2(crt)),
            (3, Some(1)) => self.incompativel(REGIME_NORMAL_COM_TP_REGIME_1),
            _ => {}
        }
        if crt == 4 {
            self.escopo("CRT", MEI_FORA_DO_EVENTO);
        }
        if tipo == Some(1) {
            let motivo = "optante pelo regime regular do IBS/CBS (tpRegimeIBSCBS=1) tem a tributação calculada pelo \
                          regime regular, não por este endpoint.";
            self.escopo("tpRegimeIBSCBS", motivo);
        }
        if crt == 3 && tipo.is_none() {
            self.escopo("CRT", REGIME_NORMAL_PURO);
        }
    }

    pub(super) fn validar_vocabulario(&mut self, operacao: &OperacaoLida, vocabulario: Vocabulario) {
        if vocabulario == Vocabulario::Nfse {
            self.proibido(&operacao.crt, "CRT", "NFS-e");
            self.proibido(&operacao.tp_regime, "tpRegimeIBSCBS", "NFS-e");
            self.regime_nfse(operacao);
        } else {
            self.proibido(&operacao.op_simp_nac, "opSimpNac", "documento com CRT");
            self.proibido(&operacao.reg_ap_ibs_cbs, "regApIBSCBSSN", "documento com CRT");
            self.proibido(&operacao.reg_ap_trib, "regApTribSN", "documento com CRT");
            self.regime_crt(operacao);
        }
    }

    fn regime_crt(&mut self, operacao: &OperacaoLida) {
        let Some(crt) = self.crt(operacao) else { return };
        let Ok(Some(tipo)) = self.tp_regime(operacao) else { return };
        match (crt, tipo) {
            (4, 2) => self
                .incompativel("CRT=4 (MEI) não admite tpRegimeIBSCBS algum (regras C21a-10 e C21a-30 da NT 2026.005)."),
            (4, _) => self.incompativel(MEI_SEM_TP_REGIME),
            (1 | 2, 2) => self.incompativel(&simples_sem_tp_regime_2(crt)),
            (3, 1) => self.incompativel(REGIME_NORMAL_COM_TP_REGIME_1),
            _ => {}
        }
    }

    fn proibido(&mut self, valor: &Option<String>, campo: &str, documento: &str) {
        if let Some(texto) = informado(valor) {
            let detalhe =
                format!("O campo {campo} não pertence ao vocabulário de regime do {documento}, recebido: '{texto}'.");
            self.incluir("VSN-033", campo, &detalhe);
        }
    }

    fn regime_nfse(&mut self, operacao: &OperacaoLida) {
        let Some(opcao) = numero(&operacao.op_simp_nac).filter(|opcao| (1..=4).contains(opcao)) else {
            let detalhe = format!(
                "A situação perante o Simples Nacional (opSimpNac) é obrigatória na NFS-e e deve ser 1, 2, 3 ou 4, \
                 recebido: '{}'.",
                cru(&operacao.op_simp_nac)
            );
            self.incluir("VSN-030", "opSimpNac", &detalhe);
            return;
        };
        let optante = opcao == 3 || opcao == 4;
        for (valor, campo, codigo, regra) in [
            (&operacao.reg_ap_ibs_cbs, "regApIBSCBSSN", "VSN-031", "regra 313 da NFS-e"),
            (&operacao.reg_ap_trib, "regApTribSN", "VSN-032", "regra E0166 da NFS-e, estendida pela NT 009"),
        ] {
            if let Some(texto) = informado(valor) {
                if !inteiro(texto).is_some_and(|apuracao| (1..=3).contains(&apuracao)) {
                    self.incluir(codigo, campo, &format!("O {campo} deve ser 1, 2 ou 3, recebido: '{texto}'."));
                } else if !optante {
                    let nota = if campo == "regApTribSN" { " (regra E0162 da NFS-e)" } else { "" };
                    let detalhe =
                        format!("O {campo} não pode ser informado com opSimpNac={opcao} (não optante ou MEI){nota}.");
                    self.incluir(codigo, campo, &detalhe);
                }
            } else if optante {
                self.incluir(codigo, campo, &format!("O {campo} é obrigatório com opSimpNac={opcao} ({regra})."));
            }
        }
    }

    pub(super) fn validar_maximo_de_itens(&mut self, operacao: &OperacaoLida, documento: &DocumentoDoCalculo) {
        let quantidade = operacao.itens.as_ref().map_or(0, Vec::len);
        let Some(maximo) = documento.maximo_itens.filter(|maximo| quantidade > *maximo) else { return };
        let admite = if maximo == 1 { "exatamente 1 item".to_string() } else { format!("no máximo {maximo} itens") };
        let tp_doc = aparado(cru(&operacao.tp_doc));
        self.incluir("VSN-034", "itens", &format!("O documento {tp_doc} admite {admite}, recebidos {quantidade}."));
    }

    pub(super) fn sem_regime_vigente(&mut self, operacao: &OperacaoLida, data: &str) {
        let detalhe = format!(
            "Não há parametrização de regime de apuração do Simples Nacional vigente para CRT={} e tpRegimeIBSCBS={} \
             na data '{data}'.",
            cru(&operacao.crt),
            cru(&operacao.tp_regime)
        );
        self.incluir("VSN-026", "CRT", &detalhe);
    }

    pub(super) fn fora_do_escopo(&mut self, vocabulario: Vocabulario, regime: RegimeInformado, data: &str) {
        if vocabulario == Vocabulario::Nfse {
            let motivo = match regime.op_simp_nac {
                Some(1) => "prestador não optante pelo Simples Nacional (opSimpNac=1).".to_string(),
                Some(2) => "MEI (opSimpNac=2) está fora do cálculo do IBS e da CBS pelo Simples Nacional.".to_string(),
                opcao => format!(
                    "não há enquadramento vigente na data '{data}' para opSimpNac={} e regApIBSCBSSN={}.",
                    ou_nulo(opcao),
                    ou_nulo(regime.reg_ap_ibs_cbs)
                ),
            };
            self.escopo("opSimpNac", &motivo);
            return;
        }
        let motivo = if regime.crt == Some(4) {
            MEI_FORA_DO_EVENTO.to_string()
        } else if regime.crt == Some(3) && regime.tp_regime.is_none() {
            REGIME_NORMAL_PURO.to_string()
        } else {
            format!("não há enquadramento vigente na data '{data}' para {}.", regime.descrever(vocabulario))
        };
        self.escopo("CRT", &motivo);
    }

    pub(super) fn compra(&mut self, operacao: &OperacaoLida, data: &str) -> Result<Option<Compra>, Rejeitado> {
        let Some(ente) = numero(&operacao.tp_ente_gov) else { return Ok(None) };
        if ente == i32::from(UNIAO) {
            return Ok(Some(Compra { ente, fator: Decimal::default() }));
        }
        let transicoes = self.catalogo.dados.transicoes_aliquota_compra_gov.vigentes(data);
        let Some(fator) = recente(transicoes).map(|transicao| transicao.fator.clone()) else {
            let detalhe =
                format!("Não há parametrização de transição de compra governamental vigente para a data '{data}'.");
            self.incluir("VSN-025", "tpEnteGov", &detalhe);
            return Err(Rejeitado);
        };
        Ok(Some(Compra { ente, fator }))
    }

    pub(super) fn linha_de_aliquotas_ausente(&mut self) {
        self.incluir(
            "VSN-039",
            ALIQUOTAS_EFETIVAS,
            "A linha de alíquotas efetivas do contribuinte (aliquotasEfetivas) é obrigatória no cálculo não assistido \
             quando o regime calcula tributos.",
        );
    }
}
