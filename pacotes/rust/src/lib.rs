#![doc = include_str!("../README.md")]
#![forbid(unsafe_code)]

mod aliquota_propria;
mod base_calculo;
mod calculo;
#[cfg(feature = "catalogo")]
mod catalogo;
/// Tipos devolvidos pelas consultas à base.
pub mod consultas;
/// Decimal exato usado nas entradas.
pub mod decimal;
mod entrada;
/// Erro das operações do motor.
pub mod erro;
#[doc(hidden)]
pub mod expressao;
/// JSON usado pelo motor.
pub mod json;
mod modelo;
mod observabilidade;
mod pedagio;
mod saida;
mod simples;
mod tabelas;
mod versao;

#[cfg(feature = "catalogo")]
pub use catalogo::{ItemDeCatalogo, Municipio};
pub use entrada::tipadas::*;
pub use erro::ErroDeCalculo;
pub use saida::tipadas::*;
pub use versao::Versao;

use json::Json;
use modelo::Valor;
use std::sync::{Arc, OnceLock};
use tabelas::Base;

static EMBUTIDA: OnceLock<Result<Arc<Base>, ErroDeCalculo>> = OnceLock::new();

const REGIME_GERAL: &str = "/api/calculadora/regime-geral";
const PEDAGIO: &str = "/api/calculadora/pedagio";

/// Status HTTP e corpo, iguais aos do serviço oficial.
#[derive(Debug, Clone, PartialEq)]
pub struct Resposta {
    /// Status HTTP do serviço oficial.
    pub status: u16,
    /// Corpo JSON.
    pub corpo: String,
}

/// Motor de cálculo de CBS, IBS e Imposto Seletivo.
#[derive(Default)]
pub struct Calculadora {
    propria: Option<Arc<Base>>,
}

mod selo {
    pub trait Selada {}
}

/// Entradas aceitas por [`Calculadora::calcular_base`].
pub trait EntradaDeBase: selo::Selada {
    /// Tipo da resposta desta entrada.
    type Saida;
    #[doc(hidden)]
    const ROTA: &'static str;
    #[doc(hidden)]
    fn corpo(&self) -> String;
    #[doc(hidden)]
    fn saida(valor: &Json) -> Result<Self::Saida, ErroDeCalculo>;
}

macro_rules! entrada_de_base {
    ($entrada:ty, $saida:ty, $rota:literal) => {
        impl selo::Selada for $entrada {}

        impl EntradaDeBase for $entrada {
            type Saida = $saida;
            const ROTA: &'static str = concat!("/api/calculadora/base-calculo/", $rota);

            fn corpo(&self) -> String {
                self.para_json()
            }

            fn saida(valor: &Json) -> Result<Self::Saida, ErroDeCalculo> {
                tipar(valor)
            }
        }
    };
}

entrada_de_base!(BaseUnificada, BaseUnificadaCalculada, "base-calculo-unificada");
entrada_de_base!(BaseNfse, BaseNfseCalculada, "base-calculo-unificada-nfse");
entrada_de_base!(BaseCbsIbsMercadorias, BaseMercadoriaCalculada, "cbs-ibs-mercadorias");
entrada_de_base!(BaseSeletivoMercadorias, BaseMercadoriaCalculada, "is-mercadorias");

fn tipar<T: Valor>(valor: &Json) -> Result<T, ErroDeCalculo> {
    T::ler(valor).ok_or_else(|| ErroDeCalculo::interno("Saida fora do formato esperado"))
}

fn interpretar<T: Valor>(resposta: &Resposta) -> Result<T, ErroDeCalculo> {
    let corpo = Json::ler(&resposta.corpo).map_err(|_| ErroDeCalculo::interno("Saida fora do formato esperado"))?;
    if resposta.status == 200 {
        return tipar(&corpo);
    }
    Err(ErroDeCalculo::de_resposta(resposta.status, &corpo))
}

impl Calculadora {
    /// Calculadora com os dados oficiais embutidos.
    pub fn new() -> Self {
        Self::default()
    }

    /// Calculadora com outro `nucleo.json`, para atualizar a base sem trocar de versão.
    pub fn com_nucleo(nucleo: &str) -> Result<Self, ErroDeCalculo> {
        Ok(Self { propria: Some(Arc::new(Base::carregar(nucleo)?)) })
    }

    fn base(&self) -> Result<Arc<Base>, ErroDeCalculo> {
        match &self.propria {
            Some(base) => Ok(Arc::clone(base)),
            None => EMBUTIDA.get_or_init(|| Base::carregar(include_str!("../dados/nucleo.json")).map(Arc::new)).clone(),
        }
    }

    /// Calcula uma operação do regime geral.
    pub fn calcular(&self, operacao: &Operacao) -> Result<Roc, ErroDeCalculo> {
        tipar(&self.rodar(REGIME_GERAL, &operacao.para_json())?)
    }

    /// Calcula item a item, apontando os erros de cada um em vez de parar no primeiro.
    pub fn observar(&self, operacao: &Operacao) -> Result<Observacao, ErroDeCalculo> {
        interpretar(&self.executar(observabilidade::ROTA, &operacao.para_json()))
    }

    /// Calcula CBS e IBS do pedágio por trecho.
    pub fn calcular_pedagio(&self, operacao: &OperacaoPedagio) -> Result<Pedagio, ErroDeCalculo> {
        tipar(&self.rodar(PEDAGIO, &operacao.para_json())?)
    }

    /// Calcula a base de cálculo; o tipo da entrada escolhe a rota oficial.
    pub fn calcular_base<E: EntradaDeBase>(&self, entrada: &E) -> Result<E::Saida, ErroDeCalculo> {
        E::saida(&self.rodar(E::ROTA, &entrada.corpo())?)
    }

    /// Calcula IBS e CBS do Simples Nacional.
    pub fn calcular_simples_nacional(&self, operacao: &OperacaoSimples, apuracao: Apuracao) -> Result<SimplesNacional, ErroDeCalculo> {
        let rota = match apuracao {
            Apuracao::Assistida => simples::ROTA.to_string(),
            Apuracao::NaoAssistida => format!("{}/nao-assistido", simples::ROTA),
        };
        interpretar(&self.executar(&rota, &operacao.para_json()))
    }

    fn rodar(&self, rota: &str, corpo: &str) -> Result<Json, ErroDeCalculo> {
        let base = self.base()?;
        match rota {
            REGIME_GERAL => calculo::calcular(&base, &entrada::Operacao::de_json(&base, corpo)?),
            PEDAGIO => pedagio::calcular(&base, corpo),
            _ => base_calculo::executar(&base, rota, corpo)
                .unwrap_or_else(|| Err(ErroDeCalculo::rota_desconhecida(rota.strip_prefix("/api/calculadora/").unwrap_or(rota)))),
        }
    }

    /// Modo compatível: rota e corpo JSON do serviço oficial, com o mesmo status e corpo.
    pub fn executar(&self, rota: &str, corpo: &str) -> Resposta {
        let nome = ["/", "api/", "calculadora/"].iter().fold(rota, |resto, prefixo| resto.strip_prefix(prefixo).unwrap_or(resto));
        let rota = &format!("/api/calculadora/{nome}");
        let falha = |erro: ErroDeCalculo| Resposta { status: erro.status, corpo: erro.para_json(rota).para_texto() };
        if rota.strip_prefix(simples::ROTA).is_some_and(|r| r.is_empty() || r == "/nao-assistido") {
            return self.base().and_then(|base| simples::calcular(&base, rota, corpo)).unwrap_or_else(|erro| simples::falha(rota, &erro));
        }
        if rota == observabilidade::ROTA {
            return observabilidade::executar(self.base(), corpo);
        }
        match self.rodar(rota, corpo) {
            Ok(valor) => Resposta { status: 200, corpo: valor.para_texto() },
            Err(erro) => falha(erro),
        }
    }
}
