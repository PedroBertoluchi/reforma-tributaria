use super::*;

#[derive(Default)]
pub(super) struct Mono {
    pub(super) padrao: Option<(Decimal, Decimal, Decimal)>,
    pub(super) reten: Option<(Decimal, Decimal, Decimal)>,
    pub(super) retido: Option<(Decimal, Decimal, Decimal)>,
    pub(super) diferido: Option<(Decimal, Decimal)>,
}

#[derive(Default)]
pub(super) struct Parcela {
    pub(super) base: Decimal,
    pub(super) aliquota: Decimal,
    pub(super) devido: Decimal,
    pub(super) reducao: Option<(Decimal, Option<Decimal>)>,
    pub(super) diferimento: Option<(Decimal, Decimal)>,
    pub(super) regular: Option<(Decimal, Decimal)>,
    pub(super) compra: Option<(Decimal, Decimal)>,
    pub(super) mono: Mono,
}

pub(super) struct Contexto<'a> {
    pub(super) base: &'a Base,
    pub(super) data: &'a str,
    pub(super) uf: &'a str,
    pub(super) municipio: String,
    pub(super) ente: Option<u8>,
    pub(super) redutor: Decimal,
    pub(super) sem_redutor: bool,
    pub(super) tipo_documento: Option<u64>,
}

pub(super) fn referencia(x: &Contexto, tributo: u8) -> Option<Decimal> {
    vigente(x.base, "aliquotasReferencia", &tributo.to_string(), x.data).and_then(|a| a.d("valor"))
}

pub(super) fn servico_por_classificacao(x: &Contexto, tributo: u8, c: &Linha) -> R<Option<Decimal>> {
    let t = tributo.to_string();
    let mut achadas =
        x.base.todas("aliquotasAdValorem").filter(|a| a.s("tributo") == t && a.s("classificacao") == c.s("id") && a.vigente(x.data));
    let primeira = achadas.next();
    if achadas.next().is_some() {
        return Err(multiplos(x.base));
    }
    Ok(primeira.and_then(|a| a.d("valor")))
}

pub(super) fn parcela(
    x: &Contexto,
    tributo: u8,
    item: &Item,
    c: &Linha,
    t: &Linha,
    seletivo_calculado: &Decimal,
    desonerado: bool,
) -> R<Parcela> {
    let base = x.base;
    if t.b("possuiAjuste") {
        return Err(base.erro("ErroFaltaImplementacao", "MESSAGE", &[c.s("codigo")]));
    }
    let n = zero();
    let q = item.quantidade.clone().unwrap_or_else(Decimal::um);
    let informada = item.base_calculo.clone().unwrap_or_default();
    let informado = item.seletivo.as_ref().and_then(|s| s.imposto_informado.clone()).unwrap_or_default();
    let reducao = if t.b("possuiPercentualReducao") {
        let id = c.s("id");
        let tb = tributo.to_string();
        let r = base
            .por("percentuaisReducao", id)
            .find(|p| p.s("tributo") == tb && p.vigente(x.data))
            .and_then(|p| p.d("valor"))
            .ok_or_else(|| base.erro("PercentualReducaoNaoEncontrado", "MESSAGE", &[id, x.data]))?;
        Some(fracao(&r))
    } else {
        None
    };
    let tipo = if c.s("codigo") == "510001" { "Padrão" } else { c.s("tipoAliquota") };
    let nominal = item.aliquotas.as_ref().and_then(|a| match tributo {
        CBS => a.cbs.clone(),
        IBS_UF => a.ibs_estadual.clone(),
        _ => a.ibs_municipal.clone(),
    });
    let mut valor = None;
    let mut informada_aplicada = nominal.is_some();
    let mut por_cem = true;
    let (mut principal, mut secundaria, mut bio, mut diferido, mut variacao) = (zero(), zero(), zero(), zero(), None);
    let nao_achada = || {
        let (tb, data) = (tributo.to_string(), x.data);
        let uf = if tributo == IBS_UF { x.uf } else { "null" };
        let municipio = if tributo == IBS_MUN { x.municipio.as_str() } else { "null" };
        base.erro("AliquotaNaoEncontrada", "MESSAGE", &[&tb, uf, municipio, data])
    };
    match tipo {
        "Padrão" => {
            valor = match &nominal {
                Some(v) => Some(fracao(v)),
                None => {
                    let uf = if tributo == IBS_UF { x.uf } else { "" };
                    let municipio = if tributo == IBS_MUN { x.municipio.as_str() } else { "" };
                    let achada = aliquota_aplicavel(base, &tributo.to_string(), x.data, uf, municipio)?;
                    Some(fracao(&achada.ok_or_else(nao_achada)?))
                }
            };
        }
        "Uniforme nacional (referência)" => {
            valor = match &nominal {
                Some(v) => Some(fracao(v)),
                None => {
                    let tb = tributo.to_string();
                    Some(fracao(
                        &referencia(x, tributo).ok_or_else(|| base.erro("AliquotaReferenciaNaoEncontrada", "MESSAGE", &[&tb, x.data]))?,
                    ))
                }
            };
        }
        "Uniforme setorial" if t.b("possuiMonofasia") => {
            principal = Decimal::ler("0.7925").unwrap_or_default();
            secundaria = Decimal::ler("0.1922").unwrap_or_default();
            bio = fracao(&Decimal::inteiro(30));
            diferido = Decimal::um();
            variacao = Some(Decimal::inteiro(5));
            por_cem = false;
            informada_aplicada = false;
        }
        "Uniforme setorial" => {
            valor = match &nominal {
                Some(v) => Some(fracao(v)),
                None => {
                    let achada = match item.nbs.as_deref() {
                        Some(nbs) => aliquota_de_servico(base, nbs, tributo, Some(c.s("id")), x.data)?.and_then(|a| a.d("valor")),
                        None => None,
                    };
                    let achada = match achada {
                        Some(a) => Some(a),
                        None => servico_por_classificacao(x, tributo, c)?,
                    };
                    let mensagem = format!("Alíquota uniforme setorial não encontrada em {}", x.data);
                    Some(fracao(&achada.ok_or_else(|| base.erro("ErroGenericoValidacao", &mensagem, &[]))?))
                }
            };
        }
        "Fixa" => {
            valor = match &nominal {
                Some(v) => Some(fracao(v)),
                None => {
                    let mensagem = format!("Alíquota fixa não encontrada em {}", x.data);
                    let achada = servico_por_classificacao(x, tributo, c)?;
                    Some(fracao(&achada.ok_or_else(|| base.erro("ErroGenericoValidacao", &mensagem, &[]))?))
                }
            };
        }
        "Sem alíquota" => match &nominal {
            Some(v) => valor = Some(fracao(v)),
            None => {
                valor = Some(zero());
                por_cem = false;
            }
        },
        "Alíquotas Combinadas (Ad Valorem e Ad Rem)" => {
            por_cem = false;
            informada_aplicada = false;
        }
        outro => return Err(base.erro("TipoAliquotaDesconhecido", "MESSAGE", &[outro, "null", "null"])),
    }
    let valor_base = valor.clone().unwrap_or_default();
    let reducao_valor = reducao.clone().unwrap_or_default();
    let mut v: Vec<(&str, &Decimal)> = vec![
        ("quantidade", &q),
        ("aliquota", &valor_base),
        ("percentualReducao", &reducao_valor),
        ("pRedutorCompraGov", &x.redutor),
        ("aliquotaAdRemPrincipal", &principal),
        ("aliquotaAdRemSecundaria", &secundaria),
        ("pBio", &bio),
        ("percentualDiferimento", &diferido),
        ("baseCalculoInformada", &informada),
        ("impostoSeletivoInformado", &informado),
        ("impostoSeletivoCalculado", seletivo_calculado),
    ];
    let variacao_valor = variacao.clone().unwrap_or_default();
    v.push(("variacaoPontoPercentual", &variacao_valor));
    let e_aliquota = t.s("aliquota");
    let usa = e_aliquota.split(|c: char| !c.is_ascii_alphanumeric()).any(|p| p == "aliquota");
    let mut nominal_final = if informada_aplicada && !usa {
        valor.clone()
    } else if !e_aliquota.trim().is_empty() {
        Some(expressao(e_aliquota, &v)?)
    } else {
        None
    };
    if por_cem {
        nominal_final = nominal_final.map(|a| publicar(&a));
    }
    let nominal_valor = nominal_final.clone().unwrap_or_default();
    v.push(("aliquota", &nominal_valor));
    let mut efetiva = None;
    if !t.s("aliquotaEfetiva").trim().is_empty() {
        let e = expressao(t.s("aliquotaEfetiva"), &v)?;
        efetiva = Some(if por_cem { publicar(&e) } else { e });
    }
    let efetiva_valor = efetiva.clone().unwrap_or_default();
    v.push(("aliquotaEfetiva", &efetiva_valor));
    let mut base_calculo = expressao(t.s("baseCalculo"), &v)?;
    if !t.b("possuiMonofasia") {
        base_calculo = fiscal(&base_calculo);
    }
    if base_calculo < n {
        base_calculo = zero();
    }
    v.push(("baseCalculo", &base_calculo));
    let exato = expressao(t.s("tributoCalculado"), &v)?;
    let calculado = fiscal(&exato);
    v.push(("tributoCalculado", &calculado));
    let mut devido = match t.s("tributoDevido").trim() {
        "" => zero(),
        e => fiscal(&expressao(e, &v)?),
    };
    let mut diferimento = None;
    let (pd, vd) = (t.s("percentualDiferimento"), t.s("valorDiferimento"));
    if !pd.trim().is_empty() && !vd.trim().is_empty() {
        let p = publicar(&expressao(pd, &v)?);
        v.push(("percentualDiferimento", &p));
        v.push(("tributoCalculado", &exato));
        let valor_diferido = fiscal(&expressao(vd, &v)?);
        devido = calculado.menos(&valor_diferido);
        if devido < n {
            devido = zero();
        }
        diferimento = Some((percentual(&p), valor_diferido));
    }
    let regular = desonerado.then(|| {
        let mut e = nominal_valor.clone();
        if t.b("possuiPercentualReducao") {
            e = e.vezes(&Decimal::um().menos(&reducao_valor));
        }
        if por_cem {
            e = publicar(&e);
        }
        let devido = fiscal(&base_calculo.vezes(&e));
        (if por_cem { percentual(&e) } else { e }, devido)
    });
    let em_percentual = |v: &Decimal| if por_cem { percentual(v) } else { v.clone() };
    let grupo_reducao = (c_gred(c, base, x.data) && !(desonerado && x.ente.is_none()))
        .then(|| match (&reducao, &efetiva) {
            (Some(r), Some(e)) => Some((percentual(r), Some(em_percentual(e)))),
            _ => None,
        })
        .flatten();
    let compra = x.ente.map(|_| (percentual(&efetiva_valor), devido.clone()));
    let mut mono = Mono::default();
    let v4 = |v: &Decimal| v.com_escala(4);
    if c.b("gMonoPadrao") {
        let ret = c.b("gMonoRet");
        let quantidade = if ret { fracao(&q.vezes(&variacao_valor)) } else { q.clone() };
        let taxa = v4(if ret { &efetiva_valor } else { &nominal_valor });
        mono.padrao = Some((quantidade, taxa, calculado.clone()));
    }
    if c.b("gMonoReten") {
        let fator = Decimal::inteiro(30).dividir(&Decimal::inteiro(70)).unwrap_or_default();
        mono.reten = Some((q.vezes(&fator), v4(&efetiva_valor), devido.clone()));
    }
    if c.b("gMonoRet") {
        mono.retido = Some((q.clone(), v4(&nominal_valor), devido.clone()));
    }
    if c.b("gMonoDif") {
        let diferenca = calculado.menos(&devido);
        let p = diferenca.dividir(&calculado).ok_or_else(|| ErroDeCalculo::interno("Division undefined"))?;
        mono.diferido = Some((v4(&percentual(&p)), diferenca));
    }
    let publicada = match (&nominal_final, desonerado) {
        (Some(a), false) => em_percentual(a),
        _ => zero(),
    };
    Ok(Parcela {
        base: base_calculo.clone(),
        aliquota: publicada,
        devido: if desonerado { zero() } else { devido },
        reducao: grupo_reducao,
        diferimento,
        regular,
        compra,
        mono,
    })
}

pub(super) fn c_gred(c: &Linha, base: &Base, data: &str) -> bool {
    vigente(base, "situacoesTributarias", c.s("situacao"), data).is_some_and(|s| s.b("gRed"))
}
