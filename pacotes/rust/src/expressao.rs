use crate::decimal::Decimal;
use std::iter::Peekable;
use std::str::Chars;

const TAMANHO_MAXIMO: usize = 500;
const PROFUNDIDADE_MAXIMA: usize = 32;

pub(crate) fn avaliar(expressao: &str, variavel: &dyn Fn(&str) -> Option<Decimal>) -> Option<Decimal> {
    if expressao.len() > TAMANHO_MAXIMO {
        return None;
    }
    let mut avaliador = Avaliador { texto: expressao.chars().peekable(), variavel };
    let valor = avaliador.soma(0)?;
    avaliador.olhar().is_none().then_some(valor)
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
        let mut total = self.produto(nivel)?;
        while let Some(operador @ ('+' | '-')) = self.olhar() {
            self.texto.next();
            let parcela = self.produto(nivel)?;
            total = if operador == '+' { total.mais(&parcela) } else { total.menos(&parcela) };
        }
        Some(total)
    }

    fn produto(&mut self, nivel: usize) -> Option<Decimal> {
        let mut total = self.termo(nivel)?;
        while let Some(operador @ ('*' | '/')) = self.olhar() {
            self.texto.next();
            let fator = self.termo(nivel)?;
            total = if operador == '*' { total.vezes(&fator) } else { total.dividir(&fator)? };
        }
        Some(total)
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
                let entre_parenteses = self.soma(proximo)?;
                (self.olhar() == Some(')')).then(|| {
                    self.texto.next();
                    entre_parenteses
                })
            }
            inicial => {
                let mut palavra = String::new();
                while let Some(lido) = self.texto.next_if(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_')) {
                    palavra.push(lido);
                }
                if inicial.is_ascii_digit() { Decimal::ler(&palavra) } else { (self.variavel)(&palavra) }
            }
        }
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    fn valor(e: &str) -> Option<String> {
        avaliar(e, &|nome| (nome == "base").then(|| Decimal::inteiro(100))).map(|v| v.texto())
    }

    #[test]
    fn contas_validas() {
        assert_eq!(valor("base * (2 + 3)").as_deref(), Some("500"));
        assert_eq!(valor("-base + 1").as_deref(), Some("-99"));
    }

    #[test]
    fn texto_malicioso() {
        for e in [
            "",
            "1;rm",
            "system(1)",
            "1 1",
            "1+",
            "(1",
            "1)",
            "1/0",
            "outra*2",
            "__proto__",
            "1e999999999",
            "\u{0}",
            "é+1",
        ] {
            assert_eq!(valor(e), None, "{e:?}");
        }
        assert_eq!(valor(&"1+".repeat(100_000)), None);
    }

    #[test]
    fn aninhamento() {
        let parenteses = |n: usize| format!("{}1{}", "(".repeat(n), ")".repeat(n));
        assert_eq!(valor(&parenteses(31)).as_deref(), Some("1"));
        assert_eq!(valor(&parenteses(32)), None);
        assert_eq!(valor(&parenteses(100_000)), None);
        assert_eq!(valor(&format!("{}1", "-".repeat(499))), None);
    }
}
