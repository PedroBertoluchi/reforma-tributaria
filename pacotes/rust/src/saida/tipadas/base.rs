use crate::decimal::Decimal;
use crate::serializacao::estrutura_de_saida;

estrutura_de_saida! {
    /// Bases unificadas de NF-e e NFC-e.
    BaseUnificadaCalculada {
        /// Componentes informados que ficaram fora das bases, e por quê.
        avisos "avisos": Vec<String>,
        /// Valor tributável pelo Imposto Seletivo.
        base_is "baseIS": Decimal,
        /// Valor sobre o qual incidem CBS e IBS no regime regular.
        base_rg "baseRG": Decimal,
        /// Receita bruta do item no Simples Nacional (`RBSNItem`).
        base_sn "baseSN": Decimal,
    }
}

estrutura_de_saida! {
    /// Bases unificadas de NFS-e.
    BaseNfseCalculada {
        /// Ressalvas que não impedem o cálculo.
        avisos "avisos": Vec<String>,
        /// Valor tributável por CBS e IBS no regime regular; `None` para prestador MEI.
        base_rg "baseRG" nulo: Option<Decimal>,
        /// Receita bruta no Simples Nacional; `None` para MEI, não optante ou sem regime de apuração.
        base_sn "baseSN" nulo: Option<Decimal>,
        /// Regras da NFS-e violadas pelos dados informados.
        erros "erros": Vec<ErroDeBase>,
    }
}

estrutura_de_saida! {
    /// Erro de regra da base de NFS-e.
    ErroDeBase {
        /// Identificador da regra, como `E0436`.
        codigo "codigo": String,
        /// Explicação da violação.
        mensagem "mensagem": String,
    }
}

estrutura_de_saida! {
    /// Base de cálculo sobre mercadorias.
    BaseMercadoriaCalculada {
        /// Valor tributável da operação.
        base_calculo "baseCalculo": Decimal,
    }
}
