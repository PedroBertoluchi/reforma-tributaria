use crate::decimal::Decimal;
use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::{ErroDeJson, Json};

#[derive(Clone, Copy, PartialEq)]
pub(crate) enum TipoInteiro {
    Int,
    Integer,
    Long,
}

impl TipoInteiro {
    const fn classe(self) -> &'static str {
        match self {
            Self::Int => "int",
            Self::Integer => "java.lang.Integer",
            Self::Long => "java.lang.Long",
        }
    }
}

pub(crate) fn de_tipo(tipo: &str) -> ErroDeCalculo {
    ErroDeCalculo::leitura(format!("Cannot deserialize value of type `{tipo}`"))
}

pub(crate) fn convertido<'a, T>(
    objeto: &'a Json,
    nome: &str,
    converter: impl Fn(&'a Json) -> Resultado<Option<T>>,
) -> Resultado<Option<T>> {
    let Json::Obj(campos) = objeto else { return Ok(None) };
    let mut ultimo = None;
    for (_, valor) in campos.iter().filter(|(campo, _)| campo == nome) {
        ultimo = match valor {
            Json::Nulo => None,
            presente => converter(presente)?,
        };
    }
    Ok(ultimo)
}

fn como_texto(valor: &Json, nome: &str) -> Resultado<Option<String>> {
    match valor {
        Json::Texto(texto) | Json::Num(texto) => Ok(Some(texto.clone())),
        Json::Bool(logico) => Ok(Some(logico.to_string())),
        _ => Err(ErroDeCalculo::leitura(format!("Cannot deserialize value of type `java.lang.String` ({nome})"))),
    }
}

pub(crate) fn texto_de(objeto: &Json, nome: &str) -> Resultado<Option<String>> {
    convertido(objeto, nome, |valor| como_texto(valor, nome))
}

pub(crate) fn data_hora_de(objeto: &Json, nome: &str) -> Resultado<Option<String>> {
    convertido(objeto, nome, |valor| {
        let lido = como_texto(valor, nome)?;
        match lido.as_ref().filter(|texto| !data_hora(texto)) {
            Some(texto) => Err(ErroDeCalculo::leitura(format!(
                "Campo '{nome}' [{texto}] inválido. Formato esperado: 'yyyy-MM-dd'T'HH:mm:ssXXX'. \
                 Exemplo de valor: '2026-01-05T13:45:00-03:00 ou 2026-05-22T10:57:23Z'"
            ))),
            None => Ok(lido),
        }
    })
}

pub(crate) fn aparado(texto: &str) -> &str {
    texto.trim_matches(|caractere| caractere <= ' ')
}

pub(crate) fn so_espacos(texto: &str) -> bool {
    texto.chars().all(|caractere| {
        matches!(
            caractere,
            '\t'..='\r'
                | '\u{1c}'..=' '
                | '\u{1680}'
                | '\u{2000}'..='\u{2006}'
                | '\u{2008}'..='\u{200a}'
                | '\u{2028}'
                | '\u{2029}'
                | '\u{205f}'
                | '\u{3000}'
        )
    })
}

fn sem_valor(texto: &str) -> bool {
    matches!(aparado(texto), "" | "null")
}

pub(crate) fn decimal_de(objeto: &Json, nome: &str) -> Resultado<Option<Decimal>> {
    convertido(objeto, nome, |valor| {
        let texto = match valor {
            Json::Num(numero) => numero,
            Json::Texto(texto) if sem_valor(texto) => return Ok(None),
            Json::Texto(texto) => aparado(texto),
            _ => return Err(de_tipo("java.math.BigDecimal")),
        };
        Decimal::ler(texto).map(Some).ok_or_else(|| {
            ErroDeCalculo::leitura(format!(
                "Cannot deserialize value of type `java.math.BigDecimal` from String \"{}\": \
                 not a valid representation",
                texto.chars().take(80).collect::<String>()
            ))
        })
    })
}

pub(crate) fn converter_inteiro(valor: &Json, tipo: TipoInteiro) -> Resultado<i64> {
    let classe = tipo.classe();
    let invalido = |texto: &str| {
        ErroDeCalculo::leitura(format!(
            "Cannot deserialize value of type `{classe}` from String \"{texto}\": not a valid `{classe}` value"
        ))
    };
    let escrito = match valor {
        Json::Num(numero) => {
            let exato = Decimal::ler(numero).ok_or_else(|| invalido(numero))?.texto();
            exato.split('.').next().unwrap_or_default().to_string()
        }
        Json::Texto(texto) => {
            let limpo = aparado(texto);
            let digitos = limpo.strip_prefix(['+', '-']).unwrap_or(limpo);
            if digitos.is_empty() || !digitos.bytes().all(|byte| byte.is_ascii_digit()) {
                return Err(invalido(texto));
            }
            limpo.to_string()
        }
        _ => return Err(de_tipo(classe)),
    };
    let fora = || ErroDeCalculo::leitura(format!("Numeric value ({escrito}) out of range of `{classe}`"));
    let numero: i64 = escrito.parse().map_err(|_| fora())?;
    if tipo != TipoInteiro::Long && i32::try_from(numero).is_err() {
        return Err(fora());
    }
    Ok(numero)
}

pub(crate) fn inteiro_de(objeto: &Json, nome: &str, tipo: TipoInteiro) -> Resultado<Option<i64>> {
    convertido(objeto, nome, |valor| match valor {
        Json::Texto(texto) if sem_valor(texto) => Ok(None),
        presente => converter_inteiro(presente, tipo).map(Some),
    })
}

pub(crate) fn objeto_de<'a>(objeto: &'a Json, nome: &str, tipo: &str) -> Resultado<Option<&'a Json>> {
    convertido(objeto, nome, |valor| match valor {
        Json::Obj(_) => Ok(Some(valor)),
        _ => Err(de_tipo(tipo)),
    })
}

pub(crate) fn lista_de<'a>(objeto: &'a Json, nome: &str) -> Resultado<Option<&'a [Json]>> {
    convertido(objeto, nome, |valor| match valor {
        Json::Lista(itens) => Ok(Some(itens.as_slice())),
        _ => Err(de_tipo("java.util.ArrayList")),
    })
}

pub(crate) fn total_de(objeto: &Json, nome: &str) -> usize {
    let Json::Obj(campos) = objeto else { return 0 };
    campos
        .iter()
        .filter(|(campo, _)| campo == nome)
        .map(|(_, valor)| if let Json::Lista(itens) = valor { itens.len() } else { 0 })
        .fold(0, usize::saturating_add)
}

pub(crate) fn raiz(corpo: &str, tipo: &str, assinatura: &str) -> Resultado<Json> {
    raiz_com(corpo, tipo, assinatura, Json::ler)
}

pub(crate) fn raiz_com(
    corpo: &str,
    tipo: &str,
    assinatura: &str,
    ler: fn(&str) -> Result<Json, ErroDeJson>,
) -> Resultado<Json> {
    let ausente = || ErroDeCalculo::corpo_ausente(assinatura);
    if corpo.trim_start_matches('\u{feff}').trim().is_empty() {
        return Err(ausente());
    }
    match ler(corpo).map_err(ErroDeCalculo::leitura)? {
        objeto @ Json::Obj(_) => Ok(objeto),
        Json::Nulo => Err(ausente()),
        Json::Lista(_) => Err(ErroDeCalculo::leitura(format!(
            "Cannot deserialize value of type `{tipo}` from Array value (token `JsonToken.START_ARRAY`)"
        ))),
        Json::Texto(texto) => Err(ErroDeCalculo::leitura(format!(
            "Cannot construct instance of `{tipo}` (although at least one Creator exists): \
             no String-argument constructor/factory method to deserialize from String value ('{texto}')"
        ))),
        _ => Err(de_tipo(tipo)),
    }
}

pub(crate) fn data_valida(data: &str) -> bool {
    data.len() == 10 && data_hora(&format!("{data}T00:00:00Z"))
}

pub(crate) fn data_hora(valor: &str) -> bool {
    let formato = |modelo: &str, texto: &str| {
        modelo.len() == texto.len()
            && modelo
                .bytes()
                .zip(texto.bytes())
                .all(|(esperado, byte)| if esperado == b'd' { byte.is_ascii_digit() } else { esperado == byte })
    };
    let Some((principal, zona)) = valor.split_at_checked(19) else { return false };
    let zona_no_formato = zona == "Z" || formato("+dd:dd", zona) || formato("-dd:dd", zona);
    if !formato("dddd-dd-ddTdd:dd:dd", principal) || !zona_no_formato {
        return false;
    }
    let numero = |inicio: usize, tamanho: usize| {
        let trecho = valor.get(inicio..inicio.saturating_add(tamanho));
        trecho.and_then(|digitos| digitos.parse::<u32>().ok()).unwrap_or(u32::MAX)
    };
    let (ano, mes, dia) = (numero(0, 4), numero(5, 2), numero(8, 2));
    let bissexto = ano % 4 == 0 && (ano % 100 != 0 || ano % 400 == 0);
    let dias = match mes {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if bissexto => 29,
        2 => 28,
        _ => 0,
    };
    let zona_valida = zona == "Z"
        || (zona.get(1..).is_some_and(|fuso| fuso <= "18:00") && zona.get(4..).is_some_and(|minutos| minutos <= "59"));
    (1..=dias).contains(&dia) && numero(11, 2) < 24 && numero(14, 2) < 60 && numero(17, 2) < 60 && zona_valida
}
