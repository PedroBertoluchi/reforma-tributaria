use super::*;

pub(super) fn aplicar_componentes(x: &Contexto, componentes: &Componentes, item: &mut Item) -> R<()> {
    let base = x.base;
    let natureza = match (vazio(item.ncm.as_deref()), vazio(item.nbs.as_deref())) {
        (false, true) => Some(Natureza::Bem),
        (true, false) => Some(Natureza::Servico),
        _ => None,
    };
    let ano = x.data.get(..4).and_then(|a| a.parse().ok()).unwrap_or_default();
    let bases = componentes.calcular(base, ano, natureza, x.tipo_documento)?;
    let (calculada, declarada, nome) = match &mut item.seletivo {
        Some(s) => (bases.is, &mut s.base_calculo, "do Imposto Seletivo calculada"),
        None => (bases.rg, &mut item.base_calculo, "calculada"),
    };
    if calculada.eh_negativo() {
        let mensagem = format!("A base de cálculo {nome} a partir dos componentes é negativa");
        return Err(base.erro("ErroGenericoValidacao", &mensagem, &[]));
    }
    match declarada {
        Some(d) if *d != calculada => {
            let texto = |v: &Decimal| if v.enxuto().escala() <= 2 { v.com_escala(2).texto() } else { v.texto() };
            Err(base.erro("BaseCalculoComponentesInconsistente", "MESSAGE", &[&texto(d), &texto(&calculada)]))
        }
        Some(_) => Ok(()),
        None => {
            *declarada = Some(calculada);
            Ok(())
        }
    }
}
