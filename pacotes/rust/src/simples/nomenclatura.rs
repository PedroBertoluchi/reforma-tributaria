use crate::tabelas::{Base, Linha};

pub(super) struct Falha {
    pub(super) codigo: &'static str,
    pub(super) campo: Option<&'static str>,
    pub(super) mensagem: String,
}

fn falha(codigo: &'static str, campo: Option<&'static str>, mensagem: String) -> Result<(), Falha> {
    Err(Falha { codigo, campo, mensagem })
}

fn preenchido(v: Option<&str>) -> Option<&str> {
    v.filter(|t| !t.is_empty())
}

#[derive(Clone, Copy)]
struct Tipo {
    campo: &'static str,
    nome: &'static str,
    tabela: &'static str,
    excecoes: &'static str,
    tamanho: usize,
    incompleto: &'static str,
    nao_aplicavel: &'static str,
    nao_encontrado: &'static str,
}

const NCM: Tipo = Tipo {
    campo: "ncm",
    nome: "NCM",
    tabela: "ncmAplicavel",
    excecoes: "excecoesNcmAplicavel",
    tamanho: 8,
    incompleto: "VSN-042",
    nao_aplicavel: "VSN-047",
    nao_encontrado: "VSN-049",
};

const NBS: Tipo = Tipo {
    campo: "nbs",
    nome: "NBS",
    tabela: "nbsAplicavel",
    excecoes: "excecoesNbsAplicavel",
    tamanho: 9,
    incompleto: "VSN-043",
    nao_aplicavel: "VSN-048",
    nao_encontrado: "VSN-050",
};

pub(super) fn estrutura(base: &Base, ncm: Option<&str>, nbs: Option<&str>, data: &str) -> Result<(), Falha> {
    let (ncm, nbs) = (preenchido(ncm), preenchido(nbs));
    if ncm.is_some() && nbs.is_some() {
        return falha("VSN-041", Some("ncm"), "Não é permitido informar NCM e NBS simultaneamente para um item".into());
    }
    for (valor, t) in [(ncm, NCM), (nbs, NBS)] {
        if valor.is_some_and(|v| v.len() != t.tamanho || !v.bytes().all(|b| b.is_ascii_digit())) {
            let mensagem = format!("O {} deve conter exclusivamente {} dígitos ASCII, sem espaços ou símbolos.", t.nome, t.tamanho);
            return falha("VSN-051", Some(t.campo), mensagem);
        }
    }
    for (valor, t) in [(ncm, NCM), (nbs, NBS)] {
        if let Some(v) = valor.filter(|v| !base.por(t.campo, v).any(|l| l.vigente(data))) {
            return falha(t.nao_encontrado, Some(t.campo), format!("{} de código {v} não encontrada para a data {data}", t.nome));
        }
    }
    Ok(())
}

fn tem_anexo(base: &Base, t: Tipo, id: &str, data: &str) -> bool {
    base.por(t.tabela, id).any(|a| a.vigente(data))
}

fn incompleto(t: Tipo) -> Result<(), Falha> {
    falha(t.incompleto, Some(t.campo), format!("{} completo não informado", t.nome))
}

fn criticar(base: &Base, t: Tipo, codigo: &str, c: &Linha, data: &str) -> Result<(), Falha> {
    let id = c.s("id");
    if !tem_anexo(base, t, id, data) {
        return Ok(());
    }
    let casa = |a: &Linha| codigo.starts_with(a.s(t.campo));
    let aplicavel = base.por(t.tabela, id).any(|a| casa(&a) && a.vigente(data));
    let excetuado = base
        .por(t.tabela, id)
        .filter(casa)
        .any(|a| base.por(t.excecoes, a.s("id")).any(|e| codigo.starts_with(e.s(t.campo)) && e.vigente(data)));
    let livre = base.por(t.tabela, id).filter(|a| casa(a) && a.vigente(data)).any(|a| {
        let mut proprias = base.por(t.excecoes, a.s("id")).peekable();
        proprias.peek().is_none() || proprias.any(|e| !e.vigente(data))
    });
    if !aplicavel || (excetuado && !livre) {
        let mensagem =
            format!("{} de código {codigo} não vinculada à Classificação Tributária de código {} (CBS e IBS)", t.nome, c.s("codigo"));
        return falha(t.nao_aplicavel, Some(t.campo), mensagem);
    }
    Ok(())
}

fn exigir(base: &Base, t: Tipo, codigo: &str, c: &Linha, data: &str) -> Result<(), Falha> {
    if codigo.len() != t.tamanho {
        return incompleto(t);
    }
    criticar(base, t, codigo, c, data)
}

fn aplicavel(base: &Base, t: Tipo, codigo: &str, c: &Linha, data: &str) -> Result<(), Falha> {
    let inteiro = codigo.len() == t.tamanho;
    if tem_anexo(base, t, c.s("id"), data) && !inteiro {
        return incompleto(t);
    }
    if inteiro { criticar(base, t, codigo, c, data) } else { Ok(()) }
}

fn normalizar(sigla: &str) -> String {
    sigla.chars().filter(|c| !c.is_whitespace() && *c != '-' && *c != '_').collect::<String>().to_uppercase()
}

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

pub(super) fn por_classificacao(
    base: &Base,
    sigla: &str,
    c: &Linha,
    ncm: Option<&str>,
    nbs: Option<&str>,
    data: &str,
) -> Result<(), Falha> {
    let (ncm, nbs) = (preenchido(ncm), preenchido(nbs));
    let dfe = normalizar(sigla);
    let oficial = SIGLAS.iter().copied().find(|s| normalizar(s) == dfe).unwrap_or(sigla);
    let id = c.s("id");
    let compativel = base
        .por("tiposDfeClassificacoes", id)
        .filter(|v| v.vigente(data))
        .any(|v| base.todas("tiposDfe").any(|t| t.s("id") == v.s("tipoDfe") && normalizar(t.s("sigla")) == dfe));
    let nfe = matches!(dfe.as_str(), "NFE" | "NFCE");
    let nfse = dfe == "NFSE";
    let (tem_ncm, tem_nbs) = (tem_anexo(base, NCM, id, data), tem_anexo(base, NBS, id, data));
    let exige = if !compativel {
        (false, false)
    } else if c.s("codigo") == "200038" {
        (nfe, nfse)
    } else if nfse {
        (tem_ncm, tem_nbs)
    } else {
        (nfe && tem_ncm, false)
    };
    let informado = if ncm.is_some() {
        Some("ncm")
    } else if nbs.is_some() {
        Some("nbs")
    } else {
        None
    };
    let incompativel = |nome: &str| {
        let mensagem =
            format!("{nome} não permitida para a Classificação Tributária de código {} no tipo de documento {oficial}", c.s("codigo"));
        falha("VSN-045", informado, mensagem)
    };
    match exige {
        (true, false) => {
            if nbs.is_some() {
                return incompativel("NBS");
            }
            exigir(base, NCM, ncm.unwrap_or(""), c, data)
        }
        (false, true) => {
            if ncm.is_some() {
                return incompativel("NCM");
            }
            exigir(base, NBS, nbs.unwrap_or(""), c, data)
        }
        (true, true) => match (ncm, nbs) {
            (Some(n), _) => exigir(base, NCM, n, c, data),
            (None, Some(n)) => exigir(base, NBS, n, c, data),
            (None, None) => {
                let codigo = c.s("codigo");
                let mensagem =
                    format!("A Classificação Tributária de código {codigo} exige NCM ou NBS completo para o tipo de documento {oficial}");
                falha("VSN-044", None, mensagem)
            }
        },
        (false, false) => match (ncm, nbs) {
            (None, None) => Ok(()),
            (Some(_), _) if nfse => incompativel("NCM"),
            (_, Some(_)) if nfe => incompativel("NBS"),
            _ if nfe || nfse => Ok(()),
            (Some(n), _) => aplicavel(base, NCM, n, c, data),
            (None, Some(n)) => aplicavel(base, NBS, n, c, data),
        },
    }
}
