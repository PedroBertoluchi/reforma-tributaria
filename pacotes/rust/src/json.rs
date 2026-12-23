use std::iter::Peekable;
use std::str::Chars;

const TAMANHO_MAXIMO: usize = 4 * 1024 * 1024;
const PROFUNDIDADE_MAXIMA: usize = 64;

/// Documento que [`Json::ler`] recusa.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ErroDeJson(String);

impl ErroDeJson {
    fn novo(mensagem: &str) -> Self {
        Self(mensagem.into())
    }
}

impl std::fmt::Display for ErroDeJson {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for ErroDeJson {}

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
    pub fn texto(texto: &str) -> Json {
        Json::Texto(texto.into())
    }

    /// Campo de um objeto; `null` conta como ausente.
    pub fn campo(&self, nome: &str) -> Option<&Json> {
        self.ultimo_campo(&[nome])
    }

    pub(crate) fn ultimo_campo(&self, nomes: &[&str]) -> Option<&Json> {
        self.ultimo_campo_ou_nulo(nomes).filter(|valor| **valor != Json::Nulo)
    }

    pub(crate) fn ultimo_campo_ou_nulo(&self, nomes: &[&str]) -> Option<&Json> {
        match self {
            Json::Obj(campos) => {
                let ultimo = campos.iter().rev().find(|(campo, _)| nomes.contains(&campo.as_str()));
                ultimo.map(|(_, valor)| valor)
            }
            _ => None,
        }
    }

    pub(crate) fn campo_texto(&self, nome: &str) -> Option<&str> {
        match self.campo(nome) {
            Some(Json::Texto(texto)) => Some(texto),
            _ => None,
        }
    }

    /// Lê um documento, com limite de tamanho e de profundidade.
    pub fn ler(texto: &str) -> Result<Json, ErroDeJson> {
        Self::documento(Leitor::abrir(texto)?)
    }

    pub(crate) fn ler_sem_teto_de_tamanho(texto: &str) -> Result<Json, ErroDeJson> {
        Self::documento(Leitor::novo(texto))
    }

    fn documento(mut leitor: Leitor) -> Result<Json, ErroDeJson> {
        let valor = leitor.valor(0)?;
        leitor.espacos();
        match leitor.0.next() {
            None => Ok(valor),
            Some(_) => Err(ErroDeJson::novo("Conteúdo após o documento")),
        }
    }

    pub(crate) fn ler_inicio(texto: &str) -> Result<Json, ErroDeJson> {
        Leitor::abrir(texto)?.valor(0)
    }

    /// Escreve o documento sem espaços.
    pub fn para_texto(&self) -> String {
        let mut saida = String::new();
        self.escrever(&mut saida);
        saida
    }

    fn escrever(&self, saida: &mut String) {
        match self {
            Json::Nulo => saida.push_str("null"),
            Json::Bool(logico) => saida.push_str(if *logico { "true" } else { "false" }),
            Json::Num(numero) => saida.push_str(numero),
            Json::Texto(texto) => escrever_texto(texto, saida),
            Json::Lista(itens) => {
                saida.push('[');
                for (posicao, item) in itens.iter().enumerate() {
                    if posicao > 0 {
                        saida.push(',');
                    }
                    item.escrever(saida);
                }
                saida.push(']');
            }
            Json::Obj(campos) => {
                saida.push('{');
                for (posicao, (nome, valor)) in campos.iter().enumerate() {
                    if posicao > 0 {
                        saida.push(',');
                    }
                    escrever_texto(nome, saida);
                    saida.push(':');
                    valor.escrever(saida);
                }
                saida.push('}');
            }
        }
    }
}

fn escrever_texto(texto: &str, saida: &mut String) {
    saida.push('"');
    for caractere in texto.chars() {
        match caractere {
            '"' => saida.push_str("\\\""),
            '\\' => saida.push_str("\\\\"),
            '\n' => saida.push_str("\\n"),
            '\r' => saida.push_str("\\r"),
            '\t' => saida.push_str("\\t"),
            controle if (controle as u32) < 32 => saida.push_str(&format!("\\u{:04x}", controle as u32)),
            comum => saida.push(comum),
        }
    }
    saida.push('"');
}

struct Leitor<'a>(Peekable<Chars<'a>>);

const FIM: &str = "Unexpected end-of-input";
const FIM_NO_OBJETO: &str = "Unexpected end-of-input within/between Object entries";
const FIM_NA_LISTA: &str = "Unexpected end-of-input within/between Array entries";

impl<'a> Leitor<'a> {
    fn abrir(texto: &'a str) -> Result<Self, ErroDeJson> {
        if texto.len() > TAMANHO_MAXIMO {
            return Err(ErroDeJson::novo("Corpo da requisição grande demais"));
        }
        Ok(Self::novo(texto))
    }

    fn novo(texto: &'a str) -> Self {
        Self(texto.strip_prefix('\u{feff}').unwrap_or(texto).chars().peekable())
    }

    fn espacos(&mut self) {
        while self.0.next_if(|c| matches!(c, ' ' | '\t' | '\r' | '\n')).is_some() {}
    }

    fn valor(&mut self, nivel: usize) -> Result<Json, ErroDeJson> {
        if nivel > PROFUNDIDADE_MAXIMA {
            return Err(ErroDeJson::novo("Profundidade acima do limite"));
        }
        self.espacos();
        match self.0.peek().copied() {
            None => Err(ErroDeJson::novo(FIM)),
            Some('{') => {
                self.0.next();
                self.objeto(nivel)
            }
            Some('[') => {
                self.0.next();
                self.lista(nivel)
            }
            Some('"') => {
                self.0.next();
                self.cadeia().map(Json::Texto)
            }
            Some(_) => self.literal(),
        }
    }

    fn objeto(&mut self, nivel: usize) -> Result<Json, ErroDeJson> {
        let mut campos = Vec::new();
        loop {
            self.espacos();
            if campos.is_empty() && self.0.next_if_eq(&'}').is_some() {
                return Ok(Json::Obj(campos));
            }
            if self.0.next_if_eq(&'"').is_none() {
                return Err(ErroDeJson::novo(FIM_NO_OBJETO));
            }
            let nome = self.cadeia()?;
            self.espacos();
            if self.0.next() != Some(':') {
                return Err(ErroDeJson::novo("Esperado ':'"));
            }
            self.espacos();
            if self.0.peek().is_none() {
                return Err(ErroDeJson::novo(FIM_NO_OBJETO));
            }
            let valor = self.valor(nivel.saturating_add(1))?;
            campos.push((nome, valor));
            self.espacos();
            match self.0.next() {
                Some(',') => {}
                Some('}') => return Ok(Json::Obj(campos)),
                _ => return Err(ErroDeJson::novo(FIM_NO_OBJETO)),
            }
        }
    }

    fn lista(&mut self, nivel: usize) -> Result<Json, ErroDeJson> {
        let mut itens = Vec::new();
        self.espacos();
        if self.0.next_if_eq(&']').is_some() {
            return Ok(Json::Lista(itens));
        }
        loop {
            self.espacos();
            if self.0.peek().is_none() {
                return Err(ErroDeJson::novo(FIM_NA_LISTA));
            }
            itens.push(self.valor(nivel.saturating_add(1))?);
            self.espacos();
            match self.0.next() {
                Some(',') => {}
                Some(']') => return Ok(Json::Lista(itens)),
                _ => return Err(ErroDeJson::novo(FIM_NA_LISTA)),
            }
        }
    }

    fn literal(&mut self) -> Result<Json, ErroDeJson> {
        let mut palavra = String::new();
        while let Some(caractere) = self.0.next_if(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '+' | '.')) {
            palavra.push(caractere);
        }
        match palavra.as_str() {
            "null" => Ok(Json::Nulo),
            "true" => Ok(Json::Bool(true)),
            "false" => Ok(Json::Bool(false)),
            escrito if numero_escrito(escrito) => Ok(Json::Num(palavra)),
            "" => Err(ErroDeJson::novo("Valor inválido")),
            escrito => Err(ErroDeJson(format!(
                "Unrecognized token '{escrito}': was expecting \
                 (JSON String, Number, Array, Object or token 'null', 'true' or 'false')"
            ))),
        }
    }

    fn cadeia(&mut self) -> Result<String, ErroDeJson> {
        let mut lido = String::new();
        loop {
            match self.0.next().ok_or_else(|| ErroDeJson::novo(FIM))? {
                '"' => return Ok(lido),
                '\\' => match self.0.next().ok_or_else(|| ErroDeJson::novo(FIM))? {
                    'n' => lido.push('\n'),
                    't' => lido.push('\t'),
                    'r' => lido.push('\r'),
                    'b' => lido.push('\u{8}'),
                    'f' => lido.push('\u{c}'),
                    literal @ ('"' | '\\' | '/') => lido.push(literal),
                    'u' => lido.push(self.unicode()?),
                    _ => return Err(ErroDeJson::novo("Escape inválido")),
                },
                controle if controle < ' ' => return Err(ErroDeJson::novo("Caractere de controle dentro de texto")),
                comum => lido.push(comum),
            }
        }
    }

    fn unicode(&mut self) -> Result<char, ErroDeJson> {
        let mut codigo = self.hexa()?;
        let mut adiante = Leitor(self.0.clone());
        if (0xd800..0xdc00).contains(&codigo)
            && adiante.0.next() == Some('\\')
            && adiante.0.next() == Some('u')
            && let Ok(baixo @ 0xdc00..0xe000) = adiante.hexa()
        {
            codigo = 0x10000_u32
                .saturating_add(codigo.saturating_sub(0xd800) << 10)
                .saturating_add(baixo.saturating_sub(0xdc00));
            *self = adiante;
        }
        Ok(char::from_u32(codigo).unwrap_or('\u{fffd}'))
    }

    fn hexa(&mut self) -> Result<u32, ErroDeJson> {
        let mut codigo = 0_u32;
        for _ in 0..4 {
            let digito =
                self.0.next().and_then(|c| c.to_digit(16)).ok_or_else(|| ErroDeJson::novo("Escape inválido"))?;
            codigo = codigo.saturating_mul(16).saturating_add(digito);
        }
        Ok(codigo)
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
