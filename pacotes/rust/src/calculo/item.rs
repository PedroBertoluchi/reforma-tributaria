use super::*;

pub(super) fn grupo_tributo(p: &Parcela, nome_aliquota: &str, nome_valor: &str) -> Json {
    objeto(vec![
        (nome_aliquota, Some(aliquota(&p.aliquota))),
        ("gDif", p.diferimento.as_ref().map(|d| objeto(vec![("pDif", Some(aliquota(&d.0))), ("vDif", Some(moeda(&d.1)))]))),
        ("gRed", p.reducao.as_ref().map(|r| objeto(vec![("pRedAliq", Some(aliquota(&r.0))), ("pAliqEfet", r.1.as_ref().map(aliquota))]))),
        (nome_valor, Some(moeda(&p.devido))),
    ])
}

fn base_legada(base: &Base, item: &mut Item) -> R<()> {
    match &item.seletivo {
        None => {
            if item.base_calculo.is_none() {
                return Err(base.erro("BaseCalculoNaoInformada", "MESSAGE", &[]));
            }
        }
        Some(s) => {
            let Some(bs) = &s.base_calculo else {
                return Err(base.erro(
                    "ErroGenericoValidacao",
                    "A base de cálculo do Imposto Seletivo deve ser informada quando o grupo de Imposto Seletivo é informado",
                    &[],
                ));
            };
            match (&item.base_calculo, &s.imposto_informado) {
                (None, informado) => item.base_calculo = Some(bs.mais(&informado.clone().unwrap_or_default())),
                (Some(b), Some(i)) if *b != bs.mais(i) => {
                    return Err(base.erro("BaseCalculoInconsistente", "MESSAGE", &[&b.texto(), &bs.texto(), &i.texto()]));
                }
                (Some(b), None) if b < bs => {
                    return Err(base.erro("BaseCalculoMenorBaseCalculoImpostoSeletivo", "MESSAGE", &[&b.texto(), &bs.texto()]));
                }
                _ => {}
            }
        }
    }
    Ok(())
}

pub(super) fn processar(x: &Contexto, item: &Item, documento: Option<&Documento>, totais: &mut Totais) -> R<Json> {
    let base = x.base;
    let mut item = item.clone();
    if documento.is_some_and(|d| d.ncm_zero) && matches!(item.ncm.as_deref(), Some("00" | "00000000")) {
        item.ncm = None;
    }
    match item.componentes.clone() {
        Some(c) => aplicar_componentes(x, &c, &mut item)?,
        None => base_legada(base, &mut item)?,
    }
    let data = x.data;
    let (ncm, nbs) = (item.ncm.as_deref(), item.nbs.as_deref());
    if !vazio(ncm) && !vazio(nbs) {
        return Err(base.erro("NcmNbsSimultaneas", "MESSAGE", &[]));
    }
    if let Some(n) = ncm.filter(|n| !n.trim().is_empty()) {
        if vigente(base, "ncm", n, data).is_none() {
            return Err(base.erro("NcmNaoEncontrada", "MESSAGE", &[n, data]));
        }
    }
    if let Some(n) = nbs.filter(|n| !n.trim().is_empty()) {
        if vigente(base, "nbs", n, data).is_none() {
            return Err(base.erro("NbsNaoEncontrada", "MESSAGE", &[n, data]));
        }
    }
    let cst = item.selecao.cst.as_str();
    if situacao(base, cst, CBS, data).is_none() {
        return Err(base.erro("SituacaoTributariaNaoEncontrada", "MESSAGE", &[cst, data, "CBS e IBS"]));
    }
    let grupo = situacao(base, cst, CBS, data).is_some_and(|s| s.b("gIBSCBS"));
    let a = item.aliquotas.as_ref();
    if data < "2027" {
        if a.is_some_and(|a| {
            [&a.cbs, &a.ibs_estadual, &a.ibs_municipal, &a.seletivo_ad_valorem, &a.seletivo_ad_rem].iter().any(|v| v.is_some())
        }) {
            return Err(base.erro("AliquotasNominaisInformadasIndevidamente", "MESSAGE", &[]));
        }
    } else if grupo && a.is_none_or(|a| a.cbs.is_none() || a.ibs_estadual.is_none() || a.ibs_municipal.is_none()) {
        return Err(base.erro("AliquotasNominaisNaoInformadas", "MESSAGE", &[]));
    }
    let tr = tratamentos(base, &item, data, documento)?;
    if x.sem_redutor {
        return Err(ErroDeCalculo::interno("Redutor de compra governamental não encontrada."));
    }
    let mut campo_seletivo = None;
    let mut valor_seletivo = zero();
    if let (Some((c, t, taxa)), Some(s)) = (&tr.seletivo, &item.seletivo) {
        let r = seletivo(s, t, taxa)?;
        let ad_valorem = r.ad_valorem.as_ref().map(percentual);
        let taxa_br = |v: &Option<Decimal>| v.clone().unwrap_or_default().brasileiro(2, 4);
        let valores = [
            ("tratamento", t.s("descricao").to_string()),
            ("base_calculo", r.base.brasileiro(2, 2)),
            ("aliquota_ad_valorem", taxa_br(&ad_valorem)),
            ("aliquota_ad_rem", taxa_br(&r.ad_rem)),
            ("quantidade", r.quantidade.as_ref().map(Decimal::texto).unwrap_or_default()),
            ("unidade", s.unidade.clone().unwrap_or_default()),
        ];
        let texto = memoria(base, c, data, &valores)?;
        valor_seletivo = r.valor.clone();
        totais.seletivo = Some(totais.seletivo.clone().unwrap_or_default().mais(&r.valor));
        campo_seletivo = Some(objeto(vec![
            ("CSTIS", Some(Json::texto(&s.selecao.cst))),
            ("cClassTribIS", Some(Json::texto(&s.selecao.classificacao))),
            ("vBCIS", Some(moeda(&r.base))),
            ("pIS", ad_valorem.as_ref().map(aliquota)),
            ("pISEspec", r.ad_rem.as_ref().map(aliquota)),
            ("adRemIS", r.ad_rem.as_ref().map(aliquota)),
            ("uTrib", s.unidade.as_deref().map(Json::texto)),
            ("qTrib", r.quantidade.as_ref().map(quantidade)),
            ("vIS", Some(moeda(&r.valor))),
            ("memoriaCalculo", Some(Json::Texto(texto))),
        ]));
    }
    let desonerado = tr.desoneracao.is_some();
    let mut parcelas: [Option<Parcela>; 3] = [None, None, None];
    for (destino, tributo) in parcelas.iter_mut().zip([CBS, IBS_UF, IBS_MUN]) {
        let p = parcela(x, tributo, &item, &tr.classificacao.linha, &tr.tratamento, &valor_seletivo, desonerado)?;
        if grupo {
            *destino = Some(p);
        }
    }
    let (classe_memoria, tratamento_memoria) = match &tr.desoneracao {
        Some((c, t)) => (c, t),
        None => (&tr.classificacao.linha, &tr.tratamento),
    };
    let mut textos = Vec::new();
    for (nome, p) in ["cbs", "ibsUF", "ibsMun"].into_iter().zip(&parcelas) {
        textos.push((nome, Some(Json::Texto(texto_memoria(x, classe_memoria, tratamento_memoria, p.as_ref(), &item)?))));
    }
    let mono = monofasia(&parcelas, totais);
    let mut grupo_ibscbs = None;
    if mono.is_none() && parcelas.iter().any(Option::is_some) {
        let vbc = parcelas.iter().flatten().next().map(|p| p.base.clone()).unwrap_or_default();
        let efetiva = compra_efetiva(x, &mut parcelas, &vbc)?;
        if let Some(e) = &efetiva {
            for (p, v) in parcelas.iter_mut().zip(e) {
                if let Some(p) = p {
                    aplicar_compra(p, v, &vbc);
                }
            }
        }
        let [cbs, uf, mun] = &parcelas;
        let regular = |p: &Option<Parcela>| p.as_ref().and_then(|p| p.regular.clone());
        let trib_regular = match (&item.regular, regular(cbs), regular(uf), regular(mun)) {
            (Some(s), Some(c), Some(u), Some(m)) => Some(objeto(vec![
                ("CSTReg", Some(Json::texto(&s.cst))),
                ("cClassTribReg", Some(Json::texto(&s.classificacao))),
                ("pAliqEfetRegIBSUF", Some(aliquota(&u.0))),
                ("vTribRegIBSUF", Some(moeda(&u.1))),
                ("pAliqEfetRegIBSMun", Some(aliquota(&m.0))),
                ("vTribRegIBSMun", Some(moeda(&m.1))),
                ("pAliqEfetRegCBS", Some(aliquota(&c.0))),
                ("vTribRegCBS", Some(moeda(&c.1))),
            ])),
            _ => None,
        };
        let original = |p: &Option<Parcela>| p.as_ref().and_then(|p| p.compra.clone()).unwrap_or_default();
        let publicada = efetiva.map(|_| [original(cbs), original(uf), original(mun)]);
        let compra = publicada.map(|[c, u, m]| {
            let z = (zero(), zero());
            let [c, u, m] = if trib_regular.is_some() { [z.clone(), z.clone(), z] } else { [c, u, m] };
            objeto(vec![
                ("pAliqIBSUF", Some(aliquota(&u.0))),
                ("vTribIBSUF", Some(moeda(&u.1))),
                ("pAliqIBSMun", Some(aliquota(&m.0))),
                ("vTribIBSMun", Some(moeda(&m.1))),
                ("pAliqCBS", Some(aliquota(&c.0))),
                ("vTribCBS", Some(moeda(&c.1))),
            ])
        });
        let devido = |p: &Option<Parcela>| p.as_ref().map(|p| p.devido.clone()).unwrap_or_default();
        let vibs = devido(uf).mais(&devido(mun));
        totais.base = totais.base.mais(&vbc);
        totais.vibs = totais.vibs.mais(&vibs);
        for ((dif, valor), p) in totais.dif.iter_mut().zip(totais.valor.iter_mut()).zip(&parcelas) {
            if let Some(p) = p {
                *dif = dif.mais(&p.diferimento.as_ref().map(|d| d.1.clone()).unwrap_or_default());
                *valor = valor.mais(&p.devido);
            }
        }
        grupo_ibscbs = Some(objeto(vec![
            ("vBC", Some(moeda(&vbc))),
            ("gIBSUF", uf.as_ref().map(|p| grupo_tributo(p, "pIBSUF", "vIBSUF"))),
            ("gIBSMun", mun.as_ref().map(|p| grupo_tributo(p, "pIBSMun", "vIBSMun"))),
            ("vIBS", Some(moeda(&vibs))),
            ("gCBS", cbs.as_ref().map(|p| grupo_tributo(p, "pCBS", "vCBS"))),
            ("gTribRegular", trib_regular),
            ("gTribCompraGov", compra),
        ]));
    }
    let ibscbs = objeto(vec![
        ("CST", Some(Json::texto(&item.selecao.cst))),
        ("cClassTrib", Some(Json::texto(&item.selecao.classificacao))),
        ("gIBSCBS", grupo_ibscbs),
        ("gIBSCBSMono", mono),
        ("memoriaCalculo", Some(objeto(textos))),
    ]);
    Ok(objeto(vec![("IS", campo_seletivo), ("IBSCBS", Some(ibscbs))]))
}
