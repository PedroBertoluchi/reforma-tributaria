use crate::decimal::Decimal;
use crate::erro::ErroDeCalculo;
use crate::json::{ErroDeJson, Json};
use crate::saida::numero;

pub(crate) struct ForaDoFormato {
    campo: String,
}

impl ForaDoFormato {
    pub(crate) fn aqui() -> Self {
        Self { campo: String::new() }
    }

    pub(crate) fn dentro_de(self, nome: &str) -> Self {
        let separador = if self.campo.is_empty() || self.campo.starts_with('[') { "" } else { "." };
        Self { campo: format!("{nome}{separador}{}", self.campo) }
    }
}

pub(crate) trait Serializavel: Sized {
    fn ler(valor: &Json) -> Result<Self, ForaDoFormato>;
    fn escrever(&self) -> Json;
}

pub(crate) trait Membro: Sized {
    fn ler(valor: Option<&Json>) -> Result<Self, ForaDoFormato>;
    fn escrever(&self, nulo: bool) -> Option<Json>;
}

impl<T: Serializavel> Membro for Option<T> {
    fn ler(valor: Option<&Json>) -> Result<Self, ForaDoFormato> {
        valor.map_or(Ok(None), |presente| T::ler(presente).map(Some))
    }

    fn escrever(&self, nulo: bool) -> Option<Json> {
        self.as_ref().map(Serializavel::escrever).or_else(|| nulo.then_some(Json::Nulo))
    }
}

impl<T: Serializavel> Serializavel for Vec<T> {
    fn ler(valor: &Json) -> Result<Self, ForaDoFormato> {
        let Json::Lista(itens) = valor else { return Err(ForaDoFormato::aqui()) };
        let ler_item = |(posicao, item)| T::ler(item).map_err(|erro| erro.dentro_de(&format!("[{posicao}]")));
        itens.iter().enumerate().map(ler_item).collect()
    }

    fn escrever(&self) -> Json {
        Json::Lista(self.iter().map(Serializavel::escrever).collect())
    }
}

impl<T: Serializavel> Membro for Vec<T> {
    fn ler(valor: Option<&Json>) -> Result<Self, ForaDoFormato> {
        valor.map_or_else(|| Ok(Vec::new()), Serializavel::ler)
    }

    fn escrever(&self, _nulo: bool) -> Option<Json> {
        Some(Serializavel::escrever(self))
    }
}

macro_rules! obrigatorio {
    ($tipo:ty) => {
        impl crate::serializacao::Membro for $tipo {
            fn ler(valor: Option<&crate::json::Json>) -> Result<Self, crate::serializacao::ForaDoFormato> {
                let presente = valor.ok_or_else(crate::serializacao::ForaDoFormato::aqui)?;
                <Self as crate::serializacao::Serializavel>::ler(presente)
            }

            fn escrever(&self, _nulo: bool) -> Option<crate::json::Json> {
                Some(crate::serializacao::Serializavel::escrever(self))
            }
        }
    };
}
pub(crate) use obrigatorio;

impl Serializavel for String {
    fn ler(valor: &Json) -> Result<Self, ForaDoFormato> {
        match valor {
            Json::Texto(texto) | Json::Num(texto) => Ok(texto.clone()),
            Json::Bool(logico) => Ok(logico.to_string()),
            _ => Err(ForaDoFormato::aqui()),
        }
    }

    fn escrever(&self) -> Json {
        Json::texto(self)
    }
}

impl Serializavel for Decimal {
    fn ler(valor: &Json) -> Result<Self, ForaDoFormato> {
        match valor {
            Json::Texto(texto) | Json::Num(texto) => Decimal::ler(texto).ok_or_else(ForaDoFormato::aqui),
            _ => Err(ForaDoFormato::aqui()),
        }
    }

    fn escrever(&self) -> Json {
        numero(self)
    }
}

impl Serializavel for i64 {
    fn ler(valor: &Json) -> Result<Self, ForaDoFormato> {
        match valor {
            Json::Texto(texto) | Json::Num(texto) => texto.parse().map_err(|_| ForaDoFormato::aqui()),
            _ => Err(ForaDoFormato::aqui()),
        }
    }

    fn escrever(&self) -> Json {
        Json::Num(self.to_string())
    }
}

impl Serializavel for bool {
    fn ler(valor: &Json) -> Result<Self, ForaDoFormato> {
        match valor {
            Json::Bool(logico) => Ok(*logico),
            Json::Texto(texto) => texto.parse().map_err(|_| ForaDoFormato::aqui()),
            _ => Err(ForaDoFormato::aqui()),
        }
    }

    fn escrever(&self) -> Json {
        Json::Bool(*self)
    }
}

obrigatorio!(String);
obrigatorio!(Decimal);
obrigatorio!(i64);
obrigatorio!(bool);

fn invalido(erro: ForaDoFormato) -> ErroDeCalculo {
    let onde = if erro.campo.is_empty() { String::new() } else { format!(" no campo {}", erro.campo) };
    ErroDeCalculo::leitura(format!("Documento fora do formato esperado{onde}"))
}

pub(crate) type LeitorDeTexto = fn(&str) -> Result<Json, ErroDeJson>;

pub(crate) fn ler_texto<T: Serializavel>(texto: &str, leitor: LeitorDeTexto) -> Result<T, ErroDeCalculo> {
    let raiz = leitor(texto).map_err(ErroDeCalculo::leitura)?;
    T::ler(&raiz).map_err(invalido)
}

macro_rules! aceita_nulo {
    () => {
        false
    };
    (nulo) => {
        true
    };
}
pub(crate) use aceita_nulo;

macro_rules! estrutura {
    (@leitor $leitor:path, $(#[$doc:meta])+; $(#[$meta:meta])* $nome:ident {
        $($(#[$do_campo:meta])+ $campo:ident $chave:literal $(| $apelido:literal)? $($nulo:ident)? : $tipo:ty),+ $(,)?
    }) => {
        $(#[$meta])*
        #[derive(Debug, Clone, Default, PartialEq)]
        pub struct $nome {
            $(
                $(#[$do_campo])+
                pub $campo: $tipo,
            )+
        }

        impl $nome {
            $(#[$doc])+
            pub fn de_json(texto: &str) -> Result<Self, crate::erro::ErroDeCalculo> {
                crate::serializacao::ler_texto(texto, $leitor)
            }

            /// Escreve o JSON oficial, com os campos na ordem do motor.
            pub fn para_json(&self) -> String {
                crate::serializacao::Serializavel::escrever(self).para_texto()
            }
        }

        impl crate::serializacao::Serializavel for $nome {
            fn ler(valor: &crate::json::Json) -> Result<Self, crate::serializacao::ForaDoFormato> {
                if !matches!(valor, crate::json::Json::Obj(_)) {
                    return Err(crate::serializacao::ForaDoFormato::aqui());
                }
                Ok(Self {
                    $($campo: crate::serializacao::Membro::ler(valor.ultimo_campo(&[$chave $(, $apelido)?]))
                        .map_err(|erro| erro.dentro_de($chave))?,)+
                })
            }

            fn escrever(&self) -> crate::json::Json {
                let mut campos = Vec::new();
                $(campos.extend(
                    crate::serializacao::Membro::escrever(&self.$campo, crate::serializacao::aceita_nulo!($($nulo)?))
                        .map(|escrito| ($chave.to_string(), escrito)),
                );)+
                crate::json::Json::Obj(campos)
            }
        }

        crate::serializacao::obrigatorio!($nome);
    };
    ($(#[$meta:meta])* $nome:ident {
        $($(#[$do_campo:meta])+ $campo:ident $chave:literal $(| $apelido:literal)? $($nulo:ident)? : $tipo:ty),+ $(,)?
    }) => {
        crate::serializacao::estrutura! {
            @leitor crate::json::Json::ler,
            #[doc = " Lê o JSON oficial; campos desconhecidos são ignorados."]
            #[doc = ""]
            #[doc = " Não faz as conversões de [`Calculadora::executar`](crate::Calculadora::executar): número com"]
            #[doc = " espaços, `\"\"` em campo numérico ou fração em campo inteiro são recusados com o nome do campo."];
            $(#[$meta])*
            $nome { $($(#[$do_campo])+ $campo $chave $(| $apelido)? $($nulo)? : $tipo),+ }
        }
    };
}
pub(crate) use estrutura;

macro_rules! estrutura_de_saida {
    ($(#[$meta:meta])* $nome:ident {
        $($(#[$do_campo:meta])+ $campo:ident $chave:literal $($nulo:ident)? : $tipo:ty),+ $(,)?
    }) => {
        crate::serializacao::estrutura! {
            @leitor crate::json::Json::ler_sem_teto_de_tamanho,
            #[doc = " Lê o JSON de resposta, sem teto de tamanho; campos desconhecidos são ignorados."];
            $(#[$meta])*
            $nome { $($(#[$do_campo])+ $campo $chave $($nulo)? : $tipo),+ }
        }
    };
}
pub(crate) use estrutura_de_saida;
