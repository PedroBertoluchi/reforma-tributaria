use super::*;

pub(super) struct AliquotaSeletivo {
    pub(super) ad_valorem: Option<Decimal>,
    pub(super) ad_rem: Option<Decimal>,
}

pub(super) struct Tratamentos<'a> {
    pub(super) classificacao: Classificacao<'a>,
    pub(super) tratamento: Linha<'a>,
    pub(super) desoneracao: Option<(Linha<'a>, Linha<'a>)>,
    pub(super) seletivo: Option<(Linha<'a>, Linha<'a>, AliquotaSeletivo)>,
}

pub(super) fn verificar_cst(base: &Base, c: &Classificacao, cst: &str, item: &Item, tributo: &str) -> R<()> {
    let livre = tributo != "Imposto Seletivo" && vazio(item.ncm.as_deref()) && vazio(item.nbs.as_deref());
    if livre || c.situacao.s("cst") == cst {
        return Ok(());
    }
    Err(base.erro("ClassificacaoTributariaNaoVinculadaSituacaoTributaria", "MESSAGE", &[c.linha.s("codigo"), cst, tributo]))
}

pub(super) fn aliquota_seletivo(base: &Base, item: &Item, data: &str) -> R<Option<AliquotaSeletivo>> {
    let informadas = item.seletivo.as_ref().and(item.aliquotas.as_ref());
    let mut ad_valorem = informadas.and_then(|a| a.seletivo_ad_valorem.clone());
    let mut ad_rem = informadas.and_then(|a| a.seletivo_ad_rem.clone());
    if ad_rem.is_some() && item.seletivo.as_ref().is_some_and(|s| vazio(s.unidade.as_deref())) {
        return Err(base.erro(
            "ErroGenericoValidacao",
            "A unidade de medida do Imposto Seletivo deve ser informada quando a alíquota ad rem é informada pelo usuário",
            &[],
        ));
    }
    if let Some(ncm) = item.ncm.as_deref().filter(|n| n.len() == 8) {
        if ad_valorem.is_none() {
            ad_valorem = aliquota_produto(base, AD_VALOREM, ncm, IS, data).and_then(|a| a.d("valor"));
        }
        if ad_rem.is_none() {
            ad_rem = aliquota_produto(base, AD_REM, ncm, IS, data).and_then(|a| a.d("valor"));
        }
    } else if let Some(nbs) = item.nbs.as_deref().filter(|n| n.len() == 9) {
        if ad_valorem.is_none() {
            ad_valorem = aliquota_de_servico(base, nbs, IS, None, data)?.and_then(|a| a.d("valor"));
        }
    }
    Ok((ad_valorem.is_some() || ad_rem.is_some()).then_some(AliquotaSeletivo { ad_valorem, ad_rem }))
}

pub(super) fn tratamentos<'a>(base: &'a Base, item: &Item, data: &str, documento: Option<&Documento>) -> R<Tratamentos<'a>> {
    let mut c = classificacao(base, &item.selecao.classificacao, CBS, data)?;
    verificar_cst(base, &c, &item.selecao.cst, item, "CBS e IBS")?;
    if let Some(d) = documento {
        vinculado(base, d, &c.linha, data)?;
    }
    let mut t = tratamento(base, &c.linha, data)?;
    let mut desoneracao = None;
    if t.b("exigeTributacaoRegular") {
        let Some(r) = &item.regular else {
            return Err(base.erro("TributacaoRegularNaoInformada", "MESSAGE", &[&item.selecao.classificacao, &item.selecao.cst]));
        };
        desoneracao = Some((c.linha, t));
        c = classificacao(base, &r.classificacao, CBS, data)?;
        verificar_cst(base, &c, &r.cst, item, "CBS e IBS")?;
        if let Some(d) = documento {
            vinculado(base, d, &c.linha, data)?;
        }
        t = tratamento(base, &c.linha, data)?;
        if t.b("incompativelComSuspensao") {
            return Err(base.erro("IncompatibilidadeSuspensao", "MESSAGE", &[&r.classificacao, &r.cst]));
        }
    } else if let (Some(r), Some(d)) = (&item.regular, documento) {
        vinculado(base, d, &classificacao(base, &r.classificacao, CBS, data)?.linha, data)?;
    }
    let (ncm, nbs) = (item.ncm.as_deref(), item.nbs.as_deref());
    match documento {
        Some(d) => nomenclatura(base, d, &c.linha, item, data)?,
        None => {
            if vazio(ncm) && vazio(nbs) {
                validar_aplicavel(base, "ncm", "", &c.linha, data)?;
                validar_aplicavel(base, "nbs", "", &c.linha, data)?;
            } else if let Some(n) = ncm.filter(|_| vazio(nbs)) {
                validar_aplicavel(base, "ncm", n, &c.linha, data)?;
            } else if let Some(n) = nbs.filter(|_| vazio(ncm)) {
                validar_aplicavel(base, "nbs", n, &c.linha, data)?;
            }
        }
    }
    let mut do_seletivo = None;
    if let Some(s) = &item.seletivo {
        if situacao(base, &s.selecao.cst, IS, data).is_none() {
            return Err(base.erro("SituacaoTributariaNaoEncontrada", "MESSAGE", &[&s.selecao.cst, data, "Imposto Seletivo"]));
        }
        let ci = classificacao(base, &s.selecao.classificacao, IS, data)?;
        verificar_cst(base, &ci, &s.selecao.cst, item, "Imposto Seletivo")?;
        do_seletivo = Some(ci);
    }
    let taxa = aliquota_seletivo(base, item, data)?;
    let (tipo, codigo) = match ncm.filter(|n| !n.trim().is_empty()) {
        Some(n) => ("NCM", n),
        None => ("NBS", nbs.unwrap_or("null")),
    };
    if let Some(d) = documento.filter(|d| taxa.is_some() && !matches!(d.normalizada.as_str(), "NFE" | "NFCE")) {
        return Err(base.erro("ImpostoSeletivoNaoAdmitidoTipoDfe", "MESSAGE", &[&d.tipo, tipo, codigo]));
    }
    let nao_informado = || base.erro("ImpostoSeletivoNaoInformado", "MESSAGE", &[tipo, codigo, data]);
    let incide = match (ncm.filter(|n| n.len() == 8), nbs.filter(|n| n.len() == 9)) {
        (Some(n), _) => aliquota_produto(base, AD_VALOREM, n, IS, data).is_some() || aliquota_produto(base, AD_REM, n, IS, data).is_some(),
        (None, Some(n)) => aliquota_produto(base, SERVICO, n, IS, data).is_some(),
        _ => false,
    };
    if taxa.is_none() && data >= "2027" && incide {
        return Err(if item.seletivo.is_none() {
            nao_informado()
        } else {
            base.erro("AliquotaImpostoSeletivoNaoInformada", "MESSAGE", &[tipo, codigo, data])
        });
    }
    let seletivo = match taxa {
        None => None,
        Some(taxa) => {
            let (Some(s), Some(ci)) = (&item.seletivo, do_seletivo) else {
                return Err(nao_informado());
            };
            let generico = |m: &str| base.erro("ErroGenericoValidacao", m, &[]);
            if taxa.ad_rem.is_some() {
                match &s.quantidade {
                    None => return Err(generico("A quantidade do Imposto Seletivo deve ser informada para alíquota ad rem")),
                    Some(q) if *q <= zero() => {
                        return Err(generico("A quantidade do Imposto Seletivo deve ser maior do que zero para alíquota ad rem"));
                    }
                    _ => {}
                }
                if s.unidade.is_none() {
                    return Err(generico("A unidade de medida do Imposto Seletivo deve ser informada para alíquota ad rem"));
                }
            }
            if item.quantidade.as_ref().is_some_and(|q| *q <= zero()) {
                return Err(generico("A quantidade do item deve ser maior do que zero"));
            }
            let ti = tratamento(base, &ci.linha, data)?;
            Some((ci.linha, ti, taxa))
        }
    };
    Ok(Tratamentos { classificacao: c, tratamento: t, desoneracao, seletivo })
}
