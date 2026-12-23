use crate::decimal::Decimal;
use crate::serializacao::estrutura;

estrutura! {
    /// Operação de pedágio.
    OperacaoPedagio {
        /// Data e hora de emissão (`dataHoraEmissao`): `AAAA-MM-DDTHH:MM:SS` seguido de `Z` ou de `±HH:MM`;
        /// obrigatória.
        data_hora_emissao "dataHoraEmissao": Option<String>,
        /// Código IBGE do município de origem; obrigatório.
        codigo_municipio_origem "codigoMunicipioOrigem": Option<i64>,
        /// Sigla da UF do município de origem; obrigatória.
        uf_municipio_origem "ufMunicipioOrigem": Option<String>,
        /// Código de Situação Tributária (`CST`), com 3 caracteres; obrigatório.
        cst "cst": Option<String>,
        /// Base de cálculo (`baseCalculo`) em reais, não negativa, com até 13 dígitos inteiros e 2 casas;
        /// obrigatória.
        base_calculo "baseCalculo": Option<Decimal>,
        /// Código de Classificação Tributária (`cClassTrib`), com 6 caracteres; obrigatório.
        c_class_trib "cClassTrib": Option<String>,
        /// Trechos percorridos: ao menos um e no máximo 2000.
        trechos "trechos": Vec<TrechoPedagio>,
    }
}

estrutura! {
    /// Trecho de rodovia em um município.
    TrechoPedagio {
        /// Número do trecho, a partir de 1 e sem repetição; obrigatório.
        numero "numero": Option<i64>,
        /// Código IBGE do município do trecho; obrigatório.
        municipio "municipio": Option<i64>,
        /// Sigla da UF do trecho; obrigatória.
        uf "uf": Option<String>,
        /// Extensão do trecho, na mesma unidade em todos eles; obrigatória.
        extensao "extensao": Option<Decimal>,
    }
}
