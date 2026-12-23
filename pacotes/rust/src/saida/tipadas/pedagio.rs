use crate::decimal::Decimal;
use crate::serializacao::estrutura_de_saida;

estrutura_de_saida! {
    /// Saída do cálculo de pedágio.
    Pedagio {
        /// Valor do pedágio sobre o qual incidem CBS e IBS.
        base_calculo "baseCalculo": Decimal,
        /// Código de classificação tributária.
        c_class_trib "cClassTrib": String,
        /// Código de situação tributária.
        cst "cst": String,
        /// Momento da emissão, que define as alíquotas vigentes.
        data_hora_emissao "dataHoraEmissao": String,
        /// Soma das extensões, na unidade usada nos trechos.
        extensao_total "extensaoTotal": Decimal,
        /// Código IBGE do município onde o percurso começa.
        municipio_origem "municipioOrigem": i64,
        /// Cada tributo somado em todos os trechos.
        total "total": TotalPedagio,
        /// Rateio da cobrança entre os municípios atravessados.
        trechos "trechos": Vec<TrechoCalculado>,
        /// Sigla da UF do município de origem.
        uf_municipio_origem "ufMunicipioOrigem": String,
    }
}

estrutura_de_saida! {
    /// Totais do pedágio.
    TotalPedagio {
        /// Apuração da contribuição federal no percurso.
        cbs_total "cbsTotal": ValoresPedagio,
        /// Apuração da parcela estadual do IBS no percurso.
        ibs_estadual_total "ibsEstadualTotal": ValoresPedagio,
        /// Apuração da parcela municipal do IBS no percurso.
        ibs_municipal_total "ibsMunicipalTotal": ValoresPedagio,
    }
}

estrutura_de_saida! {
    /// Valores totais de um tributo no pedágio.
    ValoresPedagio {
        /// Valor do pedágio sobre o qual o tributo incide.
        base_calculo "baseCalculo": String,
        /// Soma das parcelas rateadas entre os trechos.
        valor_apurado "valorApurado": String,
        /// Montante a recolher, igual ao apurado.
        valor_devido "valorDevido": String,
        /// Montante a destacar no documento, igual ao apurado.
        valor_tributo "valorTributo": String,
    }
}

estrutura_de_saida! {
    /// Trecho calculado.
    TrechoCalculado {
        /// Valor total do pedágio, repetido em todos os trechos; o rateio aparece em cada tributo.
        base_calculo "baseCalculo": Decimal,
        /// Contribuição federal que cabe ao trecho.
        cbs "cbs": TributoTrecho,
        /// Comprimento da via neste trecho.
        extensao_trecho "extensaoTrecho": Decimal,
        /// Parcela estadual do IBS que cabe ao trecho.
        ibs_estadual "ibsEstadual": TributoTrecho,
        /// Parcela municipal do IBS que cabe ao trecho.
        ibs_municipal "ibsMunicipal": TributoTrecho,
        /// Código IBGE do município atravessado.
        municipio "municipio": i64,
        /// Número do trecho informado na entrada; a lista segue essa ordem.
        numero "numero": i64,
        /// Sigla da UF do município atravessado.
        uf "uf": Option<String>,
    }
}

estrutura_de_saida! {
    /// Alíquotas e valor de um tributo no trecho.
    TributoTrecho {
        /// Percentual vigente no local.
        aliquota "aliquota": Decimal,
        /// Percentual proporcional à fração do percurso que o trecho representa.
        aliquota_efetiva "aliquotaEfetiva": Decimal,
        /// Valor que cabe ao trecho, já com os centavos de sobra distribuídos.
        tributo_calculado "tributoCalculado": Decimal,
    }
}
