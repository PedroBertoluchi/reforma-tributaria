use super::*;
use crate::entrada::{converter_inteiro, convertido, de_tipo, lista_de, objeto_de, total_de};

const MEI: i64 = 2;
const PENDENTE: i64 = 4;

#[derive(Clone, Copy, PartialEq)]
enum Situacao {
    Comum,
    SalaoParceiro,
    Locacao,
}

struct Documento {
    nulo: bool,
    tipo: String,
    valor: Decimal,
    descricao: String,
}

struct Locacao {
    copropriedade: Decimal,
    total: Decimal,
    desconto: Decimal,
    ajustes: Decimal,
}

struct Nfse {
    ano: i64,
    opcao: i64,
    situacao: Situacao,
    servico: Decimal,
    desconto: Decimal,
    issqn: Decimal,
    pis: Decimal,
    cofins: Decimal,
    regime: Option<i64>,
    documentos: Vec<Documento>,
    locacao: Option<Locacao>,
}

fn codigo(o: &Json, nome: &str, classe: &str, maximo: i64) -> R<Option<i64>> {
    convertido(o, nome, |v| {
        let n = converter_inteiro(v, "int", 31)?;
        if (1..=maximo).contains(&n) {
            return Ok(Some(n));
        }
        Err(ErroDeCalculo::leitura(format!(
            "Cannot construct instance of `{PACOTE}.input.basecalculo.enumeration.{classe}`, problem: Código inválido para {classe}: {n}"
        )))
    })
}

fn situacao(o: &Json) -> R<Option<Situacao>> {
    const VALORES: [(&str, Situacao); 3] =
        [("comum", Situacao::Comum), ("salaoParceiro", Situacao::SalaoParceiro), ("locacao9903", Situacao::Locacao)];
    let tipo = format!("{PACOTE}.input.basecalculo.enumeration.SituacaoOperacaoNfse");
    convertido(o, "situacao", |v| {
        let (texto, numero) = match v {
            Json::Texto(t) => (t.trim(), false),
            Json::Num(t) if !t.contains(['.', 'e', 'E']) => (t.as_str(), true),
            _ => return Err(de_tipo(&tipo)),
        };
        let posicao = if numero && texto == "-0" { "0" } else { texto };
        VALORES
            .iter()
            .enumerate()
            .find(|(i, (nome, _))| i.to_string() == posicao || (!numero && *nome == texto))
            .map(|(_, (_, s))| Some(*s))
            .ok_or_else(|| {
                ErroDeCalculo::leitura(format!(
                    "Cannot deserialize value of type `{tipo}` from String \"{texto}\": not one of the values accepted for Enum class: [comum, salaoParceiro, locacao9903]"
                ))
            })
    })
}

fn exigido(l: &mut Leitura, o: &Json, nome: &str, prefixo: &str) -> R<Decimal> {
    let v = l.valor(o, nome, prefixo, None)?;
    l.obrigatorio(&v, &format!("{prefixo}{nome}"));
    Ok(v.unwrap_or_default())
}

fn documentos(l: &mut Leitura, o: &Json) -> R<Vec<Documento>> {
    let lista = match lista_de(o, "documentos", "java.util.ArrayList")? {
        None if total_de(o, "documentos") <= 2000 => return Ok(Vec::new()),
        Some(lista) if total_de(o, "documentos") <= 2000 => lista,
        _ => return Err(ErroDeCalculo::leitura("Lista de documentos inválida".into())),
    };
    let mut lidos = Vec::new();
    for (i, d) in lista.iter().enumerate() {
        if *d == Json::Nulo {
            lidos.push(Documento { nulo: true, tipo: String::new(), valor: Decimal::default(), descricao: String::new() });
            continue;
        }
        if !matches!(d, Json::Obj(_)) {
            return Err(de_tipo(&format!("{PACOTE}.input.basecalculo.DocumentoAjusteNfseInput")));
        }
        let p = format!("documentos[{i}].");
        let tipo = l.texto(d, "tpAjusteBC")?;
        if tipo.as_ref().is_none_or(|t| t.trim().is_empty()) {
            l.falha(&format!("{p}tpAjusteBC"), "não deve estar em branco");
        }
        lidos.push(Documento {
            nulo: false,
            tipo: tipo.unwrap_or_default(),
            valor: exigido(l, d, "vAjusteAplic", &p)?,
            descricao: l.texto(d, "xTpAjusteBC")?.unwrap_or_default(),
        });
    }
    Ok(lidos)
}

fn ler(corpo: &str) -> R<Nfse> {
    let o = corpo_de(corpo, "BaseCalculoUnificadaNfseInput", "BaseCalculoUnificadaNfseOutput", "calcularBaseUnificadaNfse")?;
    let mut l = Leitura::default();
    let ano = inteiro(&o, "anoFatoGerador")?;
    l.obrigatorio(&ano, "anoFatoGerador");
    let opcao = codigo(&o, "opSimpNac", "OpcaoSimplesNacional", 4)?;
    l.obrigatorio(&opcao, "opSimpNac");
    let situacao = situacao(&o)?;
    l.obrigatorio(&situacao, "situacao");
    let valor = |nome: &str| Leitura::default().decimal(&o, nome).map(Option::unwrap_or_default);
    let (servico, desconto, issqn) = (valor("vServ")?, valor("vDescIncond")?, valor("vISSQN")?);
    let (pis, cofins) = (valor("vPIS")?, valor("vCOFINS")?);
    let regime = codigo(&o, "regApIBSCBSSN", "RegimeApuracaoIbsCbsSN", 3)?;
    let documentos = documentos(&mut l, &o)?;
    let locacao = match objeto_de(&o, "locacao", &format!("{PACOTE}.input.basecalculo.LocacaoNfseInput"))? {
        None => None,
        Some(g) => Some(Locacao {
            copropriedade: exigido(&mut l, g, "pCopropriedade", "locacao.")?,
            total: exigido(&mut l, g, "vTotOper", "locacao.")?,
            desconto: exigido(&mut l, g, "vDescIncondTot", "locacao.")?,
            ajustes: exigido(&mut l, g, "somaAjustesLocImoveis", "locacao.")?,
        }),
    };
    l.concluir()?;
    Ok(Nfse {
        ano: ano.unwrap_or_default(),
        opcao: opcao.unwrap_or_default(),
        situacao: situacao.unwrap_or(Situacao::Comum),
        servico,
        desconto,
        issqn,
        pis,
        cofins,
        regime,
        documentos,
        locacao,
    })
}

fn erro(codigo: &str, mensagem: &str) -> Json {
    Json::Obj(vec![("codigo".into(), Json::texto(codigo)), ("mensagem".into(), Json::texto(mensagem))])
}

fn saida(avisos: Vec<String>, rg: Option<Decimal>, sn: Option<Decimal>, erros: Vec<Json>) -> Json {
    let base = |v: Option<Decimal>| v.map_or(Json::Nulo, |v| numero(&v));
    Json::Obj(vec![
        ("avisos".into(), Json::Lista(avisos.into_iter().map(Json::Texto).collect())),
        ("baseRG".into(), base(rg)),
        ("baseSN".into(), base(sn)),
        ("erros".into(), Json::Lista(erros)),
    ])
}

fn base_rg(n: &Nfse, ajustes: &Decimal) -> Decimal {
    let zero = Decimal::default();
    let (pis, cofins) = if n.ano < 2027 { (&n.pis, &n.cofins) } else { (&zero, &zero) };
    if let (Situacao::Locacao, Some(l)) = (n.situacao, &n.locacao) {
        let fator = l.copropriedade.mover(2);
        return fator.vezes(&l.total).menos(&fator.vezes(&l.desconto)).menos(&fator.vezes(&l.ajustes)).menos(pis).menos(cofins);
    }
    let issqn = if n.ano < 2033 { &n.issqn } else { &zero };
    n.servico.menos(&n.desconto).menos(ajustes).menos(issqn).menos(pis).menos(cofins)
}

fn base_sn(n: &Nfse, ajustes: &Decimal, parceiro: &Decimal) -> Option<Decimal> {
    let regime = n.regime.filter(|_| n.opcao > MEI)?;
    let mut base = match (n.situacao, &n.locacao) {
        (Situacao::Locacao, Some(l)) => {
            let fator = l.copropriedade.mover(2);
            fator.vezes(&l.total).menos(&fator.vezes(&l.desconto))
        }
        _ => n.servico.menos(&n.desconto),
    };
    base = base.menos(ajustes);
    if n.situacao == Situacao::SalaoParceiro && regime <= 2 {
        base = base.menos(parceiro);
    }
    Some(base)
}

pub(super) fn rota(base: &Base, corpo: &str) -> R<Json> {
    let n = ler(corpo)?;
    let locacao = n.situacao == Situacao::Locacao;
    if locacao && n.locacao.is_none() {
        return Err(campo_invalido(base, "Campo locacao obrigatório quando situacao é locacao9903"));
    }
    let (mut avisos, mut erros) = (Vec::new(), Vec::new());
    if n.opcao > MEI && n.regime.is_none() {
        erros.push(erro("EXXX-REGAP", "Campo regApIBSCBSSN obrigatório para optante do Simples Nacional"));
    }
    if n.opcao == 1 && n.regime.is_some() {
        erros.push(erro("EXXX-REGAP", "Campo regApIBSCBSSN proibido para não optante do Simples Nacional"));
    }
    if locacao && (n.opcao == MEI || n.opcao == 3) {
        erros.push(erro("EXXX-LOC-SN", "Locação de imóveis incompatível com optante do Simples Nacional"));
    }
    let (mut ajustes, mut parceiro) = (Decimal::default(), Decimal::default());
    for d in &n.documentos {
        if d.nulo {
            return Err(ErroDeCalculo::interno(&format!(
                "Cannot invoke \"{PACOTE}.input.basecalculo.DocumentoAjusteNfseInput.getTpAjusteBC()\" because \"doc\" is null"
            )));
        }
        let repercute_ibs = matches!(d.tipo.as_str(), "101" | "102" | "103" | "104" | "105" | "199");
        if !repercute_ibs && d.tipo != "9" {
            avisos.push(format!("Tipo de ajuste '{}' desconhecido: documento ignorado", d.tipo));
        } else if d.tipo == "199" && d.descricao.trim().is_empty() {
            erros.push(erro("LEIAUTE-XTP", "Campo xTpAjusteBC obrigatório para tipo de ajuste 199"));
        } else if !locacao && repercute_ibs {
            ajustes = ajustes.mais(&d.valor);
        } else if !locacao {
            parceiro = parceiro.mais(&d.valor);
        }
    }
    if n.opcao == MEI {
        avisos.push("E1302: Operação MEI: bases de cálculo não aplicáveis".into());
        if !n.documentos.is_empty() {
            erros.push(erro("E0436", "Documentos de ajuste não são permitidos para MEI"));
        }
        return Ok(saida(avisos, None, None, erros));
    }
    if ajustes > Decimal::default() && ajustes >= n.servico {
        let mensagem = format!(
            "Soma dos ajustes ({}) excede ou iguala o valor do serviço ({})",
            ajustes.com_escala(2).texto(),
            n.servico.com_escala(2).texto()
        );
        erros.push(erro("E1534", &mensagem));
    }
    if locacao && !n.documentos.is_empty() {
        avisos.push("Documentos de ajuste ignorados em contexto de locação de imóveis".into());
    }
    if !locacao && n.locacao.is_some() {
        avisos.push("Grupo locacao ignorado fora de contexto de locação de imóveis".into());
    }
    let rg = base_rg(&n, &ajustes).com_escala(2);
    let sn = base_sn(&n, &ajustes, &parceiro).map(|v| v.com_escala(2));
    if n.opcao == PENDENTE {
        avisos.push("Optante pendente: cálculo realizado com ressalva".into());
    }
    for (nome, v) in [("RG", Some(&rg)), ("SN", sn.as_ref())] {
        if let Some(v) = v.filter(|v| v.eh_negativo()) {
            erros.push(erro("BASE-NEGATIVA", &format!("Base de cálculo {nome} negativa: {}", v.texto())));
        }
    }
    Ok(saida(avisos, Some(rg), sn, erros))
}
