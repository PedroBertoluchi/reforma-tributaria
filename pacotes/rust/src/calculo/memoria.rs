use super::*;

pub(super) fn memoria(base: &Base, classificacao: &Linha, data: &str, valores: &[(&str, String)]) -> R<String> {
    let id = classificacao.s("id");
    let fundamento = vigente(base, "fundamentacoes", id, data)
        .ok_or_else(|| base.erro("FundamentacaoClassificacaoNaoEncontrada", "MESSAGE", &[id, data]))?;
    let texto = classificacao.s("memoriaCalculo");
    if texto.trim().is_empty() {
        return Ok("Texto de memória de cálculo não encontrado".into());
    }
    let mut saida = String::new();
    let mut resto = texto;
    while let Some((antes, depois)) = resto.split_once('[') {
        let Some((nome, cauda)) = depois.split_once(']') else { break };
        saida.push_str(antes);
        if nome == "norma" {
            saida.push_str(fundamento.s("textoCurto"));
        } else {
            saida.push_str(valores.iter().find(|(n, _)| *n == nome).map_or("", |(_, v)| v));
        }
        resto = cauda;
    }
    saida.push_str(resto);
    Ok(saida)
}

pub(super) fn texto_memoria(x: &Contexto, c: &Linha, t: &Linha, p: Option<&Parcela>, item: &Item) -> R<String> {
    let moeda_br = |v: &Decimal| v.brasileiro(2, 2);
    let taxa = |v: Option<&Decimal>| v.cloned().unwrap_or_default().brasileiro(2, 4);
    let informada = item.base_calculo.clone().unwrap_or_default();
    let diferimento = p.and_then(|p| p.diferimento.as_ref());
    let valores = [
        ("tratamento", t.s("descricao").to_string()),
        ("base_calculo", moeda_br(p.map_or(&informada, |p| &p.base))),
        ("aliquota_ad_valorem", taxa(p.map(|p| &p.aliquota))),
        ("aliquota_ad_rem", taxa(p.and_then(|p| p.mono.padrao.as_ref()).map(|m| &m.1))),
        ("quantidade", item.quantidade.clone().unwrap_or_else(Decimal::um).texto()),
        ("unidade", item.unidade.clone().unwrap_or_else(|| "UN".into())),
        ("percentual_reducao", taxa(p.and_then(|p| p.reducao.as_ref()).map(|r| &r.0))),
        ("percentual_diferimento", taxa(diferimento.map(|d| &d.0))),
        ("valor_diferimento", moeda_br(&diferimento.map(|d| d.1.clone()).unwrap_or_default())),
        ("aliquota_desoneracao", taxa(None)),
        ("montante_desoneracao", moeda_br(&zero())),
    ];
    memoria(x.base, c, x.data, &valores)
}
