use crate::modelo::estrutura;

estrutura! {
    /// Saída do regime geral (`ROCDomain` oficial).
    Roc {
        oper "oper": Option<OperacaoRoc>,
        objetos "objetos": Vec<ObjetoRoc>,
        total "total": TotalRoc,
    }
}

estrutura! {
    /// Dados da operação.
    OperacaoRoc {
        g_compra_gov "gCompraGov": Option<CompraGovRoc>,
    }
}

estrutura! {
    /// Compra governamental na saída.
    CompraGovRoc {
        tp_ente_gov "tpEnteGov": i64,
        p_redutor "pRedutor": String,
        tp_oper_gov "tpOperGov": Option<i64>,
    }
}

estrutura! {
    /// Item calculado.
    ObjetoRoc {
        n_obj "nObj": i64,
        trib_calc "tribCalc": Tributos,
        calculo_simulado "calculoSimulado": bool,
    }
}

estrutura! {
    /// Tributos do item.
    Tributos {
        is "IS": Option<Seletivo>,
        ibs_cbs "IBSCBS": IbsCbs,
    }
}

estrutura! {
    /// Imposto Seletivo do item.
    Seletivo {
        cst_is "CSTIS": String,
        c_class_trib_is "cClassTribIS": String,
        v_bc_is "vBCIS": String,
        p_is "pIS": Option<String>,
        p_is_espec "pISEspec": Option<String>,
        ad_rem_is "adRemIS": Option<String>,
        u_trib "uTrib": Option<String>,
        q_trib "qTrib": Option<String>,
        v_is "vIS": String,
        memoria_calculo "memoriaCalculo": String,
    }
}

estrutura! {
    /// IBS e CBS do item.
    IbsCbs {
        cst "CST": String,
        c_class_trib "cClassTrib": String,
        g_ibs_cbs "gIBSCBS": Option<GrupoIbsCbs>,
        g_ibs_cbs_mono "gIBSCBSMono": Option<GrupoMonofasia>,
        memoria_calculo "memoriaCalculo": MemoriaCalculo,
    }
}

estrutura! {
    /// Memória de cálculo por tributo.
    MemoriaCalculo {
        cbs "cbs": String,
        ibs_uf "ibsUF": String,
        ibs_mun "ibsMun": String,
    }
}

estrutura! {
    /// Grupo `gIBSCBS`.
    GrupoIbsCbs {
        v_bc "vBC": String,
        g_ibs_uf "gIBSUF": GrupoIbsUf,
        g_ibs_mun "gIBSMun": GrupoIbsMun,
        v_ibs "vIBS": String,
        g_cbs "gCBS": GrupoCbs,
        g_trib_regular "gTribRegular": Option<TributacaoRegularCalculada>,
        g_trib_compra_gov "gTribCompraGov": Option<TributacaoCompraGov>,
    }
}

estrutura! {
    /// IBS estadual.
    GrupoIbsUf {
        p_ibs_uf "pIBSUF": String,
        g_dif "gDif": Option<Diferimento>,
        g_red "gRed": Option<Reducao>,
        v_ibs_uf "vIBSUF": String,
    }
}

estrutura! {
    /// IBS municipal.
    GrupoIbsMun {
        p_ibs_mun "pIBSMun": String,
        g_dif "gDif": Option<Diferimento>,
        g_red "gRed": Option<Reducao>,
        v_ibs_mun "vIBSMun": String,
    }
}

estrutura! {
    /// CBS.
    GrupoCbs {
        p_cbs "pCBS": String,
        g_dif "gDif": Option<Diferimento>,
        g_red "gRed": Option<Reducao>,
        v_cbs "vCBS": String,
    }
}

estrutura! {
    /// Diferimento.
    Diferimento {
        p_dif "pDif": String,
        v_dif "vDif": String,
    }
}

estrutura! {
    /// Redução de alíquota.
    Reducao {
        p_red_aliq "pRedAliq": String,
        p_aliq_efet "pAliqEfet": String,
    }
}

estrutura! {
    /// Tributação regular calculada.
    TributacaoRegularCalculada {
        cst_reg "CSTReg": String,
        c_class_trib_reg "cClassTribReg": String,
        p_aliq_efet_reg_ibs_uf "pAliqEfetRegIBSUF": String,
        v_trib_reg_ibs_uf "vTribRegIBSUF": String,
        p_aliq_efet_reg_ibs_mun "pAliqEfetRegIBSMun": String,
        v_trib_reg_ibs_mun "vTribRegIBSMun": String,
        p_aliq_efet_reg_cbs "pAliqEfetRegCBS": String,
        v_trib_reg_cbs "vTribRegCBS": String,
    }
}

estrutura! {
    /// Valores sem o redutor de compra governamental.
    TributacaoCompraGov {
        p_aliq_ibs_uf "pAliqIBSUF": String,
        v_trib_ibs_uf "vTribIBSUF": String,
        p_aliq_ibs_mun "pAliqIBSMun": String,
        v_trib_ibs_mun "vTribIBSMun": String,
        p_aliq_cbs "pAliqCBS": String,
        v_trib_cbs "vTribCBS": String,
    }
}

estrutura! {
    /// Grupo `gIBSCBSMono`.
    GrupoMonofasia {
        g_mono_padrao "gMonoPadrao": Option<MonoPadrao>,
        g_mono_reten "gMonoReten": Option<MonoReten>,
        g_mono_ret "gMonoRet": Option<MonoRet>,
        g_mono_dif "gMonoDif": Option<MonoDif>,
        v_tot_ibs_mono_item "vTotIBSMonoItem": String,
        v_tot_cbs_mono_item "vTotCBSMonoItem": String,
    }
}

estrutura! {
    /// Monofasia padrão.
    MonoPadrao {
        q_bc_mono "qBCMono": String,
        ad_rem_ibs "adRemIBS": String,
        ad_rem_cbs "adRemCBS": String,
        v_ibs_mono "vIBSMono": String,
        v_cbs_mono "vCBSMono": String,
    }
}

estrutura! {
    /// Monofasia sujeita a retenção.
    MonoReten {
        q_bc_mono_reten "qBCMonoReten": String,
        ad_rem_ibs_reten "adRemIBSReten": String,
        v_ibs_mono_reten "vIBSMonoReten": String,
        ad_rem_cbs_reten "adRemCBSReten": String,
        v_cbs_mono_reten "vCBSMonoReten": String,
    }
}

estrutura! {
    /// Monofasia retida anteriormente.
    MonoRet {
        q_bc_mono_ret "qBCMonoRet": String,
        ad_rem_ibs_ret "adRemIBSRet": String,
        v_ibs_mono_ret "vIBSMonoRet": String,
        ad_rem_cbs_ret "adRemCBSRet": String,
        v_cbs_mono_ret "vCBSMonoRet": String,
    }
}

estrutura! {
    /// Diferimento na monofasia.
    MonoDif {
        p_dif_ibs "pDifIBS": String,
        v_ibs_mono_dif "vIBSMonoDif": String,
        p_dif_cbs "pDifCBS": String,
        v_cbs_mono_dif "vCBSMonoDif": String,
    }
}

estrutura! {
    /// Totais da operação.
    TotalRoc {
        trib_calc "tribCalc": TotaisTributos,
    }
}

estrutura! {
    /// Totais por tributo.
    TotaisTributos {
        is_tot "ISTot": Option<TotalSeletivo>,
        ibs_cbs_tot "IBSCBSTot": TotalIbsCbs,
    }
}

estrutura! {
    /// Total do Imposto Seletivo.
    TotalSeletivo {
        v_is "vIS": String,
    }
}

estrutura! {
    /// Total de IBS e CBS.
    TotalIbsCbs {
        v_bc_ibs_cbs "vBCIBSCBS": String,
        g_ibs "gIBS": TotalIbs,
        g_cbs "gCBS": TotalCbs,
        g_mono "gMono": TotalMonofasia,
    }
}

estrutura! {
    /// Total do IBS.
    TotalIbs {
        g_ibs_uf "gIBSUF": TotalIbsUf,
        g_ibs_mun "gIBSMun": TotalIbsMun,
        v_ibs "vIBS": String,
        v_cred_pres "vCredPres": String,
        v_cred_pres_cond_sus "vCredPresCondSus": String,
    }
}

estrutura! {
    /// Total do IBS estadual.
    TotalIbsUf {
        v_dif "vDif": String,
        v_dev_trib "vDevTrib": String,
        v_ibs_uf "vIBSUF": String,
    }
}

estrutura! {
    /// Total do IBS municipal.
    TotalIbsMun {
        v_dif "vDif": String,
        v_dev_trib "vDevTrib": String,
        v_ibs_mun "vIBSMun": String,
    }
}

estrutura! {
    /// Total da CBS.
    TotalCbs {
        v_dif "vDif": String,
        v_dev_trib "vDevTrib": String,
        v_cbs "vCBS": String,
        v_cred_pres "vCredPres": String,
        v_cred_pres_cond_sus "vCredPresCondSus": String,
    }
}

estrutura! {
    /// Total da monofasia.
    TotalMonofasia {
        v_ibs_mono "vIBSMono": String,
        v_cbs_mono "vCBSMono": String,
        v_ibs_mono_reten "vIBSMonoReten": String,
        v_cbs_mono_reten "vCBSMonoReten": String,
        v_ibs_mono_ret "vIBSMonoRet": String,
        v_cbs_mono_ret "vCBSMonoRet": String,
    }
}
