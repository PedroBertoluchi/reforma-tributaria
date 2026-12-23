use crate::Calculadora;
use crate::json::Json;

/// Versão do motor oficial portado e da base embutida.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Versao {
    /// Versão do motor oficial do regime geral.
    pub motor: String,
    /// Versão da base de dados oficial.
    pub base: String,
    /// Data da base (`AAAA-MM-DD`).
    pub data: String,
}

impl Calculadora {
    /// Versão do motor e da base embutidos; a base de [`Calculadora::com_nucleo`] não muda a resposta.
    pub fn versao_embutida() -> Versao {
        let lido = Json::ler(include_str!("../dados/versao.json")).unwrap_or(Json::Nulo);
        let texto = |nome: &str| lido.campo_texto(nome).unwrap_or_default().to_string();
        Versao { motor: texto("motor"), base: texto("base"), data: texto("dataBase") }
    }
}
