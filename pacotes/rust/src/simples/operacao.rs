use super::aliquotas::Linhas;
use super::campos::numero;
use super::catalogo::Catalogo;
use super::conta::Compra;
use super::entrada::OperacaoLida;
use super::escolha::Fatos;
use super::regime::{RegimeInformado, Vocabulario};
use super::validacao::Validacao;
use crate::Violacao;
use crate::tabelas::{Base, DocumentoDoCalculo, RegimeDeApuracao, Vigente};

pub(super) struct TipoDeDocumento {
    pub(super) sigla: String,
    pub(super) ncm_zero: bool,
}

pub(super) struct Contexto<'a> {
    pub(super) nucleo: &'a Base,
    pub(super) catalogo: &'a Catalogo,
    pub(super) data: String,
    pub(super) tp_doc: i32,
    pub(super) regime: &'a RegimeDeApuracao,
    pub(super) compra: Option<Compra>,
    pub(super) vocabulario: Option<Vocabulario>,
    pub(super) admite_seletivo: bool,
    pub(super) casas: Option<i64>,
    pub(super) tipo_de_documento: TipoDeDocumento,
}

pub(super) struct LinhaDoContribuinte {
    pub(super) aliquotas: Linhas,
    pub(super) fatos: Fatos,
}

pub(super) enum Fonte {
    Informadas,
    Linha(LinhaDoContribuinte),
    Nenhuma,
}

pub(super) struct Preparo<'a> {
    pub(super) contexto: Contexto<'a>,
    pub(super) fonte: Fonte,
    pub(super) avisos: Vec<String>,
}

fn tipo_de_documento(base: &Base, documento: &DocumentoDoCalculo, data: &str) -> TipoDeDocumento {
    let mut tipos = base.tabelas.tipos_dfe.todas();
    let tipo = tipos.find(|tipo| tipo.id == documento.tpdf_id && tipo.vigente(data));
    TipoDeDocumento {
        sigla: tipo.map(|tipo| tipo.sigla.clone()).unwrap_or_default(),
        ncm_zero: tipo.is_some_and(|tipo| tipo.permite_ncm_zero),
    }
}

pub(super) fn assistido<'a>(
    nucleo: &'a Base,
    catalogo: &'a Catalogo,
    operacao: &OperacaoLida,
) -> Result<Preparo<'a>, Vec<Violacao>> {
    let mut validacao = Validacao::nova(catalogo);
    validacao.identificacao(operacao);
    let data = validacao.data(operacao);
    let documento = validacao.documento(nucleo, operacao, data.as_deref());
    validacao.regime_assistido(operacao);
    validacao.ente(operacao);
    validacao.itens(operacao);
    let (Some(data), Some(documento), Some(crt), true) = (data, documento, numero(&operacao.crt), validacao.aceita())
    else {
        return Err(validacao.recusar());
    };
    let informado = RegimeInformado { crt: Some(crt), tp_regime: (crt == 3).then_some(2), ..Default::default() };
    let Some(apuracao) = informado.apuracao(catalogo, Vocabulario::Crt, &data) else {
        validacao.sem_regime_vigente(operacao, &data);
        return Err(validacao.recusar());
    };
    let Ok(compra) = validacao.compra(operacao, &data) else { return Err(validacao.recusar()) };
    let contexto = Contexto {
        nucleo,
        catalogo,
        tipo_de_documento: tipo_de_documento(nucleo, documento.linha, &data),
        data,
        tp_doc: documento.tp_doc,
        regime: apuracao,
        compra,
        vocabulario: None,
        admite_seletivo: true,
        casas: None,
    };
    Ok(Preparo { contexto, fonte: Fonte::Informadas, avisos: Vec::new() })
}

pub(super) fn nao_assistido<'a>(
    nucleo: &'a Base,
    catalogo: &'a Catalogo,
    operacao: &OperacaoLida,
) -> Result<Preparo<'a>, Vec<Violacao>> {
    let mut validacao = Validacao::nova(catalogo);
    validacao.identificacao(operacao);
    let data = validacao.data(operacao);
    validacao.ente(operacao);
    validacao.itens(operacao);
    let documento = validacao.documento(nucleo, operacao, data.as_deref());
    if let Some(documento) = &documento {
        validacao.validar_vocabulario(operacao, Vocabulario::de(documento.linha));
        validacao.validar_maximo_de_itens(operacao, documento.linha);
    }
    let (Some(data), Some(documento), true) = (data, documento, validacao.aceita()) else {
        return Err(validacao.recusar());
    };
    let vocabulario = Vocabulario::de(documento.linha);
    let informado = RegimeInformado::ler(operacao);
    let Some(apuracao) = informado.apuracao(catalogo, vocabulario, &data) else {
        validacao.fora_do_escopo(vocabulario, informado, &data);
        return Err(validacao.recusar());
    };
    let Ok(compra) = validacao.compra(operacao, &data) else { return Err(validacao.recusar()) };
    let fonte = resolver_fonte(validacao, operacao, apuracao, informado)?;
    let avisos = avisos_do_regime(apuracao, &fonte, vocabulario, informado);
    let contexto = Contexto {
        nucleo,
        catalogo,
        tipo_de_documento: tipo_de_documento(nucleo, documento.linha, &data),
        data,
        tp_doc: documento.tp_doc,
        regime: apuracao,
        compra,
        vocabulario: Some(vocabulario),
        admite_seletivo: documento.linha.in_admite_is,
        casas: documento.linha.casas_aliquota_calculo,
    };
    Ok(Preparo { contexto, fonte, avisos })
}

fn resolver_fonte(
    mut validacao: Validacao,
    operacao: &OperacaoLida,
    apuracao: &RegimeDeApuracao,
    informado: RegimeInformado,
) -> Result<Fonte, Vec<Violacao>> {
    if !apuracao.in_calcula_tributos {
        return Ok(Fonte::Nenhuma);
    }
    let Some(efetivas) = &operacao.efetivas else {
        validacao.linha_de_aliquotas_ausente();
        return Err(validacao.recusar());
    };
    let aliquotas = Linhas::ler(validacao.catalogo, efetivas)?;
    Ok(Fonte::Linha(LinhaDoContribuinte { aliquotas, fatos: informado.fatos() }))
}

fn avisos_do_regime(
    apuracao: &RegimeDeApuracao,
    fonte: &Fonte,
    vocabulario: Vocabulario,
    informado: RegimeInformado,
) -> Vec<String> {
    let mut avisos = Vec::new();
    if let Fonte::Linha(linha) = fonte
        && apuracao.gera_ibs() == linha.aliquotas.impedimento
    {
        avisos.push(format!(
            "Regime de apuração {} ({}) diverge do indicador de impedimento por sublimite da linha de alíquotas ({})",
            apuracao.cd,
            informado.descrever(vocabulario),
            linha.aliquotas.impedimento
        ));
    }
    if informado.reg_ap_ibs_cbs == Some(2) && informado.reg_ap_trib == Some(1) {
        avisos.push(
            "regApIBSCBSSN 2 (excesso de sublimite) com regApTribSN 1: incoerente \u{2014} quem excede o sublimite tem \
             o ISS fora do Simples Nacional"
                .into(),
        );
    }
    avisos
}
