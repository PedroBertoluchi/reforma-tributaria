use crate::decimal::Decimal;
use std::iter::Peekable;
use std::str::Chars;

const TAMANHO_MAXIMO: usize = 500;
const PROFUNDIDADE_MAXIMA: usize = 32;

pub fn avaliar(expressao: &str, variavel: &dyn Fn(&str) -> Option<Decimal>) -> Option<Decimal> {
    if expressao.len() > TAMANHO_MAXIMO {
        return None;
    }
    let mut a = Avaliador { texto: expressao.chars().peekable(), variavel };
    let valor = a.soma(0)?;
    a.olhar().is_none().then_some(valor)
}

struct Avaliador<'a> {
    texto: Peekable<Chars<'a>>,
    variavel: &'a dyn Fn(&str) -> Option<Decimal>,
}

impl Avaliador<'_> {
    fn olhar(&mut self) -> Option<char> {
        while self.texto.next_if(|c| c.is_whitespace()).is_some() {}
        self.texto.peek().copied()
    }

    fn soma(&mut self, nivel: usize) -> Option<Decimal> {
        let mut v = self.produto(nivel)?;
        while let Some(op @ ('+' | '-')) = self.olhar() {
            self.texto.next();
            let d = self.produto(nivel)?;
            v = if op == '+' { v.mais(&d) } else { v.menos(&d) };
        }
        Some(v)
    }

    fn produto(&mut self, nivel: usize) -> Option<Decimal> {
        let mut v = self.termo(nivel)?;
        while let Some(op @ ('*' | '/')) = self.olhar() {
            self.texto.next();
            let d = self.termo(nivel)?;
            v = if op == '*' { v.vezes(&d) } else { v.dividir(&d)? };
        }
        Some(v)
    }

    fn termo(&mut self, nivel: usize) -> Option<Decimal> {
        if nivel >= PROFUNDIDADE_MAXIMA {
            return None;
        }
        let proximo = nivel.saturating_add(1);
        match self.olhar()? {
            '-' => {
                self.texto.next();
                Some(Decimal::default().menos(&self.termo(proximo)?))
            }
            '(' => {
                self.texto.next();
                let v = self.soma(proximo)?;
                (self.olhar() == Some(')')).then(|| {
                    self.texto.next();
                    v
                })
            }
            c => {
                let mut palavra = String::new();
                while let Some(d) = self.texto.next_if(|d| d.is_ascii_alphanumeric() || *d == '.' || *d == '_') {
                    palavra.push(d);
                }
                if c.is_ascii_digit() { Decimal::ler(&palavra) } else { (self.variavel)(&palavra) }
            }
        }
    }
}
