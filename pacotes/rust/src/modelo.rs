use crate::decimal::Decimal;
use crate::erro::ErroDeCalculo;
use crate::json::Json;
use crate::pedagio::numero;

pub(crate) trait Valor: Sized {
    fn ler(v: &Json) -> Option<Self>;
    fn escrever(&self) -> Json;
}

pub(crate) trait Membro: Sized {
    fn ler(v: Option<&Json>) -> Option<Self>;
    fn escrever(&self, nulo: bool) -> Option<Json>;
}

impl<T: Valor> Membro for Option<T> {
    fn ler(v: Option<&Json>) -> Option<Self> {
        v.map_or(Some(None), |v| T::ler(v).map(Some))
    }

    fn escrever(&self, nulo: bool) -> Option<Json> {
        self.as_ref().map(Valor::escrever).or_else(|| nulo.then_some(Json::Nulo))
    }
}

impl<T: Valor> Valor for Vec<T> {
    fn ler(v: &Json) -> Option<Self> {
        match v {
            Json::Lista(l) => l.iter().map(T::ler).collect(),
            _ => None,
        }
    }

    fn escrever(&self) -> Json {
        Json::Lista(self.iter().map(Valor::escrever).collect())
    }
}

impl<T: Valor> Membro for Vec<T> {
    fn ler(v: Option<&Json>) -> Option<Self> {
        v.map_or_else(|| Some(Vec::new()), Valor::ler)
    }

    fn escrever(&self, _nulo: bool) -> Option<Json> {
        Some(Valor::escrever(self))
    }
}

macro_rules! obrigatorio {
    ($tipo:ty) => {
        impl crate::modelo::Membro for $tipo {
            fn ler(v: Option<&crate::json::Json>) -> Option<Self> {
                v.and_then(<Self as crate::modelo::Valor>::ler)
            }

            fn escrever(&self, _nulo: bool) -> Option<crate::json::Json> {
                Some(crate::modelo::Valor::escrever(self))
            }
        }
    };
}
pub(crate) use obrigatorio;

impl Valor for String {
    fn ler(v: &Json) -> Option<Self> {
        match v {
            Json::Texto(t) | Json::Num(t) => Some(t.clone()),
            Json::Bool(b) => Some(b.to_string()),
            _ => None,
        }
    }

    fn escrever(&self) -> Json {
        Json::texto(self)
    }
}

impl Valor for Decimal {
    fn ler(v: &Json) -> Option<Self> {
        match v {
            Json::Texto(t) | Json::Num(t) => Decimal::ler(t),
            _ => None,
        }
    }

    fn escrever(&self) -> Json {
        numero(self)
    }
}

impl Valor for i64 {
    fn ler(v: &Json) -> Option<Self> {
        match v {
            Json::Texto(t) | Json::Num(t) => t.parse().ok(),
            _ => None,
        }
    }

    fn escrever(&self) -> Json {
        Json::Num(self.to_string())
    }
}

impl Valor for bool {
    fn ler(v: &Json) -> Option<Self> {
        match v {
            Json::Bool(b) => Some(*b),
            Json::Texto(t) => t.parse().ok(),
            _ => None,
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

pub(crate) fn invalido() -> ErroDeCalculo {
    ErroDeCalculo::leitura("Documento fora do formato esperado".into())
}

pub(crate) fn ler_texto<T: Valor>(texto: &str) -> Result<T, ErroDeCalculo> {
    let raiz = Json::ler(texto).map_err(ErroDeCalculo::leitura)?;
    T::ler(&raiz).ok_or_else(invalido)
}

pub(crate) fn marcado(marcas: &[&str]) -> bool {
    !marcas.is_empty()
}

macro_rules! estrutura {
    ($(#[$meta:meta])* $nome:ident { $($campo:ident $chave:literal $($nulo:ident)? : $tipo:ty),+ $(,)? }) => {
        $(#[$meta])*
        #[derive(Debug, Clone, Default, PartialEq)]
        pub struct $nome {
            $(
                #[doc = concat!("Campo `", $chave, "` do JSON oficial.")]
                pub $campo: $tipo,
            )+
        }

        impl $nome {
            /// Lê o JSON oficial; campos desconhecidos são ignorados.
            pub fn de_json(texto: &str) -> Result<Self, crate::erro::ErroDeCalculo> {
                crate::modelo::ler_texto(texto)
            }

            /// Escreve o JSON oficial, com os campos na ordem do motor.
            pub fn para_json(&self) -> String {
                crate::modelo::Valor::escrever(self).para_texto()
            }
        }

        impl crate::modelo::Valor for $nome {
            fn ler(v: &crate::json::Json) -> Option<Self> {
                matches!(v, crate::json::Json::Obj(_)).then_some(())?;
                Some(Self { $($campo: crate::modelo::Membro::ler(v.campo($chave))?,)+ })
            }

            fn escrever(&self) -> crate::json::Json {
                let mut campos = Vec::new();
                $(campos.extend(
                    crate::modelo::Membro::escrever(&self.$campo, crate::modelo::marcado(&[$(stringify!($nulo))?]))
                        .map(|v| ($chave.to_string(), v)),
                );)+
                crate::json::Json::Obj(campos)
            }
        }

        crate::modelo::obrigatorio!($nome);
    };
}
pub(crate) use estrutura;
