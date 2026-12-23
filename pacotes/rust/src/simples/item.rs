use super::aliquotas::ParDeAliquotas;
use super::atividade::{Atividade, atividade, codigo_atividade, motivo};
use super::campos::{aparado, informado};
use super::classificacao::{Classificada, classificar, nao_implementado};
use super::coletor::{ALIQUOTA_CBS, ALIQUOTA_IBS, BASE_DE_CALCULO, Coletor, EstadoDoItem, IMPOSTO_SELETIVO};
use super::conta::{Insumo, Tributos, calcular, sem_calculo};
use super::entrada::ItemLido;
use super::escolha::MotivoDaEscolha;
use super::nomenclatura;
use super::operacao::{Contexto, Fonte};
use super::resolucao::{AliquotasResolvidas, Exigencia, Resolucao, aliquotas_da_linha};
use crate::decimal::Decimal;
use crate::json::Json;
use crate::saida::objeto;
use crate::serializacao::Serializavel;
use crate::tabelas::TipoDeReceita;

pub(super) struct Processado {
    pub(super) numero: i64,
    pub(super) objeto: Json,
    pub(super) resolucao: Option<Json>,
    pub(super) tributos: Option<Tributos>,
}

impl Processado {
    fn recusado(numero: i64, coletor: Coletor, resolucao: Option<Json>) -> Self {
        let objeto = objeto(vec![
            ("nObj", Some(Json::Num(numero.to_string()))),
            ("estadoItem", Some(Json::texto(coletor.estado.codigo()))),
            ("erros", Some(coletor.erros.escrever())),
        ]);
        Self { numero, objeto, resolucao, tributos: None }
    }
}

struct ValoresLidos<'a> {
    base_calculo: Option<Decimal>,
    seletivo: Option<Decimal>,
    receita: Option<&'a TipoDeReceita>,
}

pub(super) fn processar(contexto: &Contexto, fonte: &Fonte, item: &ItemLido, indice: usize) -> Processado {
    let mut coletor = Coletor::novo(contexto, indice);
    let numero = item.numero.map_or_else(|| i64::try_from(indice).unwrap_or(i64::MAX).saturating_add(1), i64::from);
    if item.numero.is_none() {
        coletor.erro("VSN-010", "numero", "O número do item é obrigatório.");
    }
    let classificacao = informado(&item.classificacao).map(aparado);
    if let Some(codigo) = classificacao.filter(|codigo| nao_implementado(contexto, codigo)) {
        coletor.nao_implementado(codigo);
        let resolucao = resolucao_nao_implementada(contexto, fonte, item);
        return Processado::recusado(numero, coletor, resolucao);
    }
    let valores = ler_valores(contexto, item, &mut coletor);
    let atividade = contexto
        .regime
        .in_calcula_tributos
        .then(|| atividade(contexto, &item.atividade, valores.receita, &mut coletor));
    let AliquotasResolvidas { aliquotas, resolucao } = atividade
        .as_ref()
        .map(|atividade| resolver_aliquotas(fonte, item, atividade, valores.receita, &mut coletor))
        .unwrap_or_default();
    if !coletor.erros.is_empty() {
        return Processado::recusado(numero, coletor, resolucao);
    }
    let (Some(receita), Some(base_calculo)) = (valores.receita, valores.base_calculo) else {
        coletor.falha_tecnica();
        return Processado::recusado(numero, coletor, resolucao);
    };
    let insumo = Insumo {
        regime: contexto.regime,
        receita,
        base_calculo: &base_calculo,
        seletivo: valores.seletivo.as_ref(),
        aliquotas,
        compra: contexto.compra.as_ref(),
        casas: contexto.casas,
    };
    calcular_item(contexto, numero, &insumo, atividade.as_ref(), resolucao)
}

fn resolucao_nao_implementada(contexto: &Contexto, fonte: &Fonte, item: &ItemLido) -> Option<Json> {
    matches!(fonte, Fonte::Linha(_)).then(|| {
        let atividade = codigo_atividade(contexto, &item.atividade);
        Resolucao::sem_escolha(atividade.as_deref(), MotivoDaEscolha::ItemNaoImplementado).json(item.numero)
    })
}

fn ler_valores<'a>(contexto: &Contexto<'a>, item: &ItemLido, coletor: &mut Coletor) -> ValoresLidos<'a> {
    let ncm_zero = contexto.tipo_de_documento.ncm_zero;
    let informada = nomenclatura::informada(item.ncm.as_deref(), item.nbs.as_deref(), ncm_zero);
    let base_calculo = coletor.valor(&item.base_calculo, &BASE_DE_CALCULO);
    let estrutura = coletor.nomenclatura(nomenclatura::estrutura(contexto.nucleo, informada, &contexto.data));
    let seletivo = if contexto.admite_seletivo {
        coletor.valor(&item.seletivo, &IMPOSTO_SELETIVO)
    } else {
        coletor.seletivo_nao_admitido(&item.seletivo);
        None
    };
    let classificada = classificar(contexto, &item.classificacao, coletor);
    if let Some(Classificada { classificacao, .. }) = classificada.filter(|_| estrutura && coletor.erros.is_empty()) {
        coletor.nomenclatura(nomenclatura::por_classificacao(contexto, classificacao, informada));
    }
    let receita = classificada.and_then(|classificada| classificada.receita);
    ValoresLidos { base_calculo, seletivo, receita }
}

fn resolver_aliquotas(
    fonte: &Fonte,
    item: &ItemLido,
    atividade: &Atividade,
    receita: Option<&TipoDeReceita>,
    coletor: &mut Coletor,
) -> AliquotasResolvidas {
    let cbs = matches!(atividade, Atividade::Conhecida(conhecida) if conhecida.admissivel)
        && receita.is_some_and(|receita| receita.in_exige_aliquota);
    let exigencia = Exigencia { cbs, ibs: cbs && coletor.contexto.regime.gera_ibs() };
    match fonte {
        Fonte::Informadas => {
            let aliquotas = ParDeAliquotas {
                p_cbs: coletor.aliquota(&item.p_cbs, exigencia.cbs, &ALIQUOTA_CBS),
                p_ibs: coletor.aliquota(&item.p_ibs, exigencia.ibs, &ALIQUOTA_IBS),
            };
            AliquotasResolvidas { aliquotas, resolucao: None }
        }
        Fonte::Linha(linha) => aliquotas_da_linha(item, atividade, exigencia, linha, coletor),
        Fonte::Nenhuma => AliquotasResolvidas::default(),
    }
}

fn calcular_item(
    contexto: &Contexto,
    numero: i64,
    insumo: &Insumo,
    atividade: Option<&Atividade>,
    resolucao: Option<Json>,
) -> Processado {
    let razao = match atividade {
        Some(atividade) => motivo(contexto, atividade),
        None => Some(contexto.catalogo.motivo("REGIME_SOMENTE_RECEITA", &[])),
    };
    let (estado, calculo) = match razao {
        Some(_) => (EstadoDoItem::NaoCalculado, sem_calculo(insumo)),
        None => (EstadoDoItem::Calculado, calcular(insumo)),
    };
    let objeto = objeto(vec![
        ("nObj", Some(Json::Num(numero.to_string()))),
        ("estadoItem", Some(Json::texto(estado.codigo()))),
        ("motivoEstado", razao),
        ("tribCalc", Some(calculo.trib_calc)),
    ]);
    Processado { numero, objeto, resolucao, tributos: Some(calculo.tributos) }
}
