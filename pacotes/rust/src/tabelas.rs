use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;

macro_rules! marcar {
    (vigente $linha:ident) => {
        impl Vigente for $linha {
            fn inicio(&self) -> &str {
                &self.inicio
            }

            fn fim(&self) -> Option<&str> {
                self.fim.as_deref()
            }
        }
    };
}

macro_rules! tabelas {
    (
        struct $conjunto:ident;
        $(
            $linha:ident $(: $marca:ident)? {
                $($campo:ident: $tipo:ty = $coluna:literal,)+
            }
            em $($tabela:ident = $nome:literal $([$renomeado:ident = $real:literal])? $(por $chave:ident)?),+;
        )+
    ) => {
        $(
            pub(crate) struct $linha {
                $(pub(crate) $campo: $tipo,)+
            }

            impl LinhaDeTabela for $linha {
                fn ler(cabecalho: &Cabecalho, linhas: &[&[Json]]) -> Resultado<Vec<Self>> {
                    $(let $campo = cabecalho.coluna::<$tipo>(stringify!($campo), $coluna)?;)+
                    linhas.iter().map(|valores| Ok(Self { $($campo: $campo.ler(valores)?,)+ })).collect()
                }
            }

            $(marcar!($marca $linha);)?
        )+

        pub(crate) struct $conjunto {
            $($(pub(crate) $tabela: Tabela<$linha>,)+)+
        }

        impl $conjunto {
            pub(super) fn ler(definicoes: &Definicoes) -> Resultado<Self> {
                Ok(Self {
                    $($(
                        $tabela: definicoes
                            .tabela::<$linha>(
                                $nome,
                                None $(.or(Some(super::leitura::ColunaRenomeada {
                                    campo: stringify!($renomeado),
                                    coluna: $real,
                                })))?,
                            )?
                            $(.indexada(|linha| &linha.$chave))?,
                    )+)+
                })
            }
        }
    };
}

mod erros;
mod leitura;
mod nucleo;
mod simples;

use erros::CatalogoDeErros;
use leitura::Definicoes;

pub(crate) use erros::preencher;
pub(crate) use leitura::{Tabela, Vigente};
pub(crate) use nucleo::*;
pub(crate) use simples::*;

pub(crate) struct Base {
    pub(crate) tabelas: Nucleo,
    erros: CatalogoDeErros,
}

impl TabelasDoSimples {
    pub(crate) fn carregar(raiz: &Json) -> Resultado<Self> {
        Self::ler(&Definicoes::ler(raiz)?)
    }
}

impl Base {
    pub(crate) fn carregar(nucleo: &str) -> Resultado<Self> {
        let raiz = Json::ler(nucleo).map_err(|_| ErroDeCalculo::base_invalida())?;
        let tabelas = Nucleo::ler(&Definicoes::ler(&raiz)?)?;
        let erros = CatalogoDeErros::ler(&raiz)?;
        Ok(Self { tabelas, erros })
    }
}
