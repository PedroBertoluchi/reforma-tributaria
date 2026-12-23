use crate::decimal::Decimal;

pub(super) fn de_percentual(percentual: &Decimal) -> Decimal {
    percentual.mover(2)
}

pub(super) fn para_percentual(fracao: &Decimal) -> Decimal {
    fracao.mover(-2)
}

pub(super) fn em_centavos(valor: &Decimal) -> Decimal {
    valor.com_escala(2)
}

pub(super) fn arredondar_aliquota(fracao: &Decimal) -> Decimal {
    de_percentual(&para_percentual(fracao).com_escala(4))
}

pub(super) fn sem_negativo(valor: Decimal) -> Decimal {
    if valor < Decimal::default() { Decimal::default() } else { valor }
}
