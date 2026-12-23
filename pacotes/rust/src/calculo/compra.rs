use super::*;

pub(super) fn compra_efetiva(x: &Contexto, parcelas: &mut [Option<Parcela>; 3], vbc: &Decimal) -> R<Option<[(Decimal, Decimal); 3]>> {
    let [Some(cbs), Some(uf), Some(mun)] = parcelas else { return Ok(None) };
    let (Some(a), Some(b), Some(c)) = (cbs.compra.clone(), uf.compra.clone(), mun.compra.clone()) else { return Ok(None) };
    let Some(ente) = x.ente else { return Ok(None) };
    if x.data < "2027-01-01" {
        return Ok(Some([a, b, c]));
    }
    let transferencia = x
        .base
        .todas("transferenciasCbs")
        .find(|t| t.vigente(x.data))
        .and_then(|t| t.d("valor"))
        .ok_or_else(|| ErroDeCalculo::interno("Percentual de transferência de CBS para ente federativo não encontrada."))?;
    let soma = a.0.mais(&b.0).mais(&c.0);
    let valor = |p: Decimal| {
        let v = fiscal(&vbc.vezes(&fracao(&p)));
        (p, v)
    };
    if ente == 1 {
        return Ok(Some([valor(soma), valor(zero()), valor(zero())]));
    }
    let da_uniao = a.0.menos(&a.0.vezes(&fracao(&transferencia))).com_escala(4);
    let recebedor = soma.menos(&da_uniao);
    let (estado, municipio) = match ente {
        2 | 3 => (recebedor, zero()),
        _ => (zero(), recebedor),
    };
    Ok(Some([valor(da_uniao), valor(estado), valor(municipio)]))
}

pub(super) fn aplicar_compra(p: &mut Parcela, efetivo: &(Decimal, Decimal), vbc: &Decimal) {
    let grupo = p.reducao.get_or_insert((zero(), None));
    if let Some(r) = &mut p.regular {
        *grupo = (zero(), Some(zero()));
        p.devido = zero();
        *r = efetivo.clone();
        return;
    }
    grupo.1 = Some(efetivo.0.clone());
    let Some(d) = &mut p.diferimento else {
        p.devido = efetivo.1.clone();
        return;
    };
    let cheio = vbc.vezes(&fracao(&efetivo.0));
    d.1 = fiscal(&cheio.vezes(&fracao(&d.0)));
    let devido = fiscal(&cheio).menos(&d.1);
    p.devido = if devido < zero() { zero() } else { devido };
}
