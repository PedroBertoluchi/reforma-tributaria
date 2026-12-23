use super::catalogo::{Catalogo, vigentes};
use super::entrada::{ANEXOS, Efetivas, Par};
use super::operacao::branco;
use crate::decimal::Decimal;
use crate::json::Json;
use crate::tabelas::Linha;

pub(super) const DESCRICAO_ALIQUOTA: &str = "até 3 dígitos inteiros e até 34 casas decimais, sem notação científica (ex.: 1.6839)";

#[derive(Clone)]
pub(super) struct Aliquota {
    pub(super) p_cbs: Option<Decimal>,
    pub(super) p_ibs: Option<Decimal>,
}

struct Anexo {
    par: Aliquota,
    sem_redistribuicao: Option<Aliquota>,
}

pub(super) struct Linhas {
    pub(super) fator_r: Option<bool>,
    pub(super) impedimento: bool,
    anexos: Vec<(&'static str, Anexo)>,
}

fn formato(t: &str, inteiros: usize, casas: usize) -> bool {
    let numero = |p: &str, maximo: usize| !p.is_empty() && p.len() <= maximo && p.bytes().all(|b| b.is_ascii_digit());
    match t.split_once('.') {
        Some((i, f)) => numero(i, inteiros) && numero(f, casas),
        None => numero(t, inteiros),
    }
}

pub(super) fn converter(valor: &str, inteiros: usize, casas: usize, descricao: &str) -> Result<Decimal, String> {
    let texto = valor.trim_matches(|c| c <= ' ');
    if let Some(v) = Some(texto).filter(|t| formato(t, inteiros, casas)).and_then(Decimal::ler) {
        return Ok(v);
    }
    Err(if texto.strip_prefix('-').is_some_and(|t| formato(t, inteiros, casas)) {
        format!("O valor não pode ser negativo, recebido: '{valor}'.")
    } else {
        format!("O valor não é um número decimal válido, recebido: '{valor}'. Informe {descricao}.")
    })
}

impl Linhas {
    pub(super) fn ler(catalogo: &Catalogo, efetivas: &Efetivas) -> Result<Linhas, Vec<Json>> {
        let mut erros = Vec::new();
        let mut anexos = Vec::new();
        for (sigla, anexo) in ANEXOS.into_iter().zip(&efetivas.anexos) {
            let Some(anexo) = anexo else { continue };
            let mut par = |p: &Par, caminho: &str| {
                let mut ler = |texto: &Option<String>, campo: &str, codigo: &str| {
                    let valor = texto.as_deref().filter(|t| !branco(t))?;
                    converter(valor, 3, 34, DESCRICAO_ALIQUOTA)
                        .map_err(|detalhe| {
                            erros.push(catalogo.global(codigo, &format!("aliquotasEfetivas/anexo{sigla}{caminho}/{campo}"), &detalhe))
                        })
                        .ok()
                };
                Aliquota { p_cbs: ler(&p.p_cbs, "pCBSSN", "VSN-005"), p_ibs: ler(&p.p_ibs, "pIBSSN", "VSN-007") }
            };
            let principal = par(&anexo.par, "");
            let informado = |v: &Option<String>| v.as_deref().is_some_and(|t| !branco(t));
            let sem_redistribuicao = anexo
                .sem_redistribuicao
                .as_ref()
                .filter(|p| informado(&p.p_cbs) || informado(&p.p_ibs))
                .map(|p| par(p, "/semRedistribuicaoISS"));
            anexos.push((sigla, Anexo { par: principal, sem_redistribuicao }));
        }
        if erros.is_empty() { Ok(Linhas { fator_r: efetivas.fator_r, impedimento: efetivas.impedimento, anexos }) } else { Err(erros) }
    }

    fn anexo(&self, sigla: &str) -> Option<&Anexo> {
        self.anexos.iter().find(|(s, _)| *s == sigla).map(|(_, a)| a)
    }
}

#[derive(Default, Clone)]
pub(super) struct Fatos(Vec<(&'static str, i32)>);

impl Fatos {
    pub(super) fn colocar(&mut self, campo: &'static str, valor: Option<i32>) {
        if let Some(v) = valor {
            self.0.push((campo, v));
        }
    }

    fn valor(&self, campo: &str) -> Option<i32> {
        self.0.iter().find(|(c, _)| *c == campo).map(|(_, v)| *v)
    }
}

#[derive(Default)]
pub(super) struct Escolha {
    pub(super) anexo: Option<String>,
    pub(super) tipo: Option<String>,
    pub(super) regra: Option<String>,
    pub(super) par: Option<Aliquota>,
    pub(super) sem_ausente: bool,
    pub(super) caminho: Option<String>,
    pub(super) motivo: &'static str,
}

fn situacao(catalogo: &Catalogo, data: &str, regra: &str, fatos: &Fatos) -> Option<(String, String)> {
    vigentes(&catalogo.dados, "situacoesIssParAliquota", data)
        .filter(|s| s.s("regra") == regra && fatos.valor(s.s("campo")).is_some_and(|v| v.to_string() == s.s("valor")))
        .min_by_key(|s| (s.s("ordem").parse::<i64>().unwrap_or(0), s.s("id").parse::<i64>().unwrap_or(0)))
        .map(|s| (s.s("regra").to_string(), s.s("tipoAliquota").to_string()))
}

pub(super) fn escolher(catalogo: &Catalogo, data: &str, atividade: &Linha, admissivel: bool, linha: &Linhas, fatos: &Fatos) -> Escolha {
    if !admissivel {
        return Escolha { regra: Some("DOCUMENTO".into()), motivo: "ATIVIDADE_INADMISSIVEL_NO_DOCUMENTO", ..Escolha::default() };
    }
    let com_fator = Some(atividade.s("anexoComFatorR")).filter(|a| !a.is_empty());
    let sem_fator = Some(atividade.s("anexoSemFatorR")).filter(|a| !a.is_empty());
    let anexo = match (com_fator, sem_fator) {
        (None, None) => {
            return Escolha {
                tipo: Some("SEM_ALIQUOTA".into()),
                regra: Some("ATIVIDADE_NAO_TRIBUTADA".into()),
                par: Some(Aliquota { p_cbs: Some(Decimal::default()), p_ibs: Some(Decimal::default()) }),
                motivo: "ATIVIDADE_SEM_ANEXO",
                ..Escolha::default()
            };
        }
        (Some(com), sem) => match linha.fator_r {
            None => return Escolha { motivo: "FATOR_R_AUSENTE", ..Escolha::default() },
            Some(true) => com,
            Some(false) => sem.unwrap_or(""),
        },
        (None, Some(sem)) => sem,
    };
    let do_anexo = linha.anexo(anexo);
    let par = do_anexo.map(|a| a.par.clone());
    let caminho = format!("anexo{anexo}");
    let escolhido = |tipo: String, regra: String, par: Option<Aliquota>, sem_ausente: bool, caminho: String| Escolha {
        anexo: Some(anexo.to_string()),
        tipo: Some(tipo),
        regra: Some(regra),
        motivo: if par.as_ref().is_some_and(|p| p.p_cbs.is_some()) { "RESOLVIDA" } else { "ANEXO_SEM_ALIQUOTA" },
        par,
        sem_ausente,
        caminho: Some(caminho),
    };
    if !matches!(anexo, "III" | "IV" | "V") {
        return escolhido("PAR_UNICO".into(), "ANEXO_SEM_ISS".into(), par, false, caminho);
    }
    let fixa = |regra: &str| (regra.to_string(), "SEM_REDISTRIBUICAO".to_string());
    let (regra, tipo) = if linha.impedimento {
        fixa("ISS_FORA_DO_SIMPLES")
    } else if let Some(s) = situacao(catalogo, data, "ISS_FORA_DO_SIMPLES", fatos) {
        s
    } else if !atividade.b("inIssNoSimples") {
        fixa("ATIVIDADE_SEM_ISS")
    } else {
        ["ISS_NAO_INCIDE", "ISENCAO_MUNICIPAL", "ISS_RETIDO"]
            .into_iter()
            .find_map(|r| situacao(catalogo, data, r, fatos))
            .unwrap_or_else(|| ("PADRAO".into(), "COM_REDISTRIBUICAO".into()))
    };
    if tipo != "SEM_REDISTRIBUICAO" {
        return escolhido(tipo, regra, par, false, caminho);
    }
    match do_anexo.and_then(|a| a.sem_redistribuicao.clone()) {
        Some(sem) => escolhido(tipo, regra, Some(sem), false, format!("{caminho}/semRedistribuicaoISS")),
        None => escolhido(tipo, regra, par, true, caminho),
    }
}
