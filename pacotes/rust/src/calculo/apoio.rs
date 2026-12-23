use super::*;

pub(super) fn zero() -> Decimal {
    Decimal::default()
}

pub(super) fn fracao(v: &Decimal) -> Decimal {
    v.mover(2)
}

pub(super) fn percentual(v: &Decimal) -> Decimal {
    v.mover(-2)
}

pub(super) fn fiscal(v: &Decimal) -> Decimal {
    v.com_escala(2)
}

pub(super) fn publicar(v: &Decimal) -> Decimal {
    fracao(&percentual(v).com_escala(4))
}

pub(super) fn vazio(v: Option<&str>) -> bool {
    v.is_none_or(|t| t.trim().is_empty())
}

pub(super) fn expressao(texto: &str, variaveis: &[(&str, &Decimal)]) -> R<Decimal> {
    let buscar = |nome: &str| {
        variaveis.iter().rev().find(|(n, _)| *n == nome).map(|(_, v)| (*v).clone()).or_else(|| {
            const CONHECIDAS: [&str; 20] = [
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
            ];
            (CONHECIDAS.contains(&nome) || nome == "tributoCalculado").then(zero)
        })
    };
    avaliar(texto, &buscar).ok_or_else(|| ErroDeCalculo::interno("Erro ao avaliar expressão"))
}
