use super::documento::Documento;
use super::enquadramento_seletivo::{SeletivoEnquadrado, enquadrar_seletivo};
use super::nomenclatura::{informada, validar_nomenclatura};
use super::sessao::Contexto;
use crate::entrada::{ItemLido, SelecaoLida};
use crate::erro::Resultado;
use crate::tabelas::{Base, ClassificacaoTributaria, SituacaoTributaria, Tratamento, Vigente};
use crate::tributo::Tributo;

pub(super) struct Enquadramento<'a> {
    pub(super) classificacao: &'a ClassificacaoTributaria,
    pub(super) tratamento: &'a Tratamento,
}

pub(super) struct Enquadramentos<'a> {
    pub(super) principal: Enquadramento<'a>,
    pub(super) desonerado: Option<Enquadramento<'a>>,
    pub(super) seletivo: Option<SeletivoEnquadrado<'a>>,
}

pub(super) struct ClassificacaoVigente<'a> {
    pub(super) linha: &'a ClassificacaoTributaria,
    situacao: &'a SituacaoTributaria,
}

pub(super) fn situacao<'a>(base: &'a Base, cst: &str, tributo: Tributo, data: &str) -> Option<&'a SituacaoTributaria> {
    base.tabelas
        .tributos_situacoes
        .por(tributo.id())
        .filter(|vinculo| vinculo.vigente(data))
        .filter_map(|vinculo| base.tabelas.situacoes_tributarias.vigente(&vinculo.situacao, data))
        .find(|situacao| situacao.cst == cst)
}

pub(super) fn classificacao<'a>(
    base: &'a Base,
    codigo: &str,
    tributo: Tributo,
    data: &str,
) -> Resultado<ClassificacaoVigente<'a>> {
    base.tabelas
        .classificacoes
        .por(codigo)
        .filter(|linha| linha.vigente(data))
        .find_map(|linha| {
            let situacao = base.tabelas.situacoes_tributarias.vigente(&linha.situacao, data)?;
            let vinculada = base
                .tabelas
                .tributos_situacoes
                .por(tributo.id())
                .any(|vinculo| vinculo.situacao == linha.situacao && vinculo.vigente(data));
            let ativo = base.tabelas.tributos.vigente(tributo.id(), data).is_some();
            (vinculada && ativo).then_some(ClassificacaoVigente { linha, situacao })
        })
        .ok_or_else(|| {
            let argumentos = [codigo, data, tributo.descricao()];
            base.erro("ClassificacaoTributariaNaoEncontrada", "MESSAGE1", &argumentos)
        })
}

pub(super) fn tratamento<'a>(
    base: &'a Base,
    classificacao: &ClassificacaoTributaria,
    data: &str,
) -> Resultado<&'a Tratamento> {
    let id = classificacao.id.as_str();
    let vinculo = base
        .tabelas
        .tratamentos_classificacoes
        .vigente(id, data)
        .ok_or_else(|| base.recusa("TratamentoClassificacaoNaoEncontrado", &[id, data]))?;
    base.tabelas
        .tratamentos
        .por(&vinculo.tratamento)
        .next()
        .ok_or_else(|| base.recusa("TratamentoTributarioNaoEncontrado", &[&vinculo.tratamento]))
}

pub(super) fn verificar_cst(
    base: &Base,
    classificacao: &ClassificacaoVigente,
    cst: &str,
    item: &ItemLido,
    tributo: Tributo,
) -> Resultado<()> {
    let informada = informada(item);
    let livre = tributo != Tributo::Seletivo && informada.ncm.is_none() && informada.nbs.is_none();
    if livre || classificacao.situacao.cst == cst {
        return Ok(());
    }
    let argumentos = [classificacao.linha.codigo.as_str(), cst, tributo.descricao()];
    Err(base.recusa("ClassificacaoTributariaNaoVinculadaSituacaoTributaria", &argumentos))
}

pub(super) fn enquadrar<'a>(
    contexto: &Contexto<'a>,
    item: &ItemLido,
    documento: Option<&Documento>,
) -> Resultado<Enquadramentos<'a>> {
    let declarado = enquadrar_selecao(contexto, &item.selecao, item, documento)?;
    let (principal, desonerado) = match tributacao_regular(contexto, &declarado, item, documento)? {
        Some(regular) => (regular, Some(declarado)),
        None => (declarado, None),
    };
    validar_nomenclatura(contexto, principal.classificacao, item, documento)?;
    let seletivo = enquadrar_seletivo(contexto, item, documento)?;
    Ok(Enquadramentos { principal, desonerado, seletivo })
}

fn classificacao_vinculada<'a>(
    contexto: &Contexto<'a>,
    selecao: &SelecaoLida,
    item: &ItemLido,
    documento: Option<&Documento>,
) -> Resultado<ClassificacaoVigente<'a>> {
    let declarada = classificacao(contexto.base, &selecao.classificacao, Tributo::Cbs, contexto.data)?;
    verificar_cst(contexto.base, &declarada, &selecao.cst, item, Tributo::Cbs)?;
    if let Some(documento) = documento {
        documento.exigir_vinculo(contexto, declarada.linha)?;
    }
    Ok(declarada)
}

fn enquadrar_selecao<'a>(
    contexto: &Contexto<'a>,
    selecao: &SelecaoLida,
    item: &ItemLido,
    documento: Option<&Documento>,
) -> Resultado<Enquadramento<'a>> {
    let classificacao = classificacao_vinculada(contexto, selecao, item, documento)?.linha;
    let tratamento = tratamento(contexto.base, classificacao, contexto.data)?;
    Ok(Enquadramento { classificacao, tratamento })
}

fn tributacao_regular<'a>(
    contexto: &Contexto<'a>,
    declarado: &Enquadramento,
    item: &ItemLido,
    documento: Option<&Documento>,
) -> Resultado<Option<Enquadramento<'a>>> {
    let base = contexto.base;
    if !declarado.tratamento.exige_tributacao_regular {
        if let (Some(regular), Some(documento)) = (&item.regular, documento) {
            let nao_exigida = classificacao(base, &regular.classificacao, Tributo::Cbs, contexto.data)?;
            documento.exigir_vinculo(contexto, nao_exigida.linha)?;
        }
        return Ok(None);
    }
    let Some(regular) = &item.regular else {
        let argumentos = [item.selecao.classificacao.as_str(), &item.selecao.cst];
        return Err(base.recusa("TributacaoRegularNaoInformada", &argumentos));
    };
    let enquadrado = enquadrar_selecao(contexto, regular, item, documento)?;
    if enquadrado.tratamento.incompativel_com_suspensao {
        return Err(base.recusa("IncompatibilidadeSuspensao", &[&regular.classificacao, &regular.cst]));
    }
    Ok(Some(enquadrado))
}
