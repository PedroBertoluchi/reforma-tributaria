use super::Violacao;
use crate::modelo::estrutura;

estrutura! {
    /// Saída do Simples Nacional.
    SimplesNacional {
        oper "oper": OperacaoSimplesCalculada,
        resolucao_aliquotas "resolucaoAliquotas": Option<ResolucaoAliquotas>,
        objetos "objetos": Vec<ObjetoSimples>,
        total "total": Option<TotalSimples>,
    }
}

estrutura! {
    /// Dados da operação do Simples Nacional.
    OperacaoSimplesCalculada {
        data "data": Option<String>,
        tp_doc "tpDoc": Option<String>,
        crt "CRT": Option<String>,
        tp_regime_ibs_cbs "tpRegimeIBSCBS": Option<String>,
        op_simp_nac "opSimpNac": Option<String>,
        reg_ap_ibs_cbs_sn "regApIBSCBSSN": Option<String>,
        reg_ap_trib_sn "regApTribSN": Option<String>,
        tp_ente_gov "tpEnteGov": Option<String>,
        regime_apuracao "regimeApuracao": Option<String>,
    }
}

estrutura! {
    /// Como as alíquotas foram resolvidas no modo não assistido.
    ResolucaoAliquotas {
        fator_r "fatorR" nulo: Option<bool>,
        ind_sublimite "indSublimite": bool,
        itens "itens": Vec<ResolucaoItem>,
        avisos "avisos": Vec<String>,
    }
}

estrutura! {
    /// Resolução das alíquotas de um item.
    ResolucaoItem {
        numero "numero": i64,
        c_ativ_sn "cAtivSN" nulo: Option<String>,
        anexo_aplicado "anexoAplicado" nulo: Option<String>,
        tipo_aliquota "tipoAliquota" nulo: Option<String>,
        regra_aliquota "regraAliquota" nulo: Option<String>,
        p_ibs_sn "pIBSSN" nulo: Option<String>,
        p_cbs_sn "pCBSSN" nulo: Option<String>,
        motivo "motivo": String,
        avisos "avisos": Vec<String>,
    }
}

estrutura! {
    /// Item calculado do Simples Nacional.
    ObjetoSimples {
        n_obj "nObj": i64,
        estado_item "estadoItem": String,
        motivo_estado "motivoEstado": Option<MotivoEstado>,
        trib_calc "tribCalc": Option<TributosSimples>,
        erros "erros": Option<Vec<Violacao>>,
    }
}

estrutura! {
    /// Motivo do estado do item.
    MotivoEstado {
        codigo "codigo": String,
        descricao "descricao": String,
    }
}

estrutura! {
    /// Tributos do item do Simples Nacional.
    TributosSimples {
        v_rbsn_item "vRBSNitem": String,
        tp_rbsn "tpRBSN": i64,
        tp_rbsn_descricao "tpRBSNDescricao": String,
        v_bc "vBC": Option<String>,
        p_ibs_sn "pIBSSN": Option<String>,
        v_ibs_sn "vIBSSN": Option<String>,
        v_ibs_pend_susp "vIBSPendSusp": Option<String>,
        p_cbs_sn "pCBSSN": Option<String>,
        v_cbs_sn "vCBSSN": Option<String>,
        v_cbs_pend_susp "vCBSPendSusp": Option<String>,
        is "IS": Option<SeletivoSimples>,
        total_item "totalItem": Option<String>,
        memoria_calculo "memoriaCalculo": Option<MemoriaSimples>,
    }
}

estrutura! {
    /// Imposto Seletivo informado no item.
    SeletivoSimples {
        valor "valor": String,
    }
}

estrutura! {
    /// Memória de cálculo do Simples Nacional.
    MemoriaSimples {
        cbs "cbs": String,
        ibs "ibs": Option<String>,
    }
}

estrutura! {
    /// Totais do Simples Nacional.
    TotalSimples {
        v_rbsn_tot "vRBSNtot": String,
        v_bc "vBC": Option<String>,
        v_ibs_sn_tot "vIBSSNtot": Option<String>,
        v_ibs_sn_tot_pend_susp "vIBSSNtotPendSusp": Option<String>,
        v_cbs_sn_tot "vCBSSNtot": Option<String>,
        v_cbs_sn_tot_pend_susp "vCBSSNtotPendSusp": Option<String>,
        total_is "totalIs": Option<String>,
        total_tributos "totalTributos": Option<String>,
    }
}
