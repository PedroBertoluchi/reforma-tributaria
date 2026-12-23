use crate::modelo::estrutura;

/// Modo de apuração do Simples Nacional.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Apuracao {
    /// O motor resolve as alíquotas (`observabilidade/simples-nacional`).
    #[default]
    Assistida,
    /// As alíquotas são informadas (`observabilidade/simples-nacional/nao-assistido`).
    NaoAssistida,
}

estrutura! {
    /// Operação do Simples Nacional.
    OperacaoSimples {
        id "id": Option<String>,
        versao "versao": Option<String>,
        data "data": Option<String>,
        tp_doc "tpDoc": Option<String>,
        crt "CRT": Option<String>,
        tp_regime_ibs_cbs "tpRegimeIBSCBS": Option<String>,
        op_simp_nac "opSimpNac": Option<String>,
        reg_ap_ibs_cbs_sn "regApIBSCBSSN": Option<String>,
        reg_ap_trib_sn "regApTribSN": Option<String>,
        tp_ente_gov "tpEnteGov": Option<String>,
        aliquotas_efetivas "aliquotasEfetivas": Option<AliquotasEfetivas>,
        itens "itens": Option<Vec<ItemSimples>>,
    }
}

estrutura! {
    /// Item do Simples Nacional.
    ItemSimples {
        numero "numero": Option<i64>,
        c_ativ_sn "cAtivSN": Option<String>,
        c_class_trib "cClassTrib": Option<String>,
        base_calculo "baseCalculo": Option<String>,
        valor_imposto_seletivo "valorImpostoSeletivo": Option<String>,
        ncm "ncm": Option<String>,
        ncm_maiusculo "NCM": Option<String>,
        nbs "nbs": Option<String>,
        nbs_maiusculo "NBS": Option<String>,
        p_ibs_sn "pIBSSN": Option<String>,
        p_cbs_sn "pCBSSN": Option<String>,
        trib_issqn "tribISSQN": Option<String>,
        tp_ret_issqn "tpRetISSQN": Option<String>,
        tp_bm "tpBM": Option<String>,
    }
}

estrutura! {
    /// Alíquotas efetivas informadas no modo não assistido.
    AliquotasEfetivas {
        fator_r "fatorR": Option<bool>,
        impedimento_sublimite "impedimentoSublimite": Option<bool>,
        anexo_i "anexoI": Option<AnexoEfetivo>,
        anexo_ii "anexoII": Option<AnexoEfetivo>,
        anexo_iii "anexoIII": Option<AnexoEfetivo>,
        anexo_iv "anexoIV": Option<AnexoEfetivo>,
        anexo_v "anexoV": Option<AnexoEfetivo>,
    }
}

estrutura! {
    /// Alíquotas efetivas de um anexo.
    AnexoEfetivo {
        p_cbs_sn "pCBSSN": Option<String>,
        p_ibs_sn "pIBSSN": Option<String>,
        sem_redistribuicao_iss "semRedistribuicaoISS": Option<ParEfetivo>,
    }
}

estrutura! {
    /// Par de alíquotas sem redistribuição do ISS.
    ParEfetivo {
        p_cbs_sn "pCBSSN": Option<String>,
        p_ibs_sn "pIBSSN": Option<String>,
    }
}
