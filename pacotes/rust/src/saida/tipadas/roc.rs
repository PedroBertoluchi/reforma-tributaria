use crate::serializacao::estrutura_de_saida;

estrutura_de_saida! {
    /// Saída do regime geral (`ROCDomain` oficial).
    Roc {
        /// Dados que valem para a operação inteira.
        oper "oper": Option<OperacaoRoc>,
        /// Resultado de cada item.
        objetos "objetos": Vec<ObjetoRoc>,
        /// Soma dos tributos de todos os itens.
        total "total": TotalRoc,
    }
}

estrutura_de_saida! {
    /// Dados da operação.
    OperacaoRoc {
        /// Presente quando o adquirente é ente governamental.
        g_compra_gov "gCompraGov": Option<CompraGovRoc>,
    }
}

estrutura_de_saida! {
    /// Compra governamental na saída.
    CompraGovRoc {
        /// Tipo do ente comprador, no código do documento fiscal.
        tp_ente_gov "tpEnteGov": i64,
        /// Percentual de redução das alíquotas nesta compra.
        p_redutor "pRedutor": String,
        /// Tipo da operação com o poder público, no código do documento fiscal.
        tp_oper_gov "tpOperGov": Option<i64>,
    }
}

estrutura_de_saida! {
    /// Item calculado.
    ObjetoRoc {
        /// Número do item no documento fiscal.
        n_obj "nObj": i64,
        /// Tributos apurados para o item.
        trib_calc "tribCalc": Tributos,
        /// `true` quando o cálculo usou alíquotas informadas na entrada.
        calculo_simulado "calculoSimulado": bool,
    }
}

estrutura_de_saida! {
    /// Tributos do item.
    Tributos {
        /// Imposto Seletivo; `None` quando o item não o informa ou não está sujeito a ele.
        is "IS": Option<Seletivo>,
        /// Apuração do IBS e da CBS.
        ibs_cbs "IBSCBS": IbsCbs,
    }
}

estrutura_de_saida! {
    /// Imposto Seletivo do item.
    Seletivo {
        /// Código de situação tributária.
        cst_is "CSTIS": String,
        /// Código de classificação tributária.
        c_class_trib_is "cClassTribIS": String,
        /// Valor sobre o qual o imposto incide.
        v_bc_is "vBCIS": String,
        /// Alíquota ad valorem, em percentual.
        p_is "pIS": Option<String>,
        /// Alíquota específica no campo antigo, substituído por `ad_rem_is`.
        p_is_espec "pISEspec": Option<String>,
        /// Valor cobrado por unidade de medida.
        ad_rem_is "adRemIS": Option<String>,
        /// Unidade de medida da cobrança específica.
        u_trib "uTrib": Option<String>,
        /// Quantidade tributável nessa unidade.
        q_trib "qTrib": Option<String>,
        /// Imposto devido.
        v_is "vIS": String,
        /// Demonstração, por extenso, de como o imposto foi apurado.
        memoria_calculo "memoriaCalculo": String,
    }
}

estrutura_de_saida! {
    /// IBS e CBS do item.
    IbsCbs {
        /// Código de situação tributária.
        cst "CST": String,
        /// Código de classificação tributária.
        c_class_trib "cClassTrib": String,
        /// Apuração por alíquota percentual, quando a situação tributária a prevê.
        g_ibs_cbs "gIBSCBS": Option<GrupoIbsCbs>,
        /// Apuração monofásica, cobrada uma única vez na cadeia.
        g_ibs_cbs_mono "gIBSCBSMono": Option<GrupoMonofasia>,
        /// Demonstração, por extenso, do cálculo de cada tributo.
        memoria_calculo "memoriaCalculo": MemoriaCalculo,
    }
}

estrutura_de_saida! {
    /// Memória de cálculo por tributo.
    MemoriaCalculo {
        /// Texto da contribuição federal.
        cbs "cbs": String,
        /// Texto da parcela estadual do IBS.
        ibs_uf "ibsUF": String,
        /// Texto da parcela municipal do IBS.
        ibs_mun "ibsMun": String,
    }
}

estrutura_de_saida! {
    /// Grupo `gIBSCBS`.
    GrupoIbsCbs {
        /// Base de cálculo comum aos dois tributos.
        v_bc "vBC": String,
        /// Parcela estadual do IBS.
        g_ibs_uf "gIBSUF": GrupoIbsUf,
        /// Parcela municipal do IBS.
        g_ibs_mun "gIBSMun": GrupoIbsMun,
        /// IBS devido, somadas as parcelas estadual e municipal.
        v_ibs "vIBS": String,
        /// Contribuição federal sobre o item.
        g_cbs "gCBS": GrupoCbs,
        /// Quanto seria devido na tributação regular, sem o regime ou benefício condicionado.
        g_trib_regular "gTribRegular": Option<TributacaoRegularCalculada>,
        /// Quanto seria devido sem o redutor das compras governamentais.
        g_trib_compra_gov "gTribCompraGov": Option<TributacaoCompraGov>,
    }
}

estrutura_de_saida! {
    /// IBS estadual.
    GrupoIbsUf {
        /// Alíquota do IBS de competência do estado, em percentual.
        p_ibs_uf "pIBSUF": String,
        /// Parte do imposto adiada para etapa posterior.
        g_dif "gDif": Option<Diferimento>,
        /// Benefício que diminui a alíquota.
        g_red "gRed": Option<Reducao>,
        /// Imposto devido ao estado.
        v_ibs_uf "vIBSUF": String,
    }
}

estrutura_de_saida! {
    /// IBS municipal.
    GrupoIbsMun {
        /// Alíquota do IBS de competência do município, em percentual.
        p_ibs_mun "pIBSMun": String,
        /// Parte do imposto adiada para etapa posterior.
        g_dif "gDif": Option<Diferimento>,
        /// Benefício que diminui a alíquota.
        g_red "gRed": Option<Reducao>,
        /// Imposto devido ao município.
        v_ibs_mun "vIBSMun": String,
    }
}

estrutura_de_saida! {
    /// CBS.
    GrupoCbs {
        /// Alíquota da contribuição federal, em percentual.
        p_cbs "pCBS": String,
        /// Parte da contribuição adiada para etapa posterior.
        g_dif "gDif": Option<Diferimento>,
        /// Benefício que diminui a alíquota.
        g_red "gRed": Option<Reducao>,
        /// Contribuição devida.
        v_cbs "vCBS": String,
    }
}

estrutura_de_saida! {
    /// Diferimento.
    Diferimento {
        /// Percentual do tributo adiado.
        p_dif "pDif": String,
        /// Montante adiado.
        v_dif "vDif": String,
    }
}

estrutura_de_saida! {
    /// Redução de alíquota.
    Reducao {
        /// Percentual de redução previsto para a classificação tributária.
        p_red_aliq "pRedAliq": String,
        /// Alíquota que de fato se aplica à base, depois da redução.
        p_aliq_efet "pAliqEfet": String,
    }
}

estrutura_de_saida! {
    /// Tributação regular calculada.
    TributacaoRegularCalculada {
        /// Situação tributária que valeria na tributação regular.
        cst_reg "CSTReg": String,
        /// Classificação tributária que valeria na tributação regular.
        c_class_trib_reg "cClassTribReg": String,
        /// Alíquota efetiva estadual do IBS na tributação regular.
        p_aliq_efet_reg_ibs_uf "pAliqEfetRegIBSUF": String,
        /// Valor que seria devido ao estado na tributação regular.
        v_trib_reg_ibs_uf "vTribRegIBSUF": String,
        /// Alíquota efetiva municipal do IBS na tributação regular.
        p_aliq_efet_reg_ibs_mun "pAliqEfetRegIBSMun": String,
        /// Valor que seria devido ao município na tributação regular.
        v_trib_reg_ibs_mun "vTribRegIBSMun": String,
        /// Alíquota efetiva da CBS na tributação regular.
        p_aliq_efet_reg_cbs "pAliqEfetRegCBS": String,
        /// Contribuição federal que seria devida na tributação regular.
        v_trib_reg_cbs "vTribRegCBS": String,
    }
}

estrutura_de_saida! {
    /// Valores sem o redutor de compra governamental.
    TributacaoCompraGov {
        /// Alíquota estadual do IBS antes do redutor.
        p_aliq_ibs_uf "pAliqIBSUF": String,
        /// Valor devido ao estado antes do redutor.
        v_trib_ibs_uf "vTribIBSUF": String,
        /// Alíquota municipal do IBS antes do redutor.
        p_aliq_ibs_mun "pAliqIBSMun": String,
        /// Valor devido ao município antes do redutor.
        v_trib_ibs_mun "vTribIBSMun": String,
        /// Alíquota da CBS antes do redutor.
        p_aliq_cbs "pAliqCBS": String,
        /// Contribuição federal antes do redutor.
        v_trib_cbs "vTribCBS": String,
    }
}

estrutura_de_saida! {
    /// Grupo `gIBSCBSMono`.
    GrupoMonofasia {
        /// Cobrança monofásica comum.
        g_mono_padrao "gMonoPadrao": Option<MonoPadrao>,
        /// Cobrança sujeita a retenção.
        g_mono_reten "gMonoReten": Option<MonoReten>,
        /// Cobrança retida em etapa anterior.
        g_mono_ret "gMonoRet": Option<MonoRet>,
        /// Parte da cobrança monofásica adiada.
        g_mono_dif "gMonoDif": Option<MonoDif>,
        /// IBS monofásico devido pelo item.
        v_tot_ibs_mono_item "vTotIBSMonoItem": String,
        /// CBS monofásica devida pelo item.
        v_tot_cbs_mono_item "vTotCBSMonoItem": String,
    }
}

estrutura_de_saida! {
    /// Monofasia padrão.
    MonoPadrao {
        /// Quantidade tributada.
        q_bc_mono "qBCMono": String,
        /// Valor de IBS por unidade de medida.
        ad_rem_ibs "adRemIBS": String,
        /// Valor de CBS por unidade de medida.
        ad_rem_cbs "adRemCBS": String,
        /// IBS sobre a quantidade tributada.
        v_ibs_mono "vIBSMono": String,
        /// CBS sobre a quantidade tributada.
        v_cbs_mono "vCBSMono": String,
    }
}

estrutura_de_saida! {
    /// Monofasia sujeita a retenção.
    MonoReten {
        /// Quantidade sujeita a retenção.
        q_bc_mono_reten "qBCMonoReten": String,
        /// Valor de IBS por unidade sujeita a retenção.
        ad_rem_ibs_reten "adRemIBSReten": String,
        /// IBS a reter.
        v_ibs_mono_reten "vIBSMonoReten": String,
        /// Valor de CBS por unidade sujeita a retenção.
        ad_rem_cbs_reten "adRemCBSReten": String,
        /// CBS a reter.
        v_cbs_mono_reten "vCBSMonoReten": String,
    }
}

estrutura_de_saida! {
    /// Monofasia retida anteriormente.
    MonoRet {
        /// Quantidade que já teve o tributo retido.
        q_bc_mono_ret "qBCMonoRet": String,
        /// Valor de IBS por unidade na retenção anterior.
        ad_rem_ibs_ret "adRemIBSRet": String,
        /// IBS retido anteriormente.
        v_ibs_mono_ret "vIBSMonoRet": String,
        /// Valor de CBS por unidade na retenção anterior.
        ad_rem_cbs_ret "adRemCBSRet": String,
        /// CBS retida anteriormente.
        v_cbs_mono_ret "vCBSMonoRet": String,
    }
}

estrutura_de_saida! {
    /// Diferimento na monofasia.
    MonoDif {
        /// Percentual do IBS monofásico adiado.
        p_dif_ibs "pDifIBS": String,
        /// Montante de IBS monofásico adiado.
        v_ibs_mono_dif "vIBSMonoDif": String,
        /// Percentual da CBS monofásica adiada.
        p_dif_cbs "pDifCBS": String,
        /// Montante de CBS monofásica adiado.
        v_cbs_mono_dif "vCBSMonoDif": String,
    }
}

estrutura_de_saida! {
    /// Totais da operação.
    TotalRoc {
        /// Totais separados por tributo.
        trib_calc "tribCalc": TotaisTributos,
    }
}

estrutura_de_saida! {
    /// Totais por tributo.
    TotaisTributos {
        /// Total do Imposto Seletivo, quando algum item o apura.
        is_tot "ISTot": Option<TotalSeletivo>,
        /// Totais do IBS e da CBS.
        ibs_cbs_tot "IBSCBSTot": TotalIbsCbs,
    }
}

estrutura_de_saida! {
    /// Total do Imposto Seletivo.
    TotalSeletivo {
        /// Imposto devido na operação.
        v_is "vIS": String,
    }
}

estrutura_de_saida! {
    /// Total de IBS e CBS.
    TotalIbsCbs {
        /// Soma das bases de cálculo dos itens.
        v_bc_ibs_cbs "vBCIBSCBS": String,
        /// Totais do imposto de estados e municípios.
        g_ibs "gIBS": TotalIbs,
        /// Totais da contribuição federal.
        g_cbs "gCBS": TotalCbs,
        /// Totais da cobrança monofásica.
        g_mono "gMono": TotalMonofasia,
    }
}

estrutura_de_saida! {
    /// Total do IBS.
    TotalIbs {
        /// Totais da parcela estadual.
        g_ibs_uf "gIBSUF": TotalIbsUf,
        /// Totais da parcela municipal.
        g_ibs_mun "gIBSMun": TotalIbsMun,
        /// Imposto devido, somadas as duas parcelas.
        v_ibs "vIBS": String,
        /// Crédito presumido da operação.
        v_cred_pres "vCredPres": String,
        /// Crédito presumido em condição suspensiva.
        v_cred_pres_cond_sus "vCredPresCondSus": String,
    }
}

estrutura_de_saida! {
    /// Total do IBS estadual.
    TotalIbsUf {
        /// Montante adiado nesta parcela.
        v_dif "vDif": String,
        /// Devolução de tributos (cashback) nesta parcela.
        v_dev_trib "vDevTrib": String,
        /// Imposto devido aos estados.
        v_ibs_uf "vIBSUF": String,
    }
}

estrutura_de_saida! {
    /// Total do IBS municipal.
    TotalIbsMun {
        /// Montante adiado nesta parcela.
        v_dif "vDif": String,
        /// Devolução de tributos (cashback) nesta parcela.
        v_dev_trib "vDevTrib": String,
        /// Imposto devido aos municípios.
        v_ibs_mun "vIBSMun": String,
    }
}

estrutura_de_saida! {
    /// Total da CBS.
    TotalCbs {
        /// Montante adiado.
        v_dif "vDif": String,
        /// Devolução de tributos (cashback).
        v_dev_trib "vDevTrib": String,
        /// Contribuição devida.
        v_cbs "vCBS": String,
        /// Crédito presumido da operação.
        v_cred_pres "vCredPres": String,
        /// Crédito presumido em condição suspensiva.
        v_cred_pres_cond_sus "vCredPresCondSus": String,
    }
}

estrutura_de_saida! {
    /// Total da monofasia.
    TotalMonofasia {
        /// IBS da cobrança comum.
        v_ibs_mono "vIBSMono": String,
        /// CBS da cobrança comum.
        v_cbs_mono "vCBSMono": String,
        /// IBS a reter.
        v_ibs_mono_reten "vIBSMonoReten": String,
        /// CBS a reter.
        v_cbs_mono_reten "vCBSMonoReten": String,
        /// IBS retido anteriormente.
        v_ibs_mono_ret "vIBSMonoRet": String,
        /// CBS retida anteriormente.
        v_cbs_mono_ret "vCBSMonoRet": String,
    }
}
