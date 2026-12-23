use std::iter::Peekable;
use std::str::Chars;

const TAMANHO_MAXIMO: usize = 4 * 1024 * 1024;
const PROFUNDIDADE_MAXIMA: usize = 64;

/// Documento JSON que preserva a ordem dos campos e o texto dos números.
#[derive(Debug, Clone, PartialEq)]
pub enum Json {
    /// `null`.
    Nulo,
    /// `true` ou `false`.
    Bool(bool),
    /// Número, como escrito.
    Num(String),
    /// Texto.
    Texto(String),
    /// Lista.
    Lista(Vec<Json>),
    /// Objeto, na ordem dos campos.
    Obj(Vec<(String, Json)>),
}

impl Json {
    /// Cria um texto.
    pub fn texto(t: &str) -> Json {
        Json::Texto(t.into())
    }

    /// Campo de um objeto; `null` conta como ausente.
    pub fn campo(&self, nome: &str) -> Option<&Json> {
        match self {
            Json::Obj(campos) => campos.iter().rev().find(|(c, _)| c == nome).map(|(_, v)| v).filter(|v| **v != Json::Nulo),
            _ => None,
        }
    }

    /// Lê um documento, com limite de tamanho e de profundidade.
    pub fn ler(texto: &str) -> Result<Json, String> {
        if texto.len() > TAMANHO_MAXIMO {
            return Err("Corpo da requisição grande demais".into());
        }
        let mut leitor = Leitor(texto.strip_prefix('\u{feff}').unwrap_or(texto).chars().peekable());
        let valor = leitor.valor(0)?;
        leitor.espacos();
        match leitor.0.next() {
            None => Ok(valor),
            Some(_) => Err("Conteudo apos o documento".into()),
        }
    }

    pub(crate) fn ler_inicio(texto: &str) -> Result<Json, String> {
        if texto.len() > TAMANHO_MAXIMO {
            return Err("Corpo da requisição grande demais".into());
        }
        Leitor(texto.strip_prefix('\u{feff}').unwrap_or(texto).chars().peekable()).valor(0)
    }

    /// Escreve o documento sem espaços.
    pub fn para_texto(&self) -> String {
        let mut saida = String::new();
        self.escrever(&mut saida);
        saida
    }

    fn escrever(&self, s: &mut String) {
        match self {
            Json::Nulo => s.push_str("null"),
            Json::Bool(b) => s.push_str(if *b { "true" } else { "false" }),
            Json::Num(n) => s.push_str(n),
            Json::Texto(t) => escrever_texto(t, s),
            Json::Lista(itens) => {
                s.push('[');
                for (i, item) in itens.iter().enumerate() {
                    if i > 0 {
                        s.push(',');
                    }
                    item.escrever(s);
                }
                s.push(']');
            }
            Json::Obj(campos) => {
                s.push('{');
                for (i, (nome, valor)) in campos.iter().enumerate() {
                    if i > 0 {
                        s.push(',');
                    }
                    escrever_texto(nome, s);
                    s.push(':');
                    valor.escrever(s);
                }
                s.push('}');
            }
        }
    }
}

fn escrever_texto(t: &str, s: &mut String) {
    s.push('"');
    for c in t.chars() {
        match c {
            '"' => s.push_str("\\\""),
            '\\' => s.push_str("\\\\"),
            '\n' => s.push_str("\\n"),
            '\r' => s.push_str("\\r"),
            '\t' => s.push_str("\\t"),
            c if (c as u32) < 32 => s.push_str(&format!("\\u{:04x}", c as u32)),
            c => s.push(c),
        }
    }
    s.push('"');
}

struct Leitor<'a>(Peekable<Chars<'a>>);

const FIM: &str = "Unexpected end-of-input";

impl Leitor<'_> {
    fn espacos(&mut self) {
        while self.0.next_if(|c| matches!(c, ' ' | '\t' | '\r' | '\n')).is_some() {}
    }

    fn valor(&mut self, nivel: usize) -> Result<Json, String> {
        if nivel > PROFUNDIDADE_MAXIMA {
            return Err("Profundidade acima do limite".into());
        }
        self.espacos();
        match self.0.peek().copied() {
            None => Err(FIM.into()),
            Some('{') => {
                self.0.next();
                let mut campos = Vec::new();
                loop {
                    self.espacos();
                    if campos.is_empty() && self.0.next_if_eq(&'}').is_some() {
                        return Ok(Json::Obj(campos));
                    }
                    if self.0.next_if_eq(&'"').is_none() {
                        return Err(format!("{FIM} within/between Object entries"));
                    }
                    let nome = self.cadeia()?;
                    self.espacos();
                    if self.0.next() != Some(':') {
                        return Err("Esperado ':'".into());
                    }
                    self.espacos();
                    if self.0.peek().is_none() {
                        return Err(format!("{FIM} within/between Object entries"));
                    }
                    let valor = self.valor(nivel.saturating_add(1))?;
                    campos.push((nome, valor));
                    self.espacos();
                    match self.0.next() {
                        Some(',') => {}
                        Some('}') => return Ok(Json::Obj(campos)),
                        _ => return Err(format!("{FIM} within/between Object entries")),
                    }
                }
            }
            Some('[') => {
                self.0.next();
                let mut itens = Vec::new();
                self.espacos();
                if self.0.next_if_eq(&']').is_some() {
                    return Ok(Json::Lista(itens));
                }
                loop {
                    self.espacos();
                    if self.0.peek().is_none() {
                        return Err(format!("{FIM} within/between Array entries"));
                    }
                    itens.push(self.valor(nivel.saturating_add(1))?);
                    self.espacos();
                    match self.0.next() {
                        Some(',') => {}
                        Some(']') => return Ok(Json::Lista(itens)),
                        _ => return Err(format!("{FIM} within/between Array entries")),
                    }
                }
            }
            Some('"') => {
                self.0.next();
                self.cadeia().map(Json::Texto)
            }
            Some(_) => {
                let mut palavra = String::new();
                while let Some(c) = self.0.next_if(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '+' | '.')) {
                    palavra.push(c);
                }
                match palavra.as_str() {
                    "null" => Ok(Json::Nulo),
                    "true" => Ok(Json::Bool(true)),
                    "false" => Ok(Json::Bool(false)),
                    p if numero_escrito(p) => Ok(Json::Num(palavra)),
                    "" => Err("Valor invalido".into()),
                    p => Err(format!(
                        "Unrecognized token '{p}': was expecting (JSON String, Number, Array, Object or token 'null', 'true' or 'false')"
                    )),
                }
            }
        }
    }

    fn cadeia(&mut self) -> Result<String, String> {
        let mut s = String::new();
        loop {
            match self.0.next().ok_or(FIM)? {
                '"' => return Ok(s),
                '\\' => match self.0.next().ok_or(FIM)? {
                    'n' => s.push('\n'),
                    't' => s.push('\t'),
                    'r' => s.push('\r'),
                    'b' => s.push('\u{8}'),
                    'f' => s.push('\u{c}'),
                    c @ ('"' | '\\' | '/') => s.push(c),
                    'u' => {
                        let mut codigo = self.hexa()?;
                        if (0xd800..0xdc00).contains(&codigo) && self.0.next() == Some('\\') && self.0.next() == Some('u') {
                            let baixo = self.hexa()?;
                            codigo = 0x10000_u32
                                .saturating_add(codigo.saturating_sub(0xd800) << 10)
                                .saturating_add(baixo.saturating_sub(0xdc00));
                        }
                        s.push(char::from_u32(codigo).unwrap_or('\u{fffd}'));
                    }
                    _ => return Err("Escape invalido".into()),
                },
                c if c < ' ' => return Err("Caractere de controle dentro de texto".into()),
                c => s.push(c),
            }
        }
    }

    fn hexa(&mut self) -> Result<u32, String> {
        let mut n = 0_u32;
        for _ in 0..4 {
            let d = self.0.next().and_then(|c| c.to_digit(16)).ok_or("Escape invalido")?;
            n = n.saturating_mul(16).saturating_add(d);
        }
        Ok(n)
    }
}

fn numero_escrito(palavra: &str) -> bool {
    let digitos = |t: &str| !t.is_empty() && t.bytes().all(|b| b.is_ascii_digit());
    let sem_sinal = palavra.strip_prefix('-').unwrap_or(palavra);
    let (mantissa, expoente) = sem_sinal.split_once(['e', 'E']).map_or((sem_sinal, None), |(m, e)| (m, Some(e)));
    let (inteiro, fracao) = mantissa.split_once('.').map_or((mantissa, None), |(i, f)| (i, Some(f)));
    digitos(inteiro)
        && (inteiro == "0" || !inteiro.starts_with('0'))
        && fracao.is_none_or(digitos)
        && expoente.is_none_or(|e| digitos(e.strip_prefix(['+', '-']).unwrap_or(e)))
}
