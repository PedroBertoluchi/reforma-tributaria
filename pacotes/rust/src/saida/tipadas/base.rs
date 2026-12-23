use crate::decimal::Decimal;
use crate::modelo::estrutura;

estrutura! {
    /// Bases unificadas de NF-e e NFC-e.
    BaseUnificadaCalculada {
        avisos "avisos": Vec<String>,
        base_is "baseIS": Decimal,
        base_rg "baseRG": Decimal,
        base_sn "baseSN": Decimal,
    }
}

estrutura! {
    /// Bases unificadas de NFS-e.
    BaseNfseCalculada {
        avisos "avisos": Vec<String>,
        base_rg "baseRG" nulo: Option<Decimal>,
        base_sn "baseSN" nulo: Option<Decimal>,
        erros "erros": Vec<ErroDeBase>,
    }
}

estrutura! {
    /// Erro de regra da base de NFS-e.
    ErroDeBase {
        codigo "codigo": String,
        mensagem "mensagem": String,
    }
}

estrutura! {
    /// Base de cálculo sobre mercadorias.
    BaseMercadoriaCalculada {
        base_calculo "baseCalculo": Decimal,
    }
}
