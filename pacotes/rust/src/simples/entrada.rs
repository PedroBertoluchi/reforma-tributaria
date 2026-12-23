use crate::entrada::{ITENS_MAXIMOS, Leitura, convertido, de_tipo, inteiro_de, lista_de, objeto_de, raiz_com, total_de};
use crate::erro::ErroDeCalculo;
use crate::json::Json;

type R<T> = Result<T, ErroDeCalculo>;

pub(super) const ANEXOS: [&str; 5] = ["I", "II", "III", "IV", "V"];

#[derive(Default)]
pub(super) struct Item {
    pub(super) nulo: bool,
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

pub(super) struct Par {
    pub(super) p_cbs: Option<String>,
    pub(super) p_ibs: Option<String>,
}

pub(super) struct Anexo {
    pub(super) par: Par,
    pub(super) sem_redistribuicao: Option<Par>,
}

pub(super) struct Efetivas {
    pub(super) fator_r: Option<bool>,
    pub(super) impedimento: bool,
    pub(super) anexos: [Option<Anexo>; 5],
}

pub(super) struct Operacao {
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
    pub(super) efetivas: Option<Efetivas>,
    pub(super) itens: Option<Vec<Item>>,
}

fn invalido(tipo: &str, nome: &str) -> ErroDeCalculo {
    ErroDeCalculo::leitura(format!("Cannot deserialize value of type `{tipo}` ({nome})"))
}

fn objeto<'a>(o: &'a Json, nome: &str) -> R<Option<&'a Json>> {
    objeto_de(o, nome, "java.lang.Object")
}

fn logico(o: &Json, nome: &str) -> R<Option<bool>> {
    convertido(o, nome, |v| match v {
        Json::Bool(b) => Ok(Some(*b)),
        Json::Num(t) if !t.contains(['.', 'e', 'E']) => Ok(Some(t.bytes().any(|b| matches!(b, b'1'..=b'9')))),
        Json::Texto(t) => match t.trim() {
            "" | "null" => Ok(None),
            "true" | "True" | "TRUE" => Ok(Some(true)),
            "false" | "False" | "FALSE" => Ok(Some(false)),
            _ => Err(invalido("java.lang.Boolean", nome)),
        },
        _ => Err(invalido("java.lang.Boolean", nome)),
    })
}

fn apelido(leitura: &Leitura, o: &Json, nomes: [&str; 2]) -> R<Option<String>> {
    let Json::Obj(campos) = o else { return Ok(None) };
    match campos.iter().rev().find(|(c, _)| nomes.contains(&c.as_str())) {
        Some((nome, _)) => leitura.texto(o, nome),
        None => Ok(None),
    }
}

fn item(leitura: &Leitura, o: &Json) -> R<Item> {
    let numero = inteiro_de(o, "numero", "java.lang.Integer", 31)?.and_then(|n| i32::try_from(n).ok());
    let texto = |nome: &str| leitura.texto(o, nome);
    Ok(Item {
        nulo: false,
        numero,
        atividade: texto("cAtivSN")?,
        classificacao: texto("cClassTrib")?,
        base_calculo: texto("baseCalculo")?,
        seletivo: texto("valorImpostoSeletivo")?,
        ncm: apelido(leitura, o, ["ncm", "NCM"])?,
        nbs: apelido(leitura, o, ["nbs", "NBS"])?,
        p_ibs: texto("pIBSSN")?,
        p_cbs: texto("pCBSSN")?,
        trib_issqn: texto("tribISSQN")?,
        tp_ret_issqn: texto("tpRetISSQN")?,
        tp_bm: texto("tpBM")?,
    })
}

fn par(leitura: &Leitura, o: &Json) -> R<Par> {
    Ok(Par { p_cbs: leitura.texto(o, "pCBSSN")?, p_ibs: leitura.texto(o, "pIBSSN")? })
}

fn efetivas(leitura: &Leitura, o: &Json) -> R<Efetivas> {
    let anexo = |sigla: &str, com_iss: bool| -> R<Option<Anexo>> {
        let Some(a) = objeto(o, &format!("anexo{sigla}"))? else { return Ok(None) };
        let sem = if com_iss { objeto(a, "semRedistribuicaoISS")? } else { None };
        let sem_redistribuicao = sem.map(|s| par(leitura, s)).transpose()?;
        Ok(Some(Anexo { par: par(leitura, a)?, sem_redistribuicao }))
    };
    let [i, ii, iii, iv, v] = ANEXOS;
    Ok(Efetivas {
        fator_r: logico(o, "fatorR")?,
        impedimento: logico(o, "impedimentoSublimite")? == Some(true),
        anexos: [anexo(i, false)?, anexo(ii, false)?, anexo(iii, true)?, anexo(iv, true)?, anexo(v, true)?],
    })
}

impl Operacao {
    pub(super) fn de_json(corpo: &str, assistido: bool) -> R<Self> {
        let (metodo, tipo) = if assistido {
            ("calcularTributosSimplesNacional", "OperacaoSimplesInput")
        } else {
            ("calcularTributosSimplesNacionalNaoAssistido", "OperacaoSimplesNaoAssistidaInput")
        };
        let tipo = format!("br.gov.serpro.rtc.api.simplesnacional.model.input.{tipo}");
        let assinatura = format!(
            "org.springframework.http.ResponseEntity<br.gov.serpro.rtc.api.simplesnacional.model.output.ObservabilidadeSimplesDomain> br.gov.serpro.rtc.api.simplesnacional.controller.SimplesNacionalController.{metodo}({tipo})"
        );
        let o = raiz_com(corpo, &tipo, &assinatura, Json::ler_inicio)?;
        let leitura = Leitura { campos: Vec::new() };
        let texto = |nome: &str| leitura.texto(&o, nome);
        if total_de(&o, "itens") > ITENS_MAXIMOS {
            return Err(ErroDeCalculo::leitura("Quantidade de itens acima do limite".into()));
        }
        let itens = lista_de(&o, "itens", "java.util.ArrayList")?
            .map(|lista| {
                lista
                    .iter()
                    .map(|i| match i {
                        Json::Nulo => Ok(Item { nulo: true, ..Item::default() }),
                        Json::Obj(_) => item(&leitura, i),
                        _ => Err(de_tipo("java.lang.Object")),
                    })
                    .collect::<R<Vec<_>>>()
            })
            .transpose()?;
        let linha = if assistido { None } else { objeto(&o, "aliquotasEfetivas")?.map(|e| efetivas(&leitura, e)).transpose()? };
        Ok(Operacao {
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
            efetivas: linha,
            itens,
        })
    }
}
