use super::*;

#[derive(Default, Clone)]
pub(super) struct Totais {
    pub(super) base: Decimal,
    pub(super) seletivo: Option<Decimal>,
    pub(super) dif: [Decimal; 3],
    pub(super) valor: [Decimal; 3],
    pub(super) vibs: Decimal,
    pub(super) mono: [Decimal; 6],
}

pub(super) fn monofasia(parcelas: &[Option<Parcela>; 3], totais: &mut Totais) -> Option<Json> {
    let [cbs, uf, _] = parcelas;
    let nada = Mono::default();
    let a = cbs.as_ref().map_or(&nada, |p| &p.mono);
    let b = uf.as_ref().map_or(&nada, |p| &p.mono);
    let z = (zero(), zero(), zero());
    let etapa = |c: &Option<(Decimal, Decimal, Decimal)>, u: &Option<(Decimal, Decimal, Decimal)>, nomes: [&str; 5], cbs_junto: bool| {
        (c.is_some() || u.is_some()).then(|| {
            let cv = c.clone().unwrap_or_else(|| z.clone());
            let uv = u.clone().unwrap_or_else(|| z.clone());
            let q = if u.is_some() { &uv.0 } else { &cv.0 };
            let [nq, ai, vi, ac, vc] = nomes;
            let mut campos = vec![(nq, Some(quantidade(q))), (ai, Some(aliquota(&uv.1)))];
            if cbs_junto {
                campos.extend([(ac, Some(aliquota(&cv.1))), (vi, Some(moeda(&uv.2)))]);
            } else {
                campos.extend([(vi, Some(moeda(&uv.2))), (ac, Some(aliquota(&cv.1)))]);
            }
            campos.push((vc, Some(moeda(&cv.2))));
            (objeto(campos), uv.2, cv.2)
        })
    };
    let padrao = etapa(&a.padrao, &b.padrao, ["qBCMono", "adRemIBS", "vIBSMono", "adRemCBS", "vCBSMono"], true);
    let reten = etapa(&a.reten, &b.reten, ["qBCMonoReten", "adRemIBSReten", "vIBSMonoReten", "adRemCBSReten", "vCBSMonoReten"], false);
    let retido = etapa(&a.retido, &b.retido, ["qBCMonoRet", "adRemIBSRet", "vIBSMonoRet", "adRemCBSRet", "vCBSMonoRet"], false);
    let dif = (a.diferido.is_some() || b.diferido.is_some()).then(|| {
        let c = a.diferido.clone().unwrap_or_default();
        let u = b.diferido.clone().unwrap_or_default();
        let json = objeto(vec![
            ("pDifIBS", Some(aliquota(&u.0))),
            ("vIBSMonoDif", Some(moeda(&u.1))),
            ("pDifCBS", Some(aliquota(&c.0))),
            ("vCBSMonoDif", Some(moeda(&c.1))),
        ]);
        (json, u.1, c.1)
    });
    if padrao.is_none() && reten.is_none() && retido.is_none() && dif.is_none() {
        return None;
    }
    let par = |g: &Option<(Json, Decimal, Decimal)>| g.as_ref().map_or_else(|| (zero(), zero()), |g| (g.1.clone(), g.2.clone()));
    let (p, r, t, d) = (par(&padrao), par(&reten), par(&retido), par(&dif));
    for (total, v) in totais.mono.iter_mut().zip([&p.0, &p.1, &r.0, &r.1, &t.0, &t.1]) {
        *total = total.mais(v);
    }
    Some(objeto(vec![
        ("gMonoPadrao", padrao.map(|g| g.0)),
        ("gMonoReten", reten.map(|g| g.0)),
        ("gMonoRet", retido.map(|g| g.0)),
        ("gMonoDif", dif.map(|g| g.0)),
        ("vTotIBSMonoItem", Some(moeda(&p.0.mais(&r.0).menos(&d.0)))),
        ("vTotCBSMonoItem", Some(moeda(&p.1.mais(&r.1).menos(&d.1)))),
    ]))
}
