mod apoio;
mod componentes;
mod compra;
mod consultas;
mod item;
mod memoria;
mod nomenclatura;
mod parcela;
mod seletivo;
mod sessao;
mod totais;
mod tratamentos;

use crate::aliquota_propria::aliquota_aplicavel;
use crate::base_calculo::{Componentes, Natureza};
use crate::decimal::Decimal;
use crate::entrada::{Item, Operacao, Seletivo};
use crate::erro::ErroDeCalculo;
use crate::expressao::avaliar;
use crate::json::Json;
use crate::saida::{aliquota, moeda, objeto, quantidade};
use crate::tabelas::{Base, Linha};
use apoio::*;
use componentes::*;
use compra::*;
use consultas::*;
use item::*;
use memoria::*;
use nomenclatura::*;
use parcela::*;
use seletivo::*;
pub(crate) use sessao::abrir;
use totais::*;
use tratamentos::*;

type R<T> = Result<T, ErroDeCalculo>;

const IS: u8 = 1;
const CBS: u8 = 2;
const IBS_UF: u8 = 3;
const IBS_MUN: u8 = 4;
pub(crate) fn anexo_aceita(base: &Base, campo: &str, codigo: &str, c: &Linha, data: &str) -> bool {
    nomenclatura::criticar(base, campo, codigo, c, data).is_ok()
}

pub fn calcular(base: &Base, op: &Operacao) -> R<Json> {
    let mut sessao = abrir(base, op)?;
    let mut objetos = Vec::new();
    for item in &op.itens {
        if item.nulo {
            return Err(ErroDeCalculo::interno(""));
        }
        let tributos = sessao.item(item)?;
        objetos.push((
            item.numero,
            objeto(vec![
                ("nObj", Some(Json::Num(item.numero.to_string()))),
                ("tribCalc", Some(tributos)),
                ("calculoSimulado", Some(Json::Bool(item.aliquotas.is_some()))),
            ]),
        ));
    }
    objetos.sort_by_key(|o| o.0);
    Ok(objeto(vec![
        ("oper", sessao.oper(op)),
        ("objetos", Some(Json::Lista(objetos.into_iter().map(|o| o.1).collect()))),
        ("total", Some(objeto(vec![("tribCalc", Some(sessao.total()))]))),
    ]))
}
