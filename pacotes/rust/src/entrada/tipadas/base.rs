use crate::decimal::Decimal;
use crate::modelo::estrutura;

estrutura! {
    /// Componentes para a base unificada de NF-e e NFC-e.
    BaseUnificada {
        ano_fato_gerador "anoFatoGerador": Option<i64>,
        tipo_documento "tipoDocumento": Option<i64>,
        natureza "natureza": Option<String>,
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

estrutura! {
    /// Componentes para a base unificada de NFS-e.
    BaseNfse {
        ano_fato_gerador "anoFatoGerador": Option<i64>,
        tipo_documento "tipoDocumento": Option<i64>,
        natureza "natureza": Option<String>,
        op_simp_nac "opSimpNac": Option<i64>,
        situacao "situacao": Option<String>,
        reg_ap_ibs_cbs_sn "regApIBSCBSSN": Option<i64>,
        documentos "documentos": Vec<DocumentoAjuste>,
        v_serv "vServ": Option<Decimal>,
        v_desc_incond "vDescIncond": Option<Decimal>,
        v_issqn "vISSQN": Option<Decimal>,
        locacao "locacao": Option<Locacao>,
        v_pis "vPIS": Option<Decimal>,
        v_cofins "vCOFINS": Option<Decimal>,
    }
}

estrutura! {
    /// Documento de ajuste da base de cálculo.
    DocumentoAjuste {
        tp_ajuste_bc "tpAjusteBC": Option<String>,
        v_ajuste_aplic "vAjusteAplic": Option<Decimal>,
        x_tp_ajuste_bc "xTpAjusteBC": Option<String>,
    }
}

estrutura! {
    /// Dados de locação de imóveis.
    Locacao {
        soma_ajustes_loc_imoveis "somaAjustesLocImoveis": Option<Decimal>,
        p_copropriedade "pCopropriedade": Option<Decimal>,
        v_tot_oper "vTotOper": Option<Decimal>,
        v_desc_incond_tot "vDescIncondTot": Option<Decimal>,
    }
}

estrutura! {
    /// Valores para a base de CBS e IBS sobre mercadorias.
    BaseCbsIbsMercadorias {
        ano_fato_gerador "anoFatoGerador": Option<i64>,
        valor_bem "valorBem": Option<Decimal>,
        ajuste_acrescimos "ajusteAcrescimos": Option<Decimal>,
        juros "juros": Option<Decimal>,
        multas "multas": Option<Decimal>,
        encargos "encargos": Option<Decimal>,
        outros_tributos "outrosTributos": Option<Decimal>,
        frete "frete": Option<Decimal>,
        imposto_seletivo "impostoSeletivo": Option<Decimal>,
        demais_importancias "demaisImportancias": Option<Decimal>,
        cosip "cosip": Option<Decimal>,
        ipi "ipi": Option<Decimal>,
        desconto_incondicional "descontoIncondicional": Option<Decimal>,
        pis "pis": Option<Decimal>,
        pis_importacao "pisImportacao": Option<Decimal>,
        cofins "cofins": Option<Decimal>,
        cofins_importacao "cofinsImportacao": Option<Decimal>,
        icms "icms": Option<Decimal>,
        iss "iss": Option<Decimal>,
    }
}

estrutura! {
    /// Valores para a base do Imposto Seletivo sobre mercadorias.
    BaseSeletivoMercadorias {
        ano_fato_gerador "anoFatoGerador": Option<i64>,
        valor_bem "valorBem": Option<Decimal>,
        ajuste_acrescimos "ajusteAcrescimos": Option<Decimal>,
        juros "juros": Option<Decimal>,
        multas "multas": Option<Decimal>,
        encargos "encargos": Option<Decimal>,
        outros_tributos "outrosTributos": Option<Decimal>,
        frete_cobrado "freteCobrado": Option<Decimal>,
        demais_importancias "demaisImportancias": Option<Decimal>,
        cosip "cosip": Option<Decimal>,
        ipi "ipi": Option<Decimal>,
        desconto_incondicional "descontoIncondicional": Option<Decimal>,
        bonificacao "bonificacao": Option<Decimal>,
        devolucao_vendas "devolucaoVendas": Option<Decimal>,
        icms "icms": Option<Decimal>,
        iss "iss": Option<Decimal>,
    }
}
