use crate::decimal::Decimal;
use crate::modelo::estrutura;

estrutura! {
    /// Operação do regime geral, como o `OperacaoInput` oficial.
    Operacao {
        id "id": Option<String>,
        versao "versao": Option<String>,
        dh_fato_gerador "dhFatoGerador": Option<String>,
        data_hora_emissao "dataHoraEmissao": Option<String>,
        municipio "municipio": Option<i64>,
        uf "uf": Option<String>,
        tp_doc "tpDoc": Option<i64>,
        g_compra_gov "gCompraGov": Option<CompraGov>,
        itens "itens": Vec<Item>,
    }
}

estrutura! {
    /// Compra governamental.
    CompraGov {
        tp_ente_gov "tpEnteGov": Option<i64>,
        tp_oper_gov "tpOperGov": Option<i64>,
    }
}

estrutura! {
    /// Item da operação.
    Item {
        numero "numero": Option<i64>,
        ncm "ncm": Option<String>,
        nbs "nbs": Option<String>,
        quantidade "quantidade": Option<Decimal>,
        unidade "unidade": Option<String>,
        cst "cst": Option<String>,
        c_class_trib "cClassTrib": Option<String>,
        base_calculo "baseCalculo": Option<Decimal>,
        imposto_seletivo "impostoSeletivo": Option<ImpostoSeletivo>,
        tributacao_regular "tributacaoRegular": Option<TributacaoRegular>,
        aliquotas_nominais "aliquotasNominais": Option<AliquotasNominais>,
        g_componentes_bc "gComponentesBC": Option<ComponentesBc>,
    }
}

estrutura! {
    /// Imposto Seletivo do item.
    ImpostoSeletivo {
        cst "cst": Option<String>,
        c_class_trib "cClassTrib": Option<String>,
        base_calculo "baseCalculo": Option<Decimal>,
        quantidade "quantidade": Option<Decimal>,
        unidade "unidade": Option<String>,
        imposto_informado "impostoInformado": Option<Decimal>,
    }
}

estrutura! {
    /// Classificação da tributação regular.
    TributacaoRegular {
        cst "cst": Option<String>,
        c_class_trib "cClassTrib": Option<String>,
    }
}

estrutura! {
    /// Alíquotas informadas para cálculo simulado.
    AliquotasNominais {
        cbs "cbs": Option<Decimal>,
        ibs_estadual "ibsEstadual": Option<Decimal>,
        ibs_municipal "ibsMunicipal": Option<Decimal>,
        imposto_seletivo "impostoSeletivo": Option<AliquotasSeletivo>,
    }
}

estrutura! {
    /// Alíquotas informadas do Imposto Seletivo.
    AliquotasSeletivo {
        ad_valorem "adValorem": Option<Decimal>,
        ad_rem "adRem": Option<Decimal>,
    }
}

estrutura! {
    /// Componentes da base de cálculo (`gComponentesBC`).
    ComponentesBc {
        v_prod "vProd": Option<Decimal>,
        v_frete "vFrete": Option<Decimal>,
        v_seg "vSeg": Option<Decimal>,
        v_outro "vOutro": Option<Decimal>,
        v_ii "vII": Option<Decimal>,
        v_is "vIS": Option<Decimal>,
        v_desc "vDesc": Option<Decimal>,
        v_pis "vPIS": Option<Decimal>,
        v_cofins "vCOFINS": Option<Decimal>,
        v_icms "vICMS": Option<Decimal>,
        v_icms_uf_dest "vICMSUFDest": Option<Decimal>,
        v_fcp "vFCP": Option<Decimal>,
        v_fcp_uf_dest "vFCPUFDest": Option<Decimal>,
        v_icms_mono "vICMSMono": Option<Decimal>,
        v_issqn "vISSQN": Option<Decimal>,
    }
}
