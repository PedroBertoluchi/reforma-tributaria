use crate::serializacao::estrutura;

/// Modo de apuração do Simples Nacional.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Apuracao {
    /// Cada item traz as alíquotas em `p_ibs_sn` e `p_cbs_sn` (`observabilidade/simples-nacional`).
    #[default]
    Assistida,
    /// O motor tira as alíquotas de `aliquotas_efetivas`, pelo anexo da atividade
    /// (`observabilidade/simples-nacional/nao-assistido`).
    NaoAssistida,
}

estrutura! {
    /// Operação do Simples Nacional.
    OperacaoSimples {
        /// Identificador da operação; obrigatório.
        id "id": Option<String>,
        /// Versão do payload (`versao`); obrigatória.
        versao "versao": Option<String>,
        /// Data do fato gerador (`AAAA-MM-DD`); obrigatória.
        data "data": Option<String>,
        /// Código do tipo de documento fiscal (`tpDoc`); obrigatório.
        tp_doc "tpDoc": Option<String>,
        /// Código de Regime Tributário (`CRT`): 1, 2, 3 ou 4.
        crt "CRT": Option<String>,
        /// Regime de apuração do IBS e da CBS (`tpRegimeIBSCBS`): 1 ou 2.
        tp_regime_ibs_cbs "tpRegimeIBSCBS": Option<String>,
        /// Situação perante o Simples Nacional (`opSimpNac`), de 1 a 4; na NFS-e, no modo
        /// [`Apuracao::NaoAssistida`].
        op_simp_nac "opSimpNac": Option<String>,
        /// Regime de apuração do IBS e da CBS (`regApIBSCBSSN`), de 1 a 3; na NFS-e, no modo
        /// [`Apuracao::NaoAssistida`].
        reg_ap_ibs_cbs_sn "regApIBSCBSSN": Option<String>,
        /// Regime de apuração dos tributos (`regApTribSN`), de 1 a 3; na NFS-e, no modo [`Apuracao::NaoAssistida`].
        reg_ap_trib_sn "regApTribSN": Option<String>,
        /// Tipo do ente governamental comprador (`tpEnteGov`), de 1 a 4.
        tp_ente_gov "tpEnteGov": Option<String>,
        /// Alíquotas efetivas do contribuinte (`aliquotasEfetivas`), lidas no modo [`Apuracao::NaoAssistida`].
        aliquotas_efetivas "aliquotasEfetivas": Option<AliquotasEfetivas>,
        /// Itens da operação: ao menos um e no máximo 2000.
        itens "itens": Option<Vec<ItemSimples>>,
    }
}

estrutura! {
    /// Item do Simples Nacional.
    ItemSimples {
        /// Número do item; obrigatório.
        numero "numero": Option<i64>,
        /// Código da atividade no Simples Nacional (`cAtivSN`).
        c_ativ_sn "cAtivSN": Option<String>,
        /// Código de Classificação Tributária (`cClassTrib`); obrigatório.
        c_class_trib "cClassTrib": Option<String>,
        /// Base de cálculo (`baseCalculo`) em reais, como texto, com até 13 dígitos inteiros e 2 casas (`1000.00`).
        base_calculo "baseCalculo": Option<String>,
        /// Valor do Imposto Seletivo (`valorImpostoSeletivo`) em reais, como texto, no formato de `base_calculo`.
        valor_imposto_seletivo "valorImpostoSeletivo": Option<String>,
        /// Código NCM, com 8 dígitos; a leitura aceita também a chave `NCM`.
        ncm "ncm" | "NCM": Option<String>,
        /// Código NBS, com 9 dígitos; a leitura aceita também a chave `NBS`.
        nbs "nbs" | "NBS": Option<String>,
        /// Alíquota do IBS (`pIBSSN`) em percentual, como texto; lida no modo [`Apuracao::Assistida`].
        p_ibs_sn "pIBSSN": Option<String>,
        /// Alíquota da CBS (`pCBSSN`) em percentual, como texto; lida no modo [`Apuracao::Assistida`].
        p_cbs_sn "pCBSSN": Option<String>,
        /// Tributação do ISSQN (`tribISSQN`), de 1 a 4; na NFS-e, no modo [`Apuracao::NaoAssistida`].
        trib_issqn "tribISSQN": Option<String>,
        /// Tipo de retenção do ISSQN (`tpRetISSQN`), de 1 a 3; na NFS-e, no modo [`Apuracao::NaoAssistida`].
        tp_ret_issqn "tpRetISSQN": Option<String>,
        /// Tipo de benefício municipal do ISSQN (`tpBM`), de 1 a 4; na NFS-e, no modo [`Apuracao::NaoAssistida`].
        tp_bm "tpBM": Option<String>,
    }
}

estrutura! {
    /// Alíquotas efetivas informadas no modo não assistido.
    AliquotasEfetivas {
        /// Indicador do fator "r" (`fatorR`), exigido pelas atividades sujeitas a ele.
        fator_r "fatorR": Option<bool>,
        /// Impedimento por sublimite (`impedimentoSublimite`).
        impedimento_sublimite "impedimentoSublimite": Option<bool>,
        /// Alíquotas do Anexo I (`anexoI`).
        anexo_i "anexoI": Option<AnexoEfetivo>,
        /// Alíquotas do Anexo II (`anexoII`).
        anexo_ii "anexoII": Option<AnexoEfetivo>,
        /// Alíquotas do Anexo III (`anexoIII`).
        anexo_iii "anexoIII": Option<AnexoEfetivo>,
        /// Alíquotas do Anexo IV (`anexoIV`).
        anexo_iv "anexoIV": Option<AnexoEfetivo>,
        /// Alíquotas do Anexo V (`anexoV`).
        anexo_v "anexoV": Option<AnexoEfetivo>,
    }
}

estrutura! {
    /// Alíquotas efetivas de um anexo.
    AnexoEfetivo {
        /// Alíquota da CBS (`pCBSSN`) em percentual, como texto.
        p_cbs_sn "pCBSSN": Option<String>,
        /// Alíquota do IBS (`pIBSSN`) em percentual, como texto.
        p_ibs_sn "pIBSSN": Option<String>,
        /// Par usado quando não há redistribuição do ISS (`semRedistribuicaoISS`); lido nos Anexos III, IV e V.
        sem_redistribuicao_iss "semRedistribuicaoISS": Option<ParEfetivo>,
    }
}

estrutura! {
    /// Par de alíquotas sem redistribuição do ISS.
    ParEfetivo {
        /// Alíquota da CBS (`pCBSSN`) em percentual, como texto.
        p_cbs_sn "pCBSSN": Option<String>,
        /// Alíquota do IBS (`pIBSSN`) em percentual, como texto.
        p_ibs_sn "pIBSSN": Option<String>,
    }
}
