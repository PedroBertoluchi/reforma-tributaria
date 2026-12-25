use super::{
    AliquotasLidas, Digitos, Faixa, FalhaDeCampo, ITENS_ACIMA_DO_LIMITE, ITENS_MAXIMOS, ItemLido, Leitura,
    OperacaoLida, SelecaoLida, SeletivoLido, TipoInteiro, aparado, convertido, data_hora_de, de_tipo, decimal_de,
    lista_de, objeto_de, raiz, texto_de, total_de,
};
use crate::base_calculo::Componentes;
use crate::decimal::Decimal;
use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;

const PACOTE: &str = "br.gov.serpro.rtc.api.model.input";

const ASSINATURA: &str = "org.springframework.http.ResponseEntity<br.gov.serpro.rtc.api.model.roc.ROCDomain> \
    br.gov.serpro.rtc.api.controller.CalculadoraTributoController.calcularTributos(\
    br.gov.serpro.rtc.api.model.input.OperacaoInput)";

pub(crate) struct LeituraDaOperacao {
    pub(crate) operacao: OperacaoLida,
    pub(crate) falhas: Vec<FalhaDeCampo>,
    pub(crate) falhas_dos_itens: Vec<Vec<FalhaDeCampo>>,
}

pub(crate) fn raiz_da_operacao(corpo: &str, assinatura: &str) -> Resultado<Json> {
    raiz(corpo, &format!("{PACOTE}.OperacaoInput"), assinatura)
}

pub(crate) fn raiz_do_calculo(corpo: &str) -> Resultado<Json> {
    raiz_da_operacao(corpo, ASSINATURA)
}

impl OperacaoLida {
    pub(crate) fn validada(raiz: &Json) -> Resultado<Self> {
        let lida = ler(raiz)?;
        let mut leitura = Leitura { falhas: lida.falhas };
        for (indice, falhas) in lida.falhas_dos_itens.into_iter().enumerate() {
            for falha in falhas {
                leitura.falha(&format!("itens[{indice}].{}", falha.caminho), &falha.mensagem);
            }
        }
        leitura.concluir()?;
        Ok(lida.operacao)
    }
}

pub(crate) fn ler(raiz: &Json) -> Resultado<LeituraDaOperacao> {
    let mut leitura = Leitura::default();
    let mut operacao = ler_cabecalho(&mut leitura, raiz)?;
    ler_compra_governamental(&mut leitura, raiz, &mut operacao)?;
    let falhas_dos_itens = ler_itens(&mut leitura, raiz, &mut operacao.itens)?;
    Ok(LeituraDaOperacao { operacao, falhas: leitura.falhas, falhas_dos_itens })
}

fn ler_cabecalho(leitura: &mut Leitura, raiz: &Json) -> Resultado<OperacaoLida> {
    let data = ler_data(raiz)?;
    for nome in ["id", "versao"] {
        let texto = texto_de(raiz, nome)?;
        leitura.obrigatorio(&texto, nome);
    }
    let municipio = leitura.inteiro(raiz, "municipio", "municipio", Faixa::MUNICIPIO, TipoInteiro::Long)?;
    leitura.obrigatorio(&municipio, "municipio");
    let uf = texto_de(raiz, "uf")?;
    if uf.as_ref().is_some_and(|sigla| sigla.encode_utf16().count() != 2) {
        leitura.falha("uf", "tamanho deve ser entre 2 e 2");
    }
    let modelos = Faixa { minimo: 1, maximo: Some(999) };
    let tipo_documento = leitura.inteiro(raiz, "tpDoc", "tpDoc", modelos, TipoInteiro::Integer)?;
    Ok(OperacaoLida { data, municipio: municipio.unwrap_or(0), uf, tipo_documento, ..OperacaoLida::default() })
}

fn ler_data(raiz: &Json) -> Resultado<Option<String>> {
    let fato_gerador = data_hora_de(raiz, "dhFatoGerador")?;
    let emissao = data_hora_de(raiz, "dataHoraEmissao")?;
    Ok(fato_gerador.or(emissao).and_then(|data_hora| data_hora.get(..10).map(str::to_string)))
}

fn ler_compra_governamental(leitura: &mut Leitura, raiz: &Json, operacao: &mut OperacaoLida) -> Resultado<()> {
    let Some(grupo) = objeto_de(raiz, "gCompraGov", &format!("{PACOTE}.CompraGovernamentalInput"))? else {
        return Ok(());
    };
    operacao.compra_governamental = true;
    operacao.ente = enumerado(grupo, "tpEnteGov", "TipoEnteGovernamental", 6)?;
    leitura.obrigatorio(&operacao.ente, "gCompraGov.tpEnteGov");
    operacao.tipo_operacao = enumerado(grupo, "tpOperGov", "TipoOperacaoGovernamental", 5)?;
    Ok(())
}

fn enumerado(grupo: &Json, nome: &str, classe: &str, maximo: u8) -> Resultado<Option<u8>> {
    let enumeracao = format!("{PACOTE}.calculadora.enumeration.{classe}");
    convertido(grupo, nome, |valor| {
        let texto = match valor {
            Json::Texto(texto) => aparado(texto),
            Json::Num(numero) if !numero.contains(['.', 'e', 'E']) => numero,
            _ => return Err(de_tipo(&enumeracao)),
        };
        (1..=maximo).find(|codigo| codigo.to_string() == texto).map(Some).ok_or_else(|| {
            let aceitos = (1..=maximo).map(|codigo| codigo.to_string()).collect::<Vec<_>>().join(", ");
            ErroDeCalculo::leitura(format!(
                "Cannot deserialize value of type `{enumeracao}` from String \"{texto}\": \
                 not one of the values accepted for Enum class: [{aceitos}]"
            ))
        })
    })
}

fn ler_itens(
    leitura: &mut Leitura,
    raiz: &Json,
    itens: &mut Vec<Option<ItemLido>>,
) -> Resultado<Vec<Vec<FalhaDeCampo>>> {
    if total_de(raiz, "itens") > ITENS_MAXIMOS {
        return Err(ErroDeCalculo::leitura(ITENS_ACIMA_DO_LIMITE));
    }
    let mut falhas_dos_itens = Vec::new();
    let Some(lista) = lista_de(raiz, "itens")?.filter(|lista| !lista.is_empty()) else {
        leitura.falha("itens", "não deve estar vazio");
        return Ok(falhas_dos_itens);
    };
    for objeto in lista {
        let mut leitura_do_item = Leitura::default();
        itens.push(match objeto {
            Json::Nulo => None,
            Json::Obj(_) => Some(ler_item(&mut leitura_do_item, objeto)?),
            _ => return Err(de_tipo(&format!("{PACOTE}.ItemOperacaoInput"))),
        });
        falhas_dos_itens.push(leitura_do_item.falhas);
    }
    Ok(falhas_dos_itens)
}

fn ler_item(leitura: &mut Leitura, objeto: &Json) -> Resultado<ItemLido> {
    let posicoes = Faixa { minimo: 1, maximo: Some(9_999_999) };
    let numero = leitura.inteiro(objeto, "numero", "numero", posicoes, TipoInteiro::Integer)?;
    leitura.obrigatorio(&numero, "numero");
    let seletivo = ler_seletivo(leitura, objeto)?;
    let regular = ler_tributacao_regular(leitura, objeto)?;
    let aliquotas = ler_aliquotas(leitura, objeto)?;
    let componentes = ler_componentes(leitura, objeto)?;
    let quantidade = ler_quantidade(leitura, objeto)?;
    Ok(ItemLido {
        numero: numero.unwrap_or(0),
        ncm: texto_de(objeto, "ncm")?,
        nbs: texto_de(objeto, "nbs")?,
        selecao: ler_selecao(leitura, objeto, "")?,
        base_calculo: leitura.valor(objeto, "baseCalculo", "", Some(Digitos::VALOR))?,
        quantidade,
        unidade: texto_de(objeto, "unidade")?,
        seletivo,
        regular,
        componentes,
        aliquotas,
    })
}

fn ler_seletivo(leitura: &mut Leitura, item: &Json) -> Resultado<Option<SeletivoLido>> {
    let Some(grupo) = objeto_de(item, "impostoSeletivo", &format!("{PACOTE}.ImpostoSeletivoInput"))? else {
        return Ok(None);
    };
    let prefixo = "impostoSeletivo.";
    let base_calculo = leitura.valor(grupo, "baseCalculo", prefixo, Some(Digitos::VALOR))?;
    leitura.obrigatorio(&base_calculo, &format!("{prefixo}baseCalculo"));
    Ok(Some(SeletivoLido {
        selecao: ler_selecao(leitura, grupo, prefixo)?,
        base_calculo,
        quantidade: leitura.valor(grupo, "quantidade", prefixo, Some(Digitos::QUANTIDADE))?,
        unidade: texto_de(grupo, "unidade")?,
        imposto_informado: leitura.valor(grupo, "impostoInformado", prefixo, Some(Digitos::VALOR))?,
    }))
}

fn ler_tributacao_regular(leitura: &mut Leitura, item: &Json) -> Resultado<Option<SelecaoLida>> {
    objeto_de(item, "tributacaoRegular", &format!("{PACOTE}.TributacaoRegularInput"))?
        .map(|grupo| ler_selecao(leitura, grupo, "tributacaoRegular."))
        .transpose()
}

fn ler_aliquotas(leitura: &mut Leitura, item: &Json) -> Resultado<Option<AliquotasLidas>> {
    let Some(grupo) = objeto_de(item, "aliquotasNominais", &format!("{PACOTE}.AliquotasNominaisInput"))? else {
        return Ok(None);
    };
    let prefixo = "aliquotasNominais.";
    let mut aliquotas = AliquotasLidas {
        cbs: ler_aliquota(leitura, grupo, "cbs", prefixo)?,
        ibs_estadual: ler_aliquota(leitura, grupo, "ibsEstadual", prefixo)?,
        ibs_municipal: ler_aliquota(leitura, grupo, "ibsMunicipal", prefixo)?,
        ..AliquotasLidas::default()
    };
    let tipo = format!("{PACOTE}.AliquotasNominaisImpostoSeletivo");
    if let Some(seletivo) = objeto_de(grupo, "impostoSeletivo", &tipo)? {
        let prefixo = format!("{prefixo}impostoSeletivo.");
        aliquotas.seletivo_ad_valorem = ler_aliquota(leitura, seletivo, "adValorem", &prefixo)?;
        aliquotas.seletivo_ad_rem = ler_ad_rem(leitura, seletivo, &prefixo)?;
    }
    Ok(Some(aliquotas))
}

fn ler_ad_rem(leitura: &mut Leitura, seletivo: &Json, prefixo: &str) -> Resultado<Option<Decimal>> {
    let lido = decimal_de(seletivo, "adRem")?;
    if lido.as_ref().is_some_and(Decimal::eh_negativo) {
        leitura.falha(&format!("{prefixo}adRem"), "deve ser maior que ou igual a 0.00");
    }
    Ok(lido)
}

fn ler_aliquota(leitura: &mut Leitura, objeto: &Json, nome: &str, prefixo: &str) -> Resultado<Option<Decimal>> {
    let lida = leitura.valor(objeto, nome, prefixo, Some(Digitos::ALIQUOTA))?;
    if lida.as_ref().is_some_and(|aliquota| *aliquota > Decimal::inteiro(100)) {
        leitura.falha(&format!("{prefixo}{nome}"), "deve ser menor que ou igual a 100.00");
    }
    Ok(lida)
}

fn ler_componentes(leitura: &mut Leitura, item: &Json) -> Resultado<Option<Componentes>> {
    let tipo = format!("{PACOTE}.basecalculo.ComponentesBaseCalculoInput");
    let Some(grupo) = objeto_de(item, "gComponentesBC", &tipo)? else { return Ok(None) };
    Ok(Componentes::ler(leitura, grupo, "gComponentesBC.")?.informados())
}

fn ler_quantidade(leitura: &mut Leitura, item: &Json) -> Resultado<Option<Decimal>> {
    let lida = decimal_de(item, "quantidade")?;
    if let Some(quantidade) = &lida {
        leitura.conferir_digitos("quantidade", quantidade, Digitos::QUANTIDADE);
    }
    Ok(lida)
}

fn ler_selecao(leitura: &mut Leitura, objeto: &Json, prefixo: &str) -> Resultado<SelecaoLida> {
    Ok(SelecaoLida {
        cst: ler_codigo(leitura, objeto, "cst", prefixo, 3)?,
        classificacao: ler_codigo(leitura, objeto, "cClassTrib", prefixo, 6)?,
    })
}

fn ler_codigo(leitura: &mut Leitura, objeto: &Json, nome: &str, prefixo: &str, tamanho: usize) -> Resultado<String> {
    let caminho = format!("{prefixo}{nome}");
    let lido = texto_de(objeto, nome)?;
    leitura.obrigatorio(&lido, &caminho);
    if let Some(codigo) = &lido {
        if codigo.is_empty() || !codigo.chars().all(|caractere| caractere.is_ascii_digit()) {
            leitura.falha(&caminho, "Informar somente dígitos");
        }
        if codigo.encode_utf16().count() != tamanho {
            leitura.falha(&caminho, &format!("tamanho deve ser entre {tamanho} e {tamanho}"));
        }
    }
    Ok(lido.unwrap_or_default())
}
