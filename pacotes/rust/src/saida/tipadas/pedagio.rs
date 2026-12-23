use crate::decimal::Decimal;
use crate::modelo::estrutura;

estrutura! {
    /// Saída do cálculo de pedágio.
    Pedagio {
        base_calculo "baseCalculo": Decimal,
        c_class_trib "cClassTrib": String,
        cst "cst": String,
        data_hora_emissao "dataHoraEmissao": String,
        extensao_total "extensaoTotal": Decimal,
        municipio_origem "municipioOrigem": i64,
        total "total": TotalPedagio,
        trechos "trechos": Vec<TrechoCalculado>,
        uf_municipio_origem "ufMunicipioOrigem": String,
    }
}

estrutura! {
    /// Totais do pedágio.
    TotalPedagio {
        cbs_total "cbsTotal": ValoresPedagio,
        ibs_estadual_total "ibsEstadualTotal": ValoresPedagio,
        ibs_municipal_total "ibsMunicipalTotal": ValoresPedagio,
    }
}

estrutura! {
    /// Valores totais de um tributo no pedágio.
    ValoresPedagio {
        base_calculo "baseCalculo": String,
        valor_apurado "valorApurado": String,
        valor_devido "valorDevido": String,
        valor_tributo "valorTributo": String,
    }
}

estrutura! {
    /// Trecho calculado.
    TrechoCalculado {
        base_calculo "baseCalculo": Decimal,
        cbs "cbs": TributoTrecho,
        extensao_trecho "extensaoTrecho": Decimal,
        ibs_estadual "ibsEstadual": TributoTrecho,
        ibs_municipal "ibsMunicipal": TributoTrecho,
        municipio "municipio": i64,
        numero "numero": i64,
        uf "uf": Option<String>,
    }
}

estrutura! {
    /// Alíquotas e valor de um tributo no trecho.
    TributoTrecho {
        aliquota "aliquota": Decimal,
        aliquota_efetiva "aliquotaEfetiva": Decimal,
        tributo_calculado "tributoCalculado": Decimal,
    }
}
