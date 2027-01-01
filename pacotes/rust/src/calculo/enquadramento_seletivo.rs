use super::INICIO_DAS_ALIQUOTAS_NOMINAIS;
use super::aliquotas_da_base::{
    AD_REM, AD_VALOREM, AliquotaDaBase, SERVICO, VinculoDeAliquota, aliquota_de_produto, aliquota_de_servico,
};
use super::documento::Documento;
use super::enquadramento::{ClassificacaoVigente, Enquadramento, classificacao, situacao, tratamento, verificar_cst};
use super::item::em_branco;
use super::sessao::Contexto;
use crate::decimal::Decimal;
use crate::entrada::so_espacos;
use crate::entrada::{ItemLido, SeletivoLido};
use crate::erro::{ErroDeCalculo, NULO_DO_JAVA, Resultado};
use crate::nomenclatura::Nomenclatura;
use crate::tributo::Tributo;

pub(super) struct AliquotaSeletivo {
    pub(super) ad_valorem: Option<Decimal>,
    pub(super) ad_rem: Option<Decimal>,
}

pub(super) struct SeletivoEnquadrado<'a> {
    pub(super) enquadramento: Enquadramento<'a>,
    pub(super) aliquota: AliquotaSeletivo,
}

struct CodigoDoItem<'a> {
    nomenclatura: Nomenclatura,
    codigo: &'a str,
}

pub(super) fn enquadrar_seletivo<'a>(
    contexto: &Contexto<'a>,
    item: &ItemLido,
    documento: Option<&Documento>,
) -> Resultado<Option<SeletivoEnquadrado<'a>>> {
    let classificacao_vigente = classificacao_do_seletivo(contexto, item)?;
    let aliquota = aliquota_seletivo(contexto, item)?;
    validar_incidencia_do_seletivo(contexto, item, documento, aliquota.as_ref())?;
    let Some(aliquota) = aliquota else { return Ok(None) };
    let (Some(informado), Some(classificacao_vigente)) = (&item.seletivo, classificacao_vigente) else {
        return Err(seletivo_nao_informado(contexto, item));
    };
    validar_medidas_do_seletivo(contexto, item, informado, &aliquota)?;
    let classificacao = classificacao_vigente.linha;
    let tratamento = tratamento(contexto.base, classificacao, contexto.data)?;
    Ok(Some(SeletivoEnquadrado { enquadramento: Enquadramento { classificacao, tratamento }, aliquota }))
}

fn classificacao_do_seletivo<'a>(
    contexto: &Contexto<'a>,
    item: &ItemLido,
) -> Resultado<Option<ClassificacaoVigente<'a>>> {
    let Some(seletivo) = &item.seletivo else { return Ok(None) };
    let (base, data, cst) = (contexto.base, contexto.data, seletivo.selecao.cst.as_str());
    if situacao(base, cst, Tributo::Seletivo, data).is_none() {
        let argumentos = [cst, data, Tributo::Seletivo.descricao()];
        return Err(base.recusa("SituacaoTributariaNaoEncontrada", &argumentos));
    }
    let declarada = classificacao(base, &seletivo.selecao.classificacao, Tributo::Seletivo, data)?;
    verificar_cst(base, &declarada, cst, Tributo::Seletivo)?;
    Ok(Some(declarada))
}

fn aliquota_seletivo(contexto: &Contexto, item: &ItemLido) -> Resultado<Option<AliquotaSeletivo>> {
    let informadas = item.seletivo.as_ref().and(item.aliquotas.as_ref());
    let mut ad_valorem = informadas.and_then(|aliquotas| aliquotas.seletivo_ad_valorem.clone());
    let mut ad_rem = informadas.and_then(|aliquotas| aliquotas.seletivo_ad_rem.clone());
    if ad_rem.is_some()
        && item.seletivo.as_ref().is_some_and(|seletivo| seletivo.unidade.as_deref().is_none_or(so_espacos))
    {
        let mensagem = "A unidade de medida do Imposto Seletivo deve ser informada quando a alíquota ad rem é \
                        informada pelo usuário";
        return Err(contexto.base.recusa_generica(mensagem));
    }
    if let Some(ncm) = item.ncm.as_deref().filter(|ncm| ncm.len() == Nomenclatura::Ncm.tamanho()) {
        ad_valorem = ad_valorem.or_else(|| valor_do_produto(contexto, &AD_VALOREM, ncm));
        ad_rem = ad_rem.or_else(|| valor_do_produto(contexto, &AD_REM, ncm));
    } else if let Some(nbs) = item.nbs.as_deref().filter(|nbs| nbs.len() == Nomenclatura::Nbs.tamanho())
        && ad_valorem.is_none()
    {
        let linha = aliquota_de_servico(contexto, nbs, Tributo::Seletivo, None)?;
        ad_valorem = linha.and_then(|linha| linha.valor.clone());
    }
    Ok((ad_valorem.is_some() || ad_rem.is_some()).then_some(AliquotaSeletivo { ad_valorem, ad_rem }))
}

fn valor_do_produto<A: AliquotaDaBase>(
    contexto: &Contexto,
    vinculo: &VinculoDeAliquota<A>,
    ncm: &str,
) -> Option<Decimal> {
    aliquota_de_produto(contexto, vinculo, ncm, Tributo::Seletivo).and_then(|linha| linha.valor().cloned())
}

fn tem_seletivo<A: AliquotaDaBase>(contexto: &Contexto, vinculo: &VinculoDeAliquota<A>, codigo: &str) -> bool {
    aliquota_de_produto(contexto, vinculo, codigo, Tributo::Seletivo).is_some()
}

fn codigo_do_item(item: &ItemLido) -> CodigoDoItem<'_> {
    match item.ncm.as_deref().filter(|ncm| !em_branco(Some(ncm))) {
        Some(codigo) => CodigoDoItem { nomenclatura: Nomenclatura::Ncm, codigo },
        None => CodigoDoItem { nomenclatura: Nomenclatura::Nbs, codigo: item.nbs.as_deref().unwrap_or(NULO_DO_JAVA) },
    }
}

fn recusa_do_codigo(contexto: &Contexto, item: &ItemLido, excecao: &str) -> ErroDeCalculo {
    let CodigoDoItem { nomenclatura, codigo } = codigo_do_item(item);
    contexto.base.recusa(excecao, &[nomenclatura.nome(), codigo, contexto.data])
}

fn seletivo_nao_informado(contexto: &Contexto, item: &ItemLido) -> ErroDeCalculo {
    recusa_do_codigo(contexto, item, "ImpostoSeletivoNaoInformado")
}

fn incide_seletivo(contexto: &Contexto, item: &ItemLido) -> bool {
    let ncm = item.ncm.as_deref().filter(|ncm| ncm.len() == Nomenclatura::Ncm.tamanho());
    let nbs = item.nbs.as_deref().filter(|nbs| nbs.len() == Nomenclatura::Nbs.tamanho());
    match (ncm, nbs) {
        (Some(ncm), _) => tem_seletivo(contexto, &AD_VALOREM, ncm) || tem_seletivo(contexto, &AD_REM, ncm),
        (None, Some(nbs)) => tem_seletivo(contexto, &SERVICO, nbs),
        (None, None) => false,
    }
}

fn validar_incidencia_do_seletivo(
    contexto: &Contexto,
    item: &ItemLido,
    documento: Option<&Documento>,
    aliquota: Option<&AliquotaSeletivo>,
) -> Resultado<()> {
    if let Some(documento) = documento.filter(|documento| aliquota.is_some() && !documento.de_mercadoria) {
        let CodigoDoItem { nomenclatura, codigo } = codigo_do_item(item);
        let argumentos = [documento.tipo.as_str(), nomenclatura.nome(), codigo];
        return Err(contexto.base.recusa("ImpostoSeletivoNaoAdmitidoTipoDfe", &argumentos));
    }
    if aliquota.is_some() || contexto.data < INICIO_DAS_ALIQUOTAS_NOMINAIS || !incide_seletivo(contexto, item) {
        return Ok(());
    }
    Err(match item.seletivo {
        None => seletivo_nao_informado(contexto, item),
        Some(_) => recusa_do_codigo(contexto, item, "AliquotaImpostoSeletivoNaoInformada"),
    })
}

fn validar_medidas_do_seletivo(
    contexto: &Contexto,
    item: &ItemLido,
    informado: &SeletivoLido,
    aliquota: &AliquotaSeletivo,
) -> Resultado<()> {
    let recusar = |mensagem| Err(contexto.base.recusa_generica(mensagem));
    let zero = Decimal::default();
    if aliquota.ad_rem.is_some() {
        match &informado.quantidade {
            None => return recusar("A quantidade do Imposto Seletivo deve ser informada para alíquota ad rem"),
            Some(quantidade) if *quantidade <= zero => {
                return recusar("A quantidade do Imposto Seletivo deve ser maior do que zero para alíquota ad rem");
            }
            Some(_) => {}
        }
        if informado.unidade.is_none() {
            return recusar("A unidade de medida do Imposto Seletivo deve ser informada para alíquota ad rem");
        }
    }
    if item.quantidade.as_ref().is_some_and(|quantidade| *quantidade <= zero) {
        return recusar("A quantidade do item deve ser maior do que zero");
    }
    Ok(())
}
