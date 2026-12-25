use crate::base_calculo::Componentes;
use crate::decimal::Decimal;

mod conversao;
mod leitura;
mod regime_geral;
pub(crate) mod tipadas;

pub(crate) use conversao::{
    TipoInteiro, aparado, converter_inteiro, convertido, data_hora_de, data_valida, de_tipo, decimal_de, inteiro_de,
    lista_de, objeto_de, raiz, raiz_com, so_espacos, texto_de, total_de,
};
pub(crate) use leitura::{Digitos, Faixa, FalhaDeCampo, Leitura};
pub(crate) use regime_geral::{LeituraDaOperacao, ler, raiz_da_operacao, raiz_do_calculo};

pub(crate) const ITENS_MAXIMOS: usize = 2000;
pub(crate) const ITENS_ACIMA_DO_LIMITE: &str = "Quantidade de itens acima do limite";

#[derive(Debug, Clone, Default)]
pub(crate) struct SelecaoLida {
    pub(crate) cst: String,
    pub(crate) classificacao: String,
}

#[derive(Debug, Clone, Default)]
pub(crate) struct SeletivoLido {
    pub(crate) selecao: SelecaoLida,
    pub(crate) base_calculo: Option<Decimal>,
    pub(crate) quantidade: Option<Decimal>,
    pub(crate) unidade: Option<String>,
    pub(crate) imposto_informado: Option<Decimal>,
}

#[derive(Debug, Clone, Default)]
pub(crate) struct AliquotasLidas {
    pub(crate) cbs: Option<Decimal>,
    pub(crate) ibs_estadual: Option<Decimal>,
    pub(crate) ibs_municipal: Option<Decimal>,
    pub(crate) seletivo_ad_valorem: Option<Decimal>,
    pub(crate) seletivo_ad_rem: Option<Decimal>,
}

#[derive(Debug, Clone, Default)]
pub(crate) struct ItemLido {
    pub(crate) numero: u64,
    pub(crate) ncm: Option<String>,
    pub(crate) nbs: Option<String>,
    pub(crate) selecao: SelecaoLida,
    pub(crate) base_calculo: Option<Decimal>,
    pub(crate) quantidade: Option<Decimal>,
    pub(crate) unidade: Option<String>,
    pub(crate) seletivo: Option<SeletivoLido>,
    pub(crate) regular: Option<SelecaoLida>,
    pub(crate) componentes: Option<Componentes>,
    pub(crate) aliquotas: Option<AliquotasLidas>,
}

#[derive(Debug, Clone, Default)]
pub(crate) struct OperacaoLida {
    pub(crate) data: Option<String>,
    pub(crate) municipio: u64,
    pub(crate) uf: Option<String>,
    pub(crate) tipo_documento: Option<u64>,
    pub(crate) ente: Option<u8>,
    pub(crate) tipo_operacao: Option<u8>,
    pub(crate) compra_governamental: bool,
    pub(crate) itens: Vec<Option<ItemLido>>,
}
