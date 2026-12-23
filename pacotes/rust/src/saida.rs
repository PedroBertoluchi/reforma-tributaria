use crate::decimal::Decimal;
use crate::json::Json;

pub(crate) mod tipadas;

pub fn moeda(v: &Decimal) -> Json {
    Json::Texto(v.com_escala(2).texto())
}

pub fn aliquota(v: &Decimal) -> Json {
    let mut r = v.com_escala(4).enxuto();
    if r.escala() < 2 {
        r = r.com_escala(2);
    }
    Json::Texto(r.texto())
}

pub fn quantidade(v: &Decimal) -> Json {
    if v.enxuto().escala() <= 0 { Json::Texto(v.com_escala(0).texto()) } else { Json::Texto(v.com_escala(4).texto()) }
}

pub fn objeto(campos: Vec<(&str, Option<Json>)>) -> Json {
    Json::Obj(campos.into_iter().filter_map(|(c, v)| v.map(|v| (c.to_string(), v))).collect())
}
