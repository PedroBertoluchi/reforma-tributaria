use crate::Apuracao;
use crate::entrada::{
    ITENS_ACIMA_DO_LIMITE, ITENS_MAXIMOS, TipoInteiro, aparado, convertido, de_tipo, inteiro_de, lista_de, objeto_de,
    raiz_com, texto_de, total_de,
};
use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;

pub(super) const ANEXOS: [&str; 5] = ["I", "II", "III", "IV", "V"];
const PACOTE: &str = "br.gov.serpro.rtc.api.simplesnacional";

pub(super) struct ItemLido {
    pub(super) numero: Option<i32>,
    pub(super) atividade: Option<String>,
    pub(super) classificacao: Option<String>,
    pub(super) base_calculo: Option<String>,
    pub(super) seletivo: Option<String>,
    pub(super) ncm: Option<String>,
    pub(super) nbs: Option<String>,
    pub(super) p_ibs: Option<String>,
    pub(super) p_cbs: Option<String>,
    pub(super) trib_issqn: Option<String>,
    pub(super) tp_ret_issqn: Option<String>,
    pub(super) tp_bm: Option<String>,
}

pub(super) struct ParLido {
    pub(super) p_cbs: Option<String>,
    pub(super) p_ibs: Option<String>,
}

pub(super) struct AnexoLido {
    pub(super) par: ParLido,
    pub(super) sem_redistribuicao: Option<ParLido>,
}

pub(super) struct EfetivasLidas {
    pub(super) fator_r: Option<bool>,
    pub(super) impedimento: bool,
    pub(super) anexos: [Option<AnexoLido>; 5],
}

pub(super) struct OperacaoLida {
    pub(super) id: Option<String>,
    pub(super) versao: Option<String>,
    pub(super) data: Option<String>,
    pub(super) tp_doc: Option<String>,
    pub(super) crt: Option<String>,
    pub(super) tp_regime: Option<String>,
    pub(super) op_simp_nac: Option<String>,
    pub(super) reg_ap_ibs_cbs: Option<String>,
    pub(super) reg_ap_trib: Option<String>,
    pub(super) tp_ente_gov: Option<String>,
    pub(super) efetivas: Option<EfetivasLidas>,
    pub(super) itens: Option<Vec<Option<ItemLido>>>,
}

fn invalido(tipo: &str, nome: &str) -> ErroDeCalculo {
    ErroDeCalculo::leitura(format!("Cannot deserialize value of type `{tipo}` ({nome})"))
}

fn subobjeto<'a>(origem: &'a Json, nome: &str) -> Resultado<Option<&'a Json>> {
    objeto_de(origem, nome, "java.lang.Object")
}

fn logico(objeto: &Json, nome: &str) -> Resultado<Option<bool>> {
    convertido(objeto, nome, |valor| match valor {
        Json::Bool(logico) => Ok(Some(*logico)),
        Json::Num(numero) if !numero.contains(['.', 'e', 'E']) => {
            Ok(Some(numero.bytes().any(|byte| matches!(byte, b'1'..=b'9'))))
        }
        Json::Texto(texto) => match aparado(texto) {
            "" | "null" => Ok(None),
            "true" | "True" | "TRUE" => Ok(Some(true)),
            "false" | "False" | "FALSE" => Ok(Some(false)),
            _ => Err(invalido("java.lang.Boolean", nome)),
        },
        _ => Err(invalido("java.lang.Boolean", nome)),
    })
}

fn apelido(objeto: &Json, nomes: [&str; 2]) -> Resultado<Option<String>> {
    let Json::Obj(campos) = objeto else { return Ok(None) };
    match campos.iter().rev().find(|(campo, _)| nomes.contains(&campo.as_str())) {
        Some((nome, _)) => texto_de(objeto, nome),
        None => Ok(None),
    }
}

fn item(objeto: &Json) -> Resultado<ItemLido> {
    let numero = inteiro_de(objeto, "numero", TipoInteiro::Integer)?.and_then(|lido| i32::try_from(lido).ok());
    let texto = |nome: &str| texto_de(objeto, nome);
    Ok(ItemLido {
        numero,
        atividade: texto("cAtivSN")?,
        classificacao: texto("cClassTrib")?,
        base_calculo: texto("baseCalculo")?,
        seletivo: texto("valorImpostoSeletivo")?,
        ncm: apelido(objeto, ["ncm", "NCM"])?,
        nbs: apelido(objeto, ["nbs", "NBS"])?,
        p_ibs: texto("pIBSSN")?,
        p_cbs: texto("pCBSSN")?,
        trib_issqn: texto("tribISSQN")?,
        tp_ret_issqn: texto("tpRetISSQN")?,
        tp_bm: texto("tpBM")?,
    })
}

fn itens(raiz: &Json) -> Resultado<Option<Vec<Option<ItemLido>>>> {
    if total_de(raiz, "itens") > ITENS_MAXIMOS {
        return Err(ErroDeCalculo::leitura(ITENS_ACIMA_DO_LIMITE));
    }
    let Some(lista) = lista_de(raiz, "itens")? else { return Ok(None) };
    lista
        .iter()
        .map(|lido| match lido {
            Json::Nulo => Ok(None),
            Json::Obj(_) => item(lido).map(Some),
            _ => Err(de_tipo("java.lang.Object")),
        })
        .collect::<Resultado<Vec<_>>>()
        .map(Some)
}

fn par(objeto: &Json) -> Resultado<ParLido> {
    Ok(ParLido { p_cbs: texto_de(objeto, "pCBSSN")?, p_ibs: texto_de(objeto, "pIBSSN")? })
}

fn efetivas(grupo: &Json) -> Resultado<EfetivasLidas> {
    let anexo = |sigla: &str, com_iss: bool| -> Resultado<Option<AnexoLido>> {
        let Some(lido) = subobjeto(grupo, &format!("anexo{sigla}"))? else { return Ok(None) };
        let sem = if com_iss { subobjeto(lido, "semRedistribuicaoISS")? } else { None };
        let sem_redistribuicao = sem.map(par).transpose()?;
        Ok(Some(AnexoLido { par: par(lido)?, sem_redistribuicao }))
    };
    let [i, ii, iii, iv, v] = ANEXOS;
    Ok(EfetivasLidas {
        fator_r: logico(grupo, "fatorR")?,
        impedimento: logico(grupo, "impedimentoSublimite")? == Some(true),
        anexos: [anexo(i, false)?, anexo(ii, false)?, anexo(iii, true)?, anexo(iv, true)?, anexo(v, true)?],
    })
}

pub(super) fn raiz(corpo: &str, apuracao: Apuracao) -> Resultado<Json> {
    let (metodo, entrada) = match apuracao {
        Apuracao::Assistida => ("calcularTributosSimplesNacional", "OperacaoSimplesInput"),
        Apuracao::NaoAssistida => ("calcularTributosSimplesNacionalNaoAssistido", "OperacaoSimplesNaoAssistidaInput"),
    };
    let tipo = format!("{PACOTE}.model.input.{entrada}");
    let assinatura = format!(
        "org.springframework.http.ResponseEntity<{PACOTE}.model.output.ObservabilidadeSimplesDomain> \
         {PACOTE}.controller.SimplesNacionalController.{metodo}({tipo})"
    );
    raiz_com(corpo, &tipo, &assinatura, Json::ler_inicio).map_err(ErroDeCalculo::incompreensivel)
}

impl OperacaoLida {
    pub(super) fn ler(raiz: &Json, apuracao: Apuracao) -> Resultado<Self> {
        let texto = |nome: &str| texto_de(raiz, nome);
        let itens = itens(raiz)?;
        let aliquotas = match apuracao {
            Apuracao::Assistida => None,
            Apuracao::NaoAssistida => subobjeto(raiz, "aliquotasEfetivas")?,
        };
        let efetivas = aliquotas.map(efetivas).transpose()?;
        Ok(OperacaoLida {
            id: texto("id")?,
            versao: texto("versao")?,
            data: texto("data")?,
            tp_doc: texto("tpDoc")?,
            crt: texto("CRT")?,
            tp_regime: texto("tpRegimeIBSCBS")?,
            op_simp_nac: texto("opSimpNac")?,
            reg_ap_ibs_cbs: texto("regApIBSCBSSN")?,
            reg_ap_trib: texto("regApTribSN")?,
            tp_ente_gov: texto("tpEnteGov")?,
            efetivas,
            itens,
        })
    }
}
