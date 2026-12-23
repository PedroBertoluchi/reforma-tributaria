use super::nomenclatura::informada;
use super::sessao::Contexto;
use crate::base_calculo::{Componentes, Natureza};
use crate::decimal::Decimal;
use crate::entrada::ItemLido;
use crate::erro::Resultado;

pub(super) fn aplicar_componentes(
    contexto: &Contexto,
    componentes: &Componentes,
    item: &mut ItemLido,
) -> Resultado<()> {
    let base = contexto.base;
    let codigos = informada(item);
    let natureza = match (codigos.ncm, codigos.nbs) {
        (Some(_), None) => Some(Natureza::Bem),
        (None, Some(_)) => Some(Natureza::Servico),
        _ => None,
    };
    let ano = contexto.data.get(..4).and_then(|ano| ano.parse().ok()).unwrap_or_default();
    let bases = componentes.calcular(base, ano, natureza, contexto.tipo_documento)?;
    let (calculada, declarada, nome) = match &mut item.seletivo {
        Some(seletivo) => (bases.is, &mut seletivo.base_calculo, "do Imposto Seletivo calculada"),
        None => (bases.rg, &mut item.base_calculo, "calculada"),
    };
    if calculada.eh_negativo() {
        let mensagem = format!("A base de cálculo {nome} a partir dos componentes é negativa");
        return Err(base.recusa_generica(&mensagem));
    }
    match declarada {
        Some(declarada) if *declarada != calculada => {
            let argumentos = [texto_da_base(declarada), texto_da_base(&calculada)];
            let argumentos = argumentos.each_ref().map(String::as_str);
            Err(base.recusa("BaseCalculoComponentesInconsistente", &argumentos))
        }
        Some(_) => Ok(()),
        None => {
            *declarada = Some(calculada);
            Ok(())
        }
    }
}

fn texto_da_base(valor: &Decimal) -> String {
    if valor.enxuto().escala() <= 2 { valor.com_escala(2).texto() } else { valor.texto() }
}
