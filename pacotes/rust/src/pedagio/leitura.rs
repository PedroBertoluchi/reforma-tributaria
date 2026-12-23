use crate::decimal::Decimal;
use crate::entrada::{
    Digitos, Faixa, Leitura, TipoInteiro, data_hora_de, de_tipo, decimal_de, lista_de, texto_de, total_de,
};
use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;

const TRECHOS_MAXIMOS: usize = 2000;
const PACOTE: &str = "br.gov.serpro.rtc.api.model.input.pedagio";

pub(super) struct TrechoLido {
    pub(super) numero: u64,
    pub(super) municipio: u64,
    pub(super) uf: String,
    pub(super) extensao: Decimal,
}

pub(super) struct PedagioLido {
    pub(super) emissao: String,
    pub(super) origem: u64,
    pub(super) uf_origem: String,
    pub(super) cst: String,
    pub(super) classificacao: String,
    pub(super) base_calculo: Decimal,
    pub(super) trechos: Vec<Option<TrechoLido>>,
}

pub(super) fn raiz(corpo: &str) -> Resultado<Json> {
    let raiz = Json::ler(corpo).map_err(ErroDeCalculo::leitura)?;
    if !matches!(raiz, Json::Obj(_)) {
        return Err(de_tipo(&format!("{PACOTE}.PedagioInput")));
    }
    Ok(raiz)
}

pub(super) fn ler(raiz: &Json) -> Resultado<PedagioLido> {
    let mut leitura = Leitura::default();
    let emissao = ler_emissao(&mut leitura, raiz)?;
    let campo = "codigoMunicipioOrigem";
    let origem = leitura.inteiro(raiz, campo, campo, Faixa::MUNICIPIO, TipoInteiro::Long)?;
    leitura.obrigatorio(&origem, campo);
    let uf_origem = fixo(&mut leitura, raiz, "ufMunicipioOrigem", "ufMunicipioOrigem", 2)?;
    let cst = fixo(&mut leitura, raiz, "cst", "cst", 3)?;
    let classificacao = fixo(&mut leitura, raiz, "cClassTrib", "cClassTrib", 6)?;
    let base_calculo = leitura.valor(raiz, "baseCalculo", "", Some(Digitos::VALOR))?;
    leitura.obrigatorio(&base_calculo, "baseCalculo");
    let trechos = ler_trechos(&mut leitura, raiz)?;
    leitura.concluir()?;
    Ok(PedagioLido {
        emissao,
        origem: origem.unwrap_or(0),
        uf_origem,
        cst,
        classificacao,
        base_calculo: base_calculo.unwrap_or_default(),
        trechos,
    })
}

fn ler_emissao(leitura: &mut Leitura, raiz: &Json) -> Resultado<String> {
    let lida = data_hora_de(raiz, "dataHoraEmissao")?;
    leitura.obrigatorio(&lida, "dataHoraEmissao");
    let emissao = lida.unwrap_or_default();
    Ok(match emissao.strip_suffix("+00:00").or_else(|| emissao.strip_suffix("-00:00")) {
        Some(local) => format!("{local}Z"),
        None => emissao,
    })
}

fn ler_trechos(leitura: &mut Leitura, raiz: &Json) -> Resultado<Vec<Option<TrechoLido>>> {
    if total_de(raiz, "trechos") > TRECHOS_MAXIMOS {
        return Err(ErroDeCalculo::leitura("Quantidade de trechos acima do limite"));
    }
    let Some(lista) = lista_de(raiz, "trechos")?.filter(|lista| !lista.is_empty()) else {
        leitura.falha("trechos", "não deve estar vazio");
        return Ok(Vec::new());
    };
    lista
        .iter()
        .enumerate()
        .map(|(indice, objeto)| match objeto {
            Json::Nulo => Ok(None),
            Json::Obj(_) => ler_trecho(leitura, objeto, indice).map(Some),
            _ => Err(de_tipo(&format!("{PACOTE}.TrechoPedagioInput"))),
        })
        .collect()
}

fn ler_trecho(leitura: &mut Leitura, objeto: &Json, indice: usize) -> Resultado<TrechoLido> {
    let prefixo = format!("trechos[{indice}].");
    let caminho = format!("{prefixo}numero");
    let posicoes = Faixa { minimo: 1, maximo: None };
    let numero = leitura.inteiro(objeto, "numero", &caminho, posicoes, TipoInteiro::Integer)?;
    leitura.obrigatorio(&numero, &caminho);
    let caminho = format!("{prefixo}municipio");
    let municipio = leitura.inteiro(objeto, "municipio", &caminho, Faixa::MUNICIPIO, TipoInteiro::Long)?;
    leitura.obrigatorio(&municipio, &caminho);
    let uf = fixo(leitura, objeto, "uf", &format!("{prefixo}uf"), 2)?;
    let extensao = decimal_de(objeto, "extensao")?;
    leitura.obrigatorio(&extensao, &format!("{prefixo}extensao"));
    Ok(TrechoLido {
        numero: numero.unwrap_or(0),
        municipio: municipio.unwrap_or(0),
        uf,
        extensao: extensao.unwrap_or_default(),
    })
}

fn fixo(leitura: &mut Leitura, objeto: &Json, nome: &str, caminho: &str, tamanho: usize) -> Resultado<String> {
    let lido = texto_de(objeto, nome)?;
    leitura.obrigatorio(&lido, caminho);
    if lido.as_ref().is_some_and(|texto| texto.encode_utf16().count() != tamanho) {
        leitura.falha(caminho, &format!("tamanho deve ser entre {tamanho} e {tamanho}"));
    }
    Ok(lido.unwrap_or_default())
}
