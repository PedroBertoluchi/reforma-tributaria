use super::*;

pub(crate) struct Sessao<'a> {
    x: Contexto<'a>,
    documento: Option<Documento>,
    totais: Totais,
}

pub(crate) fn abrir<'a>(base: &'a Base, op: &'a Operacao) -> R<Sessao<'a>> {
    let codigo = op.municipio.to_string();
    let municipio = base.por("municipios", &codigo).next();
    let nao_achado = || base.erro("MunicipioNaoEncontrado", "MESSAGE", &[&codigo]);
    let sigla_de = |uf: &str| base.todas("ufs").find(|u| u.s("codigo") == uf).map(|u| u.s("sigla").to_string());
    let uf = match &op.uf {
        Some(u) => u.clone(),
        None => municipio.and_then(|m| sigla_de(m.s("uf"))).ok_or_else(nao_achado)?,
    };
    let maiuscula = uf.to_uppercase();
    let estado = base.por("ufs", &maiuscula).next().ok_or_else(|| base.erro("UfNaoEncontrada", "MESSAGE", &[&uf]))?;
    if municipio.ok_or_else(nao_achado)?.s("uf") != estado.s("codigo") {
        return Err(base.erro("MunicipioNaoPertencente", "MESSAGE", &[&codigo, &uf]));
    }
    let data = op.data.as_deref().ok_or_else(|| base.erro("DataFatoGeradorNaoInformada", "padrao", &[]))?;
    let documento = match op.tipo_documento {
        None => None,
        Some(tipo) => {
            let tipo = tipo.to_string();
            let t = vigente(base, "tiposDfe", &tipo, data).ok_or_else(|| base.erro("TipoDfeNaoEncontrado", "MESSAGE", &[&tipo, data]))?;
            if !t.b("possuiTratamento") {
                return Err(base.erro("TipoDfeNaoTratado", "MESSAGE", &[&tipo, t.s("sigla")]));
            }
            Some(Documento {
                id: t.s("id").into(),
                sigla: t.s("sigla").into(),
                normalizada: normalizar(t.s("sigla")),
                ncm_zero: t.b("permiteNcmZero"),
                tipo,
            })
        }
    };
    let lido = match op.ente {
        None => Some(zero()),
        Some(_) => base.todas("redutoresCompraGovernamental").find(|r| r.vigente(data)).and_then(|r| r.d("valor")),
    };
    let sem_redutor = lido.is_none();
    let redutor = lido.unwrap_or_else(zero);
    let x = Contexto {
        base,
        data,
        uf: estado.s("codigo"),
        municipio: codigo,
        ente: op.ente,
        redutor,
        sem_redutor,
        tipo_documento: op.tipo_documento,
    };
    Ok(Sessao { x, documento, totais: Totais::default() })
}

impl Sessao<'_> {
    pub(crate) fn item(&mut self, item: &Item) -> R<Json> {
        let mut totais = self.totais.clone();
        let tributos = processar(&self.x, item, self.documento.as_ref(), &mut totais)?;
        self.totais = totais;
        Ok(tributos)
    }

    pub(crate) fn oper(&self, op: &Operacao) -> Option<Json> {
        op.compra_governamental.then(|| {
            objeto(vec![(
                "gCompraGov",
                Some(objeto(vec![
                    ("tpEnteGov", op.ente.map(|e| Json::Num(e.to_string()))),
                    ("pRedutor", Some(aliquota(&self.x.redutor))),
                    ("tpOperGov", op.tipo_operacao.map(|e| Json::Num(e.to_string()))),
                ])),
            )])
        })
    }

    pub(crate) fn total(&self) -> Json {
        let [dif_cbs, dif_uf, dif_mun] = &self.totais.dif;
        let [v_cbs, v_uf, v_mun] = &self.totais.valor;
        let parcial = |dif: &Decimal, nome: &str, v: &Decimal| {
            objeto(vec![("vDif", Some(moeda(dif))), ("vDevTrib", Some(moeda(&zero()))), (nome, Some(moeda(v)))])
        };
        let zerado = || Some(moeda(&zero()));
        let [a, b, c, d, e, f] = &self.totais.mono;
        objeto(vec![
            ("ISTot", self.totais.seletivo.as_ref().map(|v| objeto(vec![("vIS", Some(moeda(v)))]))),
            (
                "IBSCBSTot",
                Some(objeto(vec![
                    ("vBCIBSCBS", Some(moeda(&self.totais.base))),
                    (
                        "gIBS",
                        Some(objeto(vec![
                            ("gIBSUF", Some(parcial(dif_uf, "vIBSUF", v_uf))),
                            ("gIBSMun", Some(parcial(dif_mun, "vIBSMun", v_mun))),
                            ("vIBS", Some(moeda(&self.totais.vibs))),
                            ("vCredPres", zerado()),
                            ("vCredPresCondSus", zerado()),
                        ])),
                    ),
                    (
                        "gCBS",
                        Some(objeto(vec![
                            ("vDif", Some(moeda(dif_cbs))),
                            ("vDevTrib", zerado()),
                            ("vCBS", Some(moeda(v_cbs))),
                            ("vCredPres", zerado()),
                            ("vCredPresCondSus", zerado()),
                        ])),
                    ),
                    (
                        "gMono",
                        Some(objeto(vec![
                            ("vIBSMono", Some(moeda(a))),
                            ("vCBSMono", Some(moeda(b))),
                            ("vIBSMonoReten", Some(moeda(c))),
                            ("vCBSMonoReten", Some(moeda(d))),
                            ("vIBSMonoRet", Some(moeda(e))),
                            ("vCBSMonoRet", Some(moeda(f))),
                        ])),
                    ),
                ])),
            ),
        ])
    }
}
