use crate::decimal::Decimal;
use crate::serializacao::estrutura;

estrutura! {
    /// Operação do regime geral, como o `OperacaoInput` oficial.
    Operacao {
        /// Identificador da operação; obrigatório.
        id "id": Option<String>,
        /// Versão informada pelo emissor (`versao`), como `1.0.0`; obrigatória.
        versao "versao": Option<String>,
        /// Data e hora do fato gerador (`dhFatoGerador`): `AAAA-MM-DDTHH:MM:SS` seguido de `Z` ou de `±HH:MM`.
        dh_fato_gerador "dhFatoGerador": Option<String>,
        /// Data e hora de emissão (`dataHoraEmissao`), no mesmo formato; usada quando falta `dh_fato_gerador`.
        data_hora_emissao "dataHoraEmissao": Option<String>,
        /// Código IBGE do município; obrigatório.
        municipio "municipio": Option<i64>,
        /// Sigla da UF, com 2 letras.
        uf "uf": Option<String>,
        /// Código do tipo de documento fiscal (`tpDoc`), de 1 a 999.
        tp_doc "tpDoc": Option<i64>,
        /// Grupo de compra governamental (`gCompraGov`).
        g_compra_gov "gCompraGov": Option<CompraGov>,
        /// Itens da operação: ao menos um e no máximo 2000.
        itens "itens": Vec<Item>,
    }
}

estrutura! {
    /// Compra governamental.
    CompraGov {
        /// Tipo do ente governamental comprador (`tpEnteGov`), de 1 a 6; obrigatório no grupo.
        tp_ente_gov "tpEnteGov": Option<i64>,
        /// Tipo da operação governamental (`tpOperGov`), de 1 a 5.
        tp_oper_gov "tpOperGov": Option<i64>,
    }
}

estrutura! {
    /// Item da operação.
    Item {
        /// Número do item, de 1 a 9999999; obrigatório.
        numero "numero": Option<i64>,
        /// Código NCM, com 8 dígitos.
        ncm "ncm": Option<String>,
        /// Código NBS, com 9 dígitos.
        nbs "nbs": Option<String>,
        /// Quantidade, com até 11 dígitos inteiros e 4 casas; sem ela, o cálculo usa 1.
        quantidade "quantidade": Option<Decimal>,
        /// Unidade de medida, como `UN` ou `KG`.
        unidade "unidade": Option<String>,
        /// Código de Situação Tributária (`CST`), com 3 dígitos; obrigatório.
        cst "cst": Option<String>,
        /// Código de Classificação Tributária (`cClassTrib`), com 6 dígitos; obrigatório.
        c_class_trib "cClassTrib": Option<String>,
        /// Base de cálculo (`baseCalculo`) em reais, não negativa, com até 13 dígitos inteiros e 2 casas.
        base_calculo "baseCalculo": Option<Decimal>,
        /// Imposto Seletivo do item (`impostoSeletivo`).
        imposto_seletivo "impostoSeletivo": Option<ImpostoSeletivo>,
        /// Classificação da tributação regular (`tributacaoRegular`).
        tributacao_regular "tributacaoRegular": Option<TributacaoRegular>,
        /// Alíquotas informadas no lugar das da base (`aliquotasNominais`).
        aliquotas_nominais "aliquotasNominais": Option<AliquotasNominais>,
        /// Valores que compõem a base de cálculo (`gComponentesBC`).
        g_componentes_bc "gComponentesBC": Option<ComponentesBc>,
    }
}

estrutura! {
    /// Imposto Seletivo do item.
    ImpostoSeletivo {
        /// `CST` do Imposto Seletivo, com 3 dígitos; obrigatório.
        cst "cst": Option<String>,
        /// Classificação do Imposto Seletivo (`cClassTrib`), com 6 dígitos; obrigatória.
        c_class_trib "cClassTrib": Option<String>,
        /// Base de cálculo do Imposto Seletivo em reais, com até 13 dígitos inteiros e 2 casas; obrigatória.
        base_calculo "baseCalculo": Option<Decimal>,
        /// Quantidade na unidade de `unidade`, com até 11 dígitos inteiros e 4 casas.
        quantidade "quantidade": Option<Decimal>,
        /// Unidade de medida da quantidade.
        unidade "unidade": Option<String>,
        /// Imposto Seletivo informado (`impostoInformado`), em reais.
        imposto_informado "impostoInformado": Option<Decimal>,
    }
}

estrutura! {
    /// Classificação da tributação regular.
    TributacaoRegular {
        /// `CST` da tributação regular, com 3 dígitos; obrigatório.
        cst "cst": Option<String>,
        /// `cClassTrib` da tributação regular, com 6 dígitos; obrigatório.
        c_class_trib "cClassTrib": Option<String>,
    }
}

estrutura! {
    /// Alíquotas informadas para cálculo simulado.
    AliquotasNominais {
        /// Alíquota da CBS em percentual, de 0 a 100, com até 4 casas.
        cbs "cbs": Option<Decimal>,
        /// Alíquota do IBS estadual (`ibsEstadual`) em percentual, de 0 a 100, com até 4 casas.
        ibs_estadual "ibsEstadual": Option<Decimal>,
        /// Alíquota do IBS municipal (`ibsMunicipal`) em percentual, de 0 a 100, com até 4 casas.
        ibs_municipal "ibsMunicipal": Option<Decimal>,
        /// Alíquotas do Imposto Seletivo (`impostoSeletivo`).
        imposto_seletivo "impostoSeletivo": Option<AliquotasSeletivo>,
    }
}

estrutura! {
    /// Alíquotas informadas do Imposto Seletivo.
    AliquotasSeletivo {
        /// Alíquota ad valorem (`adValorem`) em percentual, de 0 a 100, com até 4 casas.
        ad_valorem "adValorem": Option<Decimal>,
        /// Alíquota específica (`adRem`), em reais por unidade.
        ad_rem "adRem": Option<Decimal>,
    }
}

estrutura! {
    /// Componentes da base de cálculo (`gComponentesBC`).
    ComponentesBc {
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
