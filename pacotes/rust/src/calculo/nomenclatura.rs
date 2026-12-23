use super::*;

const SIGLAS: [&str; 18] = [
    "NFe ABI",
    "NFe",
    "NFCe",
    "CTe",
    "CTe OS",
    "CT-e Simplificado",
    "BPe",
    "BPe TA",
    "BPe TM",
    "NF3e",
    "NFSe",
    "NFSe Via",
    "NFCom",
    "DERE",
    "DIR",
    "Duimp",
    "NFAg",
    "NFGas",
];

pub(super) fn criticar(base: &Base, campo: &str, codigo: &str, c: &Linha, data: &str) -> R<()> {
    let (tabela, excecoes, erro) = if campo == "ncm" {
        ("ncmAplicavel", "excecoesNcmAplicavel", "NcmNaoVinculada")
    } else {
        ("nbsAplicavel", "excecoesNbsAplicavel", "NbsNaoVinculada")
    };
    let id = c.s("id");
    if !tem_anexo(base, tabela, id, data) {
        return Ok(());
    }
    let casa = |a: &Linha| codigo.starts_with(a.s(campo));
    let aplicavel = base.por(tabela, id).any(|a| casa(&a) && a.vigente(data));
    let excetuado = base.por(tabela, id).filter(casa).any(|a| excecao(base, excecoes, campo, a.s("id"), codigo, data));
    let livre = base.por(tabela, id).filter(|a| casa(a) && a.vigente(data)).any(|a| {
        let mut proprias = base.todas(excecoes).filter(|e| e.s("vinculo") == a.s("id")).peekable();
        proprias.peek().is_none() || proprias.any(|e| !e.vigente(data))
    });
    if !aplicavel || (excetuado && !livre) {
        return Err(base.erro(erro, "MESSAGE", &[codigo, c.s("codigo"), "CBS e IBS"]));
    }
    Ok(())
}

pub(super) fn completo(base: &Base, campo: &str) -> ErroDeCalculo {
    let nome = if campo == "ncm" { "NcmCompletoNaoInformado" } else { "NbsCompletoNaoInformado" };
    base.erro(nome, "MESSAGE", &[])
}

pub(super) fn tamanho(campo: &str) -> usize {
    if campo == "ncm" { 8 } else { 9 }
}

pub(super) fn validar_aplicavel(base: &Base, campo: &str, codigo: &str, c: &Linha, data: &str) -> R<()> {
    let tabela = if campo == "ncm" { "ncmAplicavel" } else { "nbsAplicavel" };
    let inteiro = codigo.len() == tamanho(campo);
    if tem_anexo(base, tabela, c.s("id"), data) && !inteiro {
        return Err(completo(base, campo));
    }
    if inteiro { criticar(base, campo, codigo, c, data) } else { Ok(()) }
}

pub(super) fn exigir(base: &Base, campo: &str, codigo: &str, c: &Linha, data: &str) -> R<()> {
    if codigo.len() != tamanho(campo) {
        return Err(completo(base, campo));
    }
    criticar(base, campo, codigo, c, data)
}

pub(super) struct Documento {
    pub(super) id: String,
    pub(super) tipo: String,
    pub(super) sigla: String,
    pub(super) normalizada: String,
    pub(super) ncm_zero: bool,
}

pub(super) fn sigla_oficial(normalizada: &str) -> Option<&'static str> {
    SIGLAS.iter().copied().find(|s| normalizar(s) == normalizada)
}

pub(super) fn normalizar(sigla: &str) -> String {
    sigla.chars().filter(|c| !c.is_whitespace() && *c != '-' && *c != '_').collect::<String>().to_uppercase()
}

pub(super) fn vinculado(base: &Base, d: &Documento, c: &Linha, data: &str) -> R<()> {
    if base.por("tiposDfeClassificacoes", c.s("id")).any(|v| v.vigente(data) && v.s("tipoDfe") == d.id) {
        return Ok(());
    }
    Err(base.erro("ClassificacaoTributariaNaoVinculadaTipoDfe", "MESSAGE", &[c.s("codigo"), &d.tipo, "CBS e IBS"]))
}

pub(super) fn nomenclatura(base: &Base, d: &Documento, c: &Linha, item: &Item, data: &str) -> R<()> {
    let ncm = item.ncm.as_deref().filter(|t| !t.trim().is_empty());
    let nbs = item.nbs.as_deref().filter(|t| !t.trim().is_empty());
    let dfe = d.normalizada.as_str();
    let id = c.s("id");
    let compativel = base
        .por("tiposDfeClassificacoes", id)
        .filter(|v| v.vigente(data))
        .any(|v| base.todas("tiposDfe").any(|t| t.s("id") == v.s("tipoDfe") && normalizar(t.s("sigla")) == dfe));
    let tem_ncm = tem_anexo(base, "ncmAplicavel", id, data);
    let tem_nbs = tem_anexo(base, "nbsAplicavel", id, data);
    let aceita_ncm = matches!(dfe, "NFSE" | "NFE" | "NFCE");
    let exige: (bool, bool) = if !compativel {
        (false, false)
    } else if matches!(c.s("codigo"), "200038" | "515001") {
        (matches!(dfe, "NFE" | "NFCE"), dfe == "NFSE")
    } else if dfe == "NFSE" {
        (tem_ncm, tem_nbs)
    } else {
        (aceita_ncm && tem_ncm, false)
    };
    let sigla = sigla_oficial(dfe).unwrap_or(&d.sigla);
    let incompativel = |n: &str| base.erro("NomenclaturaIncompativelTipoDfe", "MESSAGE", &[n, c.s("codigo"), sigla]);
    match exige {
        (true, false) => {
            if nbs.is_some() {
                return Err(incompativel("NBS"));
            }
            exigir(base, "ncm", ncm.unwrap_or(""), c, data)
        }
        (false, true) => {
            if ncm.is_some() {
                return Err(incompativel("NCM"));
            }
            exigir(base, "nbs", nbs.unwrap_or(""), c, data)
        }
        (true, true) => match (ncm, nbs) {
            (Some(n), _) => exigir(base, "ncm", n, c, data),
            (None, Some(n)) => exigir(base, "nbs", n, c, data),
            (None, None) => Err(base.erro("NomenclaturaObrigatoriaNaoInformada", "MESSAGE", &[c.s("codigo"), sigla])),
        },
        (false, false) => match (ncm, nbs) {
            (None, None) => Ok(()),
            (Some(_), _) if aceita_ncm && dfe == "NFSE" => Err(incompativel("NCM")),
            (_, Some(_)) if aceita_ncm && dfe != "NFSE" => Err(incompativel("NBS")),
            _ if aceita_ncm => Ok(()),
            (Some(n), _) => validar_aplicavel(base, "ncm", n, c, data),
            (None, Some(n)) => validar_aplicavel(base, "nbs", n, c, data),
        },
    }
}
