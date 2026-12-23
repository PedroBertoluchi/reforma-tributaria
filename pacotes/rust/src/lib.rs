#![doc = include_str!("../README.md")]
#![forbid(unsafe_code)]
#![warn(missing_docs)]

mod aliquota_propria;
mod base_calculo;
mod calculo;
#[cfg(feature = "catalogo")]
mod catalogo;
/// Tipos devolvidos pelas consultas à base.
pub mod consultas;
/// Decimal exato das entradas e saídas.
pub mod decimal;
mod entrada;
/// Erro das operações do motor.
pub mod erro;
mod expressao;
/// JSON usado pelo motor.
pub mod json;
mod localidade;
mod nomenclatura;
mod observabilidade;
mod pedagio;
mod saida;
mod serializacao;
mod simples;
mod tabelas;
mod tributo;
mod versao;

#[cfg(feature = "catalogo")]
pub use catalogo::{ItemDeCatalogo, Municipio};
pub use entrada::tipadas::*;
pub use erro::ErroDeCalculo;
pub use saida::tipadas::*;
pub use versao::Versao;

use json::Json;
use serializacao::Serializavel;
use std::sync::{Arc, OnceLock};
use tabelas::Base;

static EMBUTIDA: OnceLock<Result<Arc<Base>, ErroDeCalculo>> = OnceLock::new();

pub(crate) const PREFIXO_DAS_ROTAS: &str = "/api/calculadora/";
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
#[derive(Default, Clone)]
pub struct Calculadora {
    propria: Option<Arc<Base>>,
}

impl std::fmt::Debug for Calculadora {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Calculadora").field("base_propria", &self.propria.is_some()).finish()
    }
}

mod selo {
    use crate::erro::ErroDeCalculo;
    use crate::json::Json;
    use crate::serializacao::Serializavel;

    pub trait Selada {
        const ROTA: &'static str;
        fn corpo(&self) -> Json;
    }

    pub trait Tipada: Sized {
        fn de_valor(valor: &Json) -> Result<Self, ErroDeCalculo>;
    }

    impl<T: Serializavel> Tipada for T {
        fn de_valor(valor: &Json) -> Result<Self, ErroDeCalculo> {
            crate::tipar(valor)
        }
    }
}

/// Entradas aceitas por [`Calculadora::calcular_base`].
pub trait EntradaDeBase: selo::Selada {
    /// Tipo da resposta desta entrada.
    type Saida: selo::Tipada;
}

macro_rules! entrada_de_base {
    ($entrada:ty, $saida:ty, $rota:literal) => {
        impl selo::Selada for $entrada {
            const ROTA: &'static str = concat!("/api/calculadora/base-calculo/", $rota);

            fn corpo(&self) -> Json {
                self.escrever()
            }
        }

        impl EntradaDeBase for $entrada {
            type Saida = $saida;
        }
    };
}

entrada_de_base!(BaseUnificada, BaseUnificadaCalculada, "base-calculo-unificada");
entrada_de_base!(BaseNfse, BaseNfseCalculada, "base-calculo-unificada-nfse");
entrada_de_base!(BaseCbsIbsMercadorias, BaseMercadoriaCalculada, "cbs-ibs-mercadorias");
entrada_de_base!(BaseSeletivoMercadorias, BaseMercadoriaCalculada, "is-mercadorias");

fn tipar<T: Serializavel>(valor: &Json) -> Result<T, ErroDeCalculo> {
    T::ler(valor).map_err(|_| ErroDeCalculo::interno("Saída fora do formato esperado"))
}

#[derive(Clone, Copy)]
pub(crate) struct Servico {
    pub(crate) ler: fn(&str) -> Result<Json, ErroDeCalculo>,
    pub(crate) calcular: fn(&Base, &Json) -> Result<Json, ErroDeCalculo>,
}

pub(crate) fn rota_completa(rota: &str) -> String {
    let nome =
        ["/", "api/", "calculadora/"].iter().fold(rota, |resto, prefixo| resto.strip_prefix(prefixo).unwrap_or(resto));
    format!("{PREFIXO_DAS_ROTAS}{nome}")
}

fn servico(rota: &str) -> Result<Servico, ErroDeCalculo> {
    let achado = match rota {
        REGIME_GERAL => Some(calculo::SERVICO),
        PEDAGIO => Some(pedagio::SERVICO),
        observabilidade::ROTA => Some(observabilidade::SERVICO),
        _ => match rota.strip_prefix(simples::ROTA) {
            Some(sufixo) => simples::servico(sufixo),
            None => base_calculo::servico(rota),
        },
    };
    achado.ok_or_else(|| ErroDeCalculo::rota_desconhecida(rota.strip_prefix(PREFIXO_DAS_ROTAS).unwrap_or(rota)))
}

impl Calculadora {
    /// Calculadora com os dados oficiais embutidos.
    pub fn new() -> Self {
        Self::default()
    }

    /// Calculadora com outro `nucleo.json`, para atualizar a base sem trocar de versão.
    ///
    /// Recusa a base sem uma tabela ou coluna que o motor lê, a que tem nessa coluna um valor de tipo
    /// errado, a que tem linha com tamanho diferente do número de colunas e a de catálogo `erros`
    /// incompleto: exceção sem `status` inteiro ou `mensagens`, ou problema sem um campo que o motor lê.
    /// Exceção ou mensagem que falte no catálogo vira recusa 500 de base inválida no cálculo.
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
        tipar(&self.rodar(REGIME_GERAL, &operacao.escrever())?)
    }

    /// Calcula item a item, apontando os erros de cada um em vez de parar no primeiro.
    pub fn observar(&self, operacao: &Operacao) -> Result<Observacao, ErroDeCalculo> {
        tipar(&self.rodar(observabilidade::ROTA, &operacao.escrever())?)
    }

    /// Calcula CBS e IBS do pedágio por trecho.
    pub fn calcular_pedagio(&self, operacao: &OperacaoPedagio) -> Result<Pedagio, ErroDeCalculo> {
        tipar(&self.rodar(PEDAGIO, &operacao.escrever())?)
    }

    /// Calcula a base de cálculo; o tipo da entrada escolhe a rota oficial.
    pub fn calcular_base<E: EntradaDeBase>(&self, entrada: &E) -> Result<E::Saida, ErroDeCalculo> {
        selo::Tipada::de_valor(&self.rodar(E::ROTA, &entrada.corpo())?)
    }

    /// Calcula IBS e CBS do Simples Nacional.
    pub fn calcular_simples_nacional(
        &self,
        operacao: &OperacaoSimples,
        apuracao: Apuracao,
    ) -> Result<SimplesNacional, ErroDeCalculo> {
        let rota = match apuracao {
            Apuracao::Assistida => simples::ROTA.to_string(),
            Apuracao::NaoAssistida => format!("{}{}", simples::ROTA, simples::SUFIXO_NAO_ASSISTIDO),
        };
        tipar(&self.rodar(&rota, &operacao.escrever())?)
    }

    fn rodar(&self, rota: &str, raiz: &Json) -> Result<Json, ErroDeCalculo> {
        let base = self.base()?;
        (servico(rota)?.calcular)(&base, raiz)
    }

    /// Modo compatível: rota e corpo JSON do serviço oficial, com o mesmo status e corpo.
    pub fn executar(&self, rota: &str, corpo: &str) -> Resposta {
        let rota = &rota_completa(rota);
        let resultado = self.base().and_then(|base| {
            let servico = servico(rota)?;
            (servico.calcular)(&base, &(servico.ler)(corpo)?)
        });
        match resultado {
            Ok(valor) => Resposta { status: 200, corpo: valor.para_texto() },
            Err(erro) => Resposta { status: erro.status, corpo: erro.para_json(rota) },
        }
    }
}
