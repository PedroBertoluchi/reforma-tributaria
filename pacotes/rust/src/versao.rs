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
    /// Versão do motor e da base embutidos.
    pub fn versao(&self) -> Versao {
        let lido = Json::ler(include_str!("../dados/versao.json")).unwrap_or(Json::Nulo);
        let texto = |nome: &str| match lido.campo(nome) {
            Some(Json::Texto(t)) => t.clone(),
            _ => String::new(),
        };
        Versao { motor: texto("motor"), base: texto("base"), data: texto("dataBase") }
    }
}
