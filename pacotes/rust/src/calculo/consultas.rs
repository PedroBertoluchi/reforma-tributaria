use super::*;

pub(super) fn vigente<'a>(base: &'a Base, tabela: &str, chave: &str, data: &str) -> Option<Linha<'a>> {
    base.por(tabela, chave).find(|l| l.vigente(data))
}

pub(super) fn situacao<'a>(base: &'a Base, cst: &str, tributo: u8, data: &str) -> Option<Linha<'a>> {
    base.por("tributosSituacoes", &tributo.to_string())
        .filter(|v| v.vigente(data))
        .filter_map(|v| vigente(base, "situacoesTributarias", v.s("situacao"), data))
        .find(|s| s.s("cst") == cst)
}

pub(super) struct Classificacao<'a> {
    pub(super) linha: Linha<'a>,
    pub(super) situacao: Linha<'a>,
}

pub(super) fn classificacao<'a>(base: &'a Base, codigo: &str, tributo: u8, data: &str) -> R<Classificacao<'a>> {
    let nome = if tributo == IS { "Imposto Seletivo" } else { "CBS e IBS" };
    base.por("classificacoes", codigo)
        .filter(|c| c.vigente(data))
        .find_map(|c| {
            let s = vigente(base, "situacoesTributarias", c.s("situacao"), data)?;
            let vinculo =
                base.por("tributosSituacoes", &tributo.to_string()).any(|v| v.s("situacao") == c.s("situacao") && v.vigente(data));
            let ativo = vigente(base, "tributos", &tributo.to_string(), data).is_some();
            (vinculo && ativo).then_some(Classificacao { linha: c, situacao: s })
        })
        .ok_or_else(|| base.erro("ClassificacaoTributariaNaoEncontrada", "MESSAGE1", &[codigo, data, nome]))
}

pub(super) fn tratamento<'a>(base: &'a Base, classificacao: &Linha, data: &str) -> R<Linha<'a>> {
    let id = classificacao.s("id");
    let vinculo = vigente(base, "tratamentosClassificacoes", id, data)
        .ok_or_else(|| base.erro("TratamentoClassificacaoNaoEncontrado", "MESSAGE", &[id, data]))?;
    base.por("tratamentos", vinculo.s("tratamento"))
        .next()
        .ok_or_else(|| base.erro("TratamentoTributarioNaoEncontrado", "MESSAGE", &[vinculo.s("tratamento")]))
}

pub(super) fn prefixos(codigo: &str) -> impl Iterator<Item = &str> {
    (1..=codigo.len()).rev().filter_map(move |n| codigo.get(..n))
}

pub(super) fn excecao(base: &Base, tabela: &str, campo: &str, vinculo: &str, codigo: &str, data: &str) -> bool {
    base.todas(tabela).any(|e| e.s("vinculo") == vinculo && codigo.starts_with(e.s(campo)) && e.vigente(data))
}

fn vinculadas<'a, 'b>(
    base: &'a Base,
    produto: (&'b str, &'b str, &'b str, &'b str),
    codigo: &'b str,
    tributo: u8,
    data: &'b str,
) -> impl Iterator<Item = Linha<'a>> {
    let (tabela, aliquotas, excecoes, campo) = produto;
    let nomenclatura = if campo == "ncm" { "ncm" } else { "nbs" };
    let existe = base.por(nomenclatura, codigo).next().is_some();
    let tributo = tributo.to_string();
    prefixos(codigo).filter(move |_| existe).flat_map(move |p| {
        let tributo = tributo.clone();
        base.por(tabela, p).filter(|a| a.vigente(data)).filter_map(move |a| {
            let dados = base.todas(aliquotas).find(|x| x.s("id") == a.s("aliquota"))?;
            (dados.s("tributo") == tributo
                && !excecao(base, excecoes, campo, a.s("id"), codigo, data)
                && !excecao(base, excecoes, campo, a.s("id"), p, data))
            .then_some(dados)
        })
    })
}

pub(super) fn aliquota_produto<'a>(
    base: &'a Base,
    produto: (&str, &str, &str, &str),
    codigo: &str,
    tributo: u8,
    data: &str,
) -> Option<Linha<'a>> {
    vinculadas(base, produto, codigo, tributo, data).next()
}

pub(super) fn aliquota_de_servico<'a>(
    base: &'a Base,
    nbs: &str,
    tributo: u8,
    classificacao: Option<&str>,
    data: &str,
) -> R<Option<Linha<'a>>> {
    let mut achadas = vinculadas(base, SERVICO, nbs, tributo, data).filter(|a| classificacao.is_none_or(|c| a.s("classificacao") == c));
    let primeira = achadas.next();
    if achadas.next().is_some() {
        return Err(multiplos(base));
    }
    Ok(primeira)
}

pub(super) fn multiplos(base: &Base) -> ErroDeCalculo {
    base.erro("ErroGenericoValidacao", "Consulta retornou múltiplos valores quando apenas um era esperado.", &[])
}

pub(super) const AD_VALOREM: (&str, &str, &str, &str) =
    ("aliquotasAdValoremProduto", "aliquotasAdValorem", "excecoesAdValoremProduto", "ncm");
pub(super) const AD_REM: (&str, &str, &str, &str) = ("aliquotasAdRemProduto", "aliquotasAdRem", "excecoesAdRemProduto", "ncm");
pub(super) const SERVICO: (&str, &str, &str, &str) = ("aliquotasAdValoremServico", "aliquotasAdValorem", "excecoesAdValoremServico", "nbs");

pub(super) fn tem_anexo(base: &Base, tabela: &str, id: &str, data: &str) -> bool {
    base.por(tabela, id).any(|a| a.vigente(data))
}
