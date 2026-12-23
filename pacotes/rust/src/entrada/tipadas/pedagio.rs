use crate::decimal::Decimal;
use crate::modelo::estrutura;

estrutura! {
    /// Operação de pedágio.
    OperacaoPedagio {
        data_hora_emissao "dataHoraEmissao": Option<String>,
        codigo_municipio_origem "codigoMunicipioOrigem": Option<i64>,
        uf_municipio_origem "ufMunicipioOrigem": Option<String>,
        cst "cst": Option<String>,
        base_calculo "baseCalculo": Option<Decimal>,
        c_class_trib "cClassTrib": Option<String>,
        trechos "trechos": Vec<TrechoPedagio>,
    }
}

estrutura! {
    /// Trecho de rodovia em um município.
    TrechoPedagio {
        numero "numero": Option<i64>,
        municipio "municipio": Option<i64>,
        uf "uf": Option<String>,
        extensao "extensao": Option<Decimal>,
    }
}
