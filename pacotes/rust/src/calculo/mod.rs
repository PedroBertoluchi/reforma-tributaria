mod aliquota_nominal;
mod aliquotas_da_base;
mod arredondamento;
mod componentes;
mod compra;
mod documento;
mod enquadramento;
mod enquadramento_seletivo;
mod formula;
mod grupo_ibscbs;
mod item;
mod memoria;
mod monofasia;
mod nomenclatura;
mod parcela;
mod seletivo;
mod sessao;
mod totais;

use crate::Servico;
use crate::entrada::{OperacaoLida, raiz_do_calculo};
use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;
use crate::saida::objeto;
use crate::tabelas::Base;

pub(crate) use nomenclatura::anexo_aceita;
pub(crate) use sessao::{Sessao, abrir};

const INICIO_DA_COBRANCA: &str = "2027-01-01";
const INICIO_DAS_ALIQUOTAS_NOMINAIS: &str = "2028-01-01";
const INICIO_DA_REDISTRIBUICAO_DA_COMPRA: &str = "2027-03-01";

pub(crate) const SERVICO: Servico =
    Servico { ler: raiz_do_calculo, calcular: |base, raiz| calcular(base, &OperacaoLida::validada(raiz)?) };

fn calcular(base: &Base, operacao: &OperacaoLida) -> Resultado<Json> {
    let mut sessao = abrir(base, operacao)?;
    let mut objetos = Vec::new();
    for item in &operacao.itens {
        let Some(item) = item else { return Err(ErroDeCalculo::interno("")) };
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
    objetos.sort_by_key(|(numero, _)| *numero);
    Ok(objeto(vec![
        ("oper", sessao.oper(operacao)?),
        ("objetos", Some(Json::Lista(objetos.into_iter().map(|(_, calculado)| calculado).collect()))),
        ("total", Some(objeto(vec![("tribCalc", Some(sessao.total()))]))),
    ]))
}
