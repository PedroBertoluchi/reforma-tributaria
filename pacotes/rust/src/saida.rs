use crate::decimal::Decimal;
use crate::json::Json;

pub(crate) mod tipadas;

pub(crate) fn moeda(valor: &Decimal) -> Json {
    Json::Texto(valor.com_escala(2).texto())
}

pub(crate) fn aliquota(valor: &Decimal) -> Json {
    Json::Texto(texto_da_aliquota(valor))
}

pub(crate) fn texto_da_aliquota(valor: &Decimal) -> String {
    let mut formatada = valor.com_escala(4).enxuto();
    if formatada.escala() < 2 {
        formatada = formatada.com_escala(2);
    }
    formatada.texto()
}

pub(crate) fn quantidade(valor: &Decimal) -> Json {
    let casas = if valor.enxuto().escala() <= 0 { 0 } else { 4 };
    Json::Texto(valor.com_escala(casas).texto())
}

pub(crate) fn numero(valor: &Decimal) -> Json {
    let expoente = valor.casas_inteiras().saturating_sub(1);
    if valor.escala() >= 0 && expoente >= -6 {
        return Json::Num(valor.texto());
    }
    let sem_virgula = valor.mover(valor.escala().saturating_neg()).texto();
    let (sinal, digitos) = match sem_virgula.strip_prefix('-') {
        Some(digitos) => ("-", digitos),
        None => ("", sem_virgula.as_str()),
    };
    let mut mantissa = String::new();
    for (posicao, digito) in digitos.chars().enumerate() {
        if posicao == 1 {
            mantissa.push('.');
        }
        mantissa.push(digito);
    }
    Json::Num(format!("{sinal}{mantissa}E{expoente:+}"))
}

pub(crate) fn objeto(campos: Vec<(&str, Option<Json>)>) -> Json {
    Json::Obj(campos.into_iter().filter_map(|(nome, valor)| valor.map(|valor| (nome.to_string(), valor))).collect())
}
