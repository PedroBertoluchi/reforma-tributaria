use crate::decimal::Decimal;
use crate::serializacao::estrutura;

estrutura! {
    /// Componentes para a base unificada de NF-e e NFC-e.
    BaseUnificada {
        /// Ano do fato gerador; obrigatório.
        ano_fato_gerador "anoFatoGerador": Option<i64>,
        /// Modelo do documento fiscal: 55 (NF-e) ou 65 (NFC-e); obrigatório.
        tipo_documento "tipoDocumento": Option<i64>,
        /// Natureza: `BEM` ou `SERVICO`; obrigatória.
        natureza "natureza": Option<String>,
        /// Valor dos produtos (`vProd`), em reais.
        v_prod "vProd": Option<Decimal>,
        /// Valor do frete (`vFrete`), em reais.
        v_frete "vFrete": Option<Decimal>,
        /// Valor do seguro (`vSeg`), em reais.
        v_seg "vSeg": Option<Decimal>,
        /// Outras despesas acessórias (`vOutro`), em reais.
        v_outro "vOutro": Option<Decimal>,
        /// Valor do Imposto de Importação (`vII`), em reais.
        v_ii "vII": Option<Decimal>,
        /// Valor do Imposto Seletivo (`vIS`), em reais.
        v_is "vIS": Option<Decimal>,
        /// Valor do desconto (`vDesc`), em reais.
        v_desc "vDesc": Option<Decimal>,
        /// Valor do PIS (`vPIS`), em reais.
        v_pis "vPIS": Option<Decimal>,
        /// Valor da COFINS (`vCOFINS`), em reais.
        v_cofins "vCOFINS": Option<Decimal>,
        /// Valor do ICMS (`vICMS`), em reais.
        v_icms "vICMS": Option<Decimal>,
        /// Valor do ICMS da UF de destino (`vICMSUFDest`), em reais.
        v_icms_uf_dest "vICMSUFDest": Option<Decimal>,
        /// Valor do Fundo de Combate à Pobreza (`vFCP`), em reais.
        v_fcp "vFCP": Option<Decimal>,
        /// Valor do Fundo de Combate à Pobreza da UF de destino (`vFCPUFDest`), em reais.
        v_fcp_uf_dest "vFCPUFDest": Option<Decimal>,
        /// Valor do ICMS monofásico (`vICMSMono`), em reais.
        v_icms_mono "vICMSMono": Option<Decimal>,
        /// Valor do ISSQN (`vISSQN`), em reais.
        v_issqn "vISSQN": Option<Decimal>,
    }
}

estrutura! {
    /// Componentes para a base unificada de NFS-e.
    BaseNfse {
        /// Ano do fato gerador; obrigatório.
        ano_fato_gerador "anoFatoGerador": Option<i64>,
        /// Campo `tipoDocumento` do leiaute; o cálculo da NFS-e não o lê.
        tipo_documento "tipoDocumento": Option<i64>,
        /// Campo `natureza` do leiaute; o cálculo da NFS-e não o lê.
        natureza "natureza": Option<String>,
        /// Situação perante o Simples Nacional (`opSimpNac`): 1 não optante, 2 MEI, 3 ME ou EPP, 4 optante
        /// pendente; obrigatória.
        op_simp_nac "opSimpNac": Option<i64>,
        /// Situação da operação: `comum`, `salaoParceiro` ou `locacao9903`; obrigatória.
        situacao "situacao": Option<String>,
        /// Regime de apuração do IBS e da CBS no Simples Nacional (`regApIBSCBSSN`), de 1 a 3.
        reg_ap_ibs_cbs_sn "regApIBSCBSSN": Option<i64>,
        /// Documentos de ajuste da base de cálculo.
        documentos "documentos": Vec<DocumentoAjuste>,
        /// Valor do serviço (`vServ`), em reais.
        v_serv "vServ": Option<Decimal>,
        /// Valor do desconto incondicionado (`vDescIncond`), em reais.
        v_desc_incond "vDescIncond": Option<Decimal>,
        /// Valor do ISSQN (`vISSQN`), em reais.
        v_issqn "vISSQN": Option<Decimal>,
        /// Dados de locação de imóveis; obrigatórios quando `situacao` é `locacao9903`.
        locacao "locacao": Option<Locacao>,
        /// Valor do PIS (`vPIS`), em reais.
        v_pis "vPIS": Option<Decimal>,
        /// Valor da COFINS (`vCOFINS`), em reais.
        v_cofins "vCOFINS": Option<Decimal>,
    }
}

estrutura! {
    /// Documento de ajuste da base de cálculo.
    DocumentoAjuste {
        /// Tipo do ajuste da base de cálculo (`tpAjusteBC`), como `101`; obrigatório.
        tp_ajuste_bc "tpAjusteBC": Option<String>,
        /// Valor do ajuste aplicado (`vAjusteAplic`), em reais; obrigatório.
        v_ajuste_aplic "vAjusteAplic": Option<Decimal>,
        /// Descrição do tipo de ajuste (`xTpAjusteBC`); obrigatória no tipo `199`.
        x_tp_ajuste_bc "xTpAjusteBC": Option<String>,
    }
}

estrutura! {
    /// Dados de locação de imóveis.
    Locacao {
        /// Soma dos ajustes da locação de imóveis (`somaAjustesLocImoveis`), em reais; obrigatória.
        soma_ajustes_loc_imoveis "somaAjustesLocImoveis": Option<Decimal>,
        /// Percentual de copropriedade (`pCopropriedade`): 50 é metade; obrigatório.
        p_copropriedade "pCopropriedade": Option<Decimal>,
        /// Valor total da operação (`vTotOper`), em reais; obrigatório.
        v_tot_oper "vTotOper": Option<Decimal>,
        /// Valor total do desconto incondicionado (`vDescIncondTot`), em reais; obrigatório.
        v_desc_incond_tot "vDescIncondTot": Option<Decimal>,
    }
}

estrutura! {
    /// Valores para a base de CBS e IBS sobre mercadorias.
    BaseCbsIbsMercadorias {
        /// Ano do fato gerador, de 2026 em diante; obrigatório.
        ano_fato_gerador "anoFatoGerador": Option<i64>,
        /// Valor do bem (`valorBem`), em reais.
        valor_bem "valorBem": Option<Decimal>,
        /// Ajuste de acréscimos (`ajusteAcrescimos`), em reais.
        ajuste_acrescimos "ajusteAcrescimos": Option<Decimal>,
        /// Juros, em reais.
        juros "juros": Option<Decimal>,
        /// Multas, em reais.
        multas "multas": Option<Decimal>,
        /// Encargos, em reais.
        encargos "encargos": Option<Decimal>,
        /// Outros tributos (`outrosTributos`), em reais.
        outros_tributos "outrosTributos": Option<Decimal>,
        /// Frete, em reais.
        frete "frete": Option<Decimal>,
        /// Imposto Seletivo (`impostoSeletivo`), em reais.
        imposto_seletivo "impostoSeletivo": Option<Decimal>,
        /// Demais importâncias (`demaisImportancias`), em reais.
        demais_importancias "demaisImportancias": Option<Decimal>,
        /// COSIP, em reais.
        cosip "cosip": Option<Decimal>,
        /// IPI, em reais.
        ipi "ipi": Option<Decimal>,
        /// Desconto incondicional (`descontoIncondicional`), em reais.
        desconto_incondicional "descontoIncondicional": Option<Decimal>,
        /// PIS, em reais; de 2027 em diante, só zero ou ausente.
        pis "pis": Option<Decimal>,
        /// PIS Importação (`pisImportacao`), em reais; de 2027 em diante, só zero ou ausente.
        pis_importacao "pisImportacao": Option<Decimal>,
        /// COFINS, em reais; de 2027 em diante, só zero ou ausente.
        cofins "cofins": Option<Decimal>,
        /// COFINS Importação (`cofinsImportacao`), em reais; de 2027 em diante, só zero ou ausente.
        cofins_importacao "cofinsImportacao": Option<Decimal>,
        /// ICMS, em reais; de 2033 em diante, só zero ou ausente.
        icms "icms": Option<Decimal>,
        /// ISS, em reais; de 2033 em diante, só zero ou ausente.
        iss "iss": Option<Decimal>,
    }
}

estrutura! {
    /// Valores para a base do Imposto Seletivo sobre mercadorias.
    BaseSeletivoMercadorias {
        /// Ano do fato gerador, de 2027 em diante; obrigatório.
        ano_fato_gerador "anoFatoGerador": Option<i64>,
        /// Valor do bem (`valorBem`), em reais.
        valor_bem "valorBem": Option<Decimal>,
        /// Ajuste de acréscimos (`ajusteAcrescimos`), em reais.
        ajuste_acrescimos "ajusteAcrescimos": Option<Decimal>,
        /// Juros, em reais.
        juros "juros": Option<Decimal>,
        /// Multas, em reais.
        multas "multas": Option<Decimal>,
        /// Encargos, em reais.
        encargos "encargos": Option<Decimal>,
        /// Outros tributos (`outrosTributos`), em reais.
        outros_tributos "outrosTributos": Option<Decimal>,
        /// Frete cobrado (`freteCobrado`), em reais.
        frete_cobrado "freteCobrado": Option<Decimal>,
        /// Demais importâncias (`demaisImportancias`), em reais.
        demais_importancias "demaisImportancias": Option<Decimal>,
        /// COSIP, em reais.
        cosip "cosip": Option<Decimal>,
        /// IPI, em reais.
        ipi "ipi": Option<Decimal>,
        /// Desconto incondicional (`descontoIncondicional`), em reais.
        desconto_incondicional "descontoIncondicional": Option<Decimal>,
        /// Bonificação, em reais.
        bonificacao "bonificacao": Option<Decimal>,
        /// Devolução de vendas (`devolucaoVendas`), em reais.
        devolucao_vendas "devolucaoVendas": Option<Decimal>,
        /// ICMS, em reais; de 2033 em diante, só zero ou ausente.
        icms "icms": Option<Decimal>,
        /// ISS, em reais; de 2033 em diante, só zero ou ausente.
        iss "iss": Option<Decimal>,
    }
}
