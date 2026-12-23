use crate::decimal::Decimal;
use crate::erro::{ErroDeCalculo, Resultado};
use crate::expressao::avaliar;

const CONHECIDAS: [&str; 21] = [
    "quantidade",
    "baseCalculo",
    "aliquota",
    "aliquotaEfetiva",
    "baseCalculoInformada",
    "impostoSeletivoInformado",
    "impostoSeletivoCalculado",
    "percentualReducao",
    "pRedutorCompraGov",
    "aliquotaPadraoOuReferencia",
    "aliquotaReferencia",
    "aliquotaAdValorem",
    "aliquotaAdRem",
    "ajuste",
    "redutor",
    "aliquotaAdRemPrincipal",
    "aliquotaAdRemSecundaria",
    "variacaoPontoPercentual",
    "pBio",
    "percentualDiferimento",
    "tributoCalculado",
];

pub(super) struct Variaveis(Vec<(&'static str, Decimal)>);

impl<const N: usize> From<[(&'static str, Decimal); N]> for Variaveis {
    fn from(iniciais: [(&'static str, Decimal); N]) -> Self {
        Self(iniciais.into())
    }
}

impl Variaveis {
    pub(super) fn definir(&mut self, nome: &'static str, valor: Decimal) {
        self.0.push((nome, valor));
    }

    pub(super) fn avaliar(&self, formula: &str) -> Resultado<Decimal> {
        let buscar = |nome: &str| {
            let definida = self.0.iter().rev().find(|(definido, _)| *definido == nome).map(|(_, valor)| valor.clone());
            definida.or_else(|| CONHECIDAS.contains(&nome).then(Decimal::default))
        };
        avaliar(formula, &buscar).ok_or_else(|| ErroDeCalculo::interno("Erro ao avaliar expressão"))
    }
}
