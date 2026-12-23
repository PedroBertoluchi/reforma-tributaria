use super::campos::{aparado, informado};
use super::catalogo::Catalogo;
use super::coletor::{ALIQUOTA_CBS, ALIQUOTA_IBS, CampoNumerico};
use super::entrada::{ANEXOS, EfetivasLidas, ParLido};
use crate::Violacao;
use crate::decimal::Decimal;

pub(super) const ALIQUOTAS_EFETIVAS: &str = "aliquotasEfetivas";
pub(super) const SEM_REDISTRIBUICAO_ISS: &str = "semRedistribuicaoISS";

pub(super) struct Formato {
    inteiros: usize,
    casas: usize,
    descricao: &'static str,
}

impl Formato {
    pub(super) const VALOR: Self = Self {
        inteiros: 13,
        casas: 2,
        descricao: "até 13 dígitos inteiros e até 2 casas decimais, sem notação científica (ex.: 1000.00)",
    };
    pub(super) const ALIQUOTA: Self = Self {
        inteiros: 3,
        casas: 34,
        descricao: "até 3 dígitos inteiros e até 34 casas decimais, sem notação científica (ex.: 1.6839)",
    };

    fn aceita(&self, texto: &str) -> bool {
        let digitos = |parte: &str, maximo: usize| {
            !parte.is_empty() && parte.len() <= maximo && parte.bytes().all(|byte| byte.is_ascii_digit())
        };
        match texto.split_once('.') {
            Some((inteira, fracao)) => digitos(inteira, self.inteiros) && digitos(fracao, self.casas),
            None => digitos(texto, self.inteiros),
        }
    }
}

pub(super) fn converter(valor: &str, formato: &Formato) -> Result<Decimal, String> {
    let texto = aparado(valor);
    if let Some(decimal) = Some(texto).filter(|texto| formato.aceita(texto)).and_then(Decimal::ler) {
        return Ok(decimal);
    }
    Err(if texto.strip_prefix('-').is_some_and(|modulo| formato.aceita(modulo)) {
        format!("O valor não pode ser negativo, recebido: '{valor}'.")
    } else {
        format!("O valor não é um número decimal válido, recebido: '{valor}'. Informe {}.", formato.descricao)
    })
}

#[derive(Clone, Default)]
pub(super) struct ParDeAliquotas {
    pub(super) p_cbs: Option<Decimal>,
    pub(super) p_ibs: Option<Decimal>,
}

pub(super) struct Anexo {
    sigla: &'static str,
    pub(super) par: ParDeAliquotas,
    pub(super) sem_redistribuicao: Option<ParDeAliquotas>,
}

pub(super) struct Linhas {
    pub(super) fator_r: Option<bool>,
    pub(super) impedimento: bool,
    anexos: Vec<Anexo>,
}

impl Linhas {
    pub(super) fn ler(catalogo: &Catalogo, efetivas: &EfetivasLidas) -> Result<Linhas, Vec<Violacao>> {
        let mut erros = Vec::new();
        let mut anexos = Vec::new();
        for (sigla, lido) in ANEXOS.into_iter().zip(&efetivas.anexos) {
            let Some(lido) = lido else { continue };
            let caminho = format!("{ALIQUOTAS_EFETIVAS}/anexo{sigla}");
            let par = ler_par(catalogo, &lido.par, &caminho, &mut erros);
            let sem_redistribuicao = lido
                .sem_redistribuicao
                .as_ref()
                .filter(|par| informado(&par.p_cbs).is_some() || informado(&par.p_ibs).is_some())
                .map(|par| ler_par(catalogo, par, &format!("{caminho}/{SEM_REDISTRIBUICAO_ISS}"), &mut erros));
            anexos.push(Anexo { sigla, par, sem_redistribuicao });
        }
        if erros.is_empty() {
            Ok(Linhas { fator_r: efetivas.fator_r, impedimento: efetivas.impedimento, anexos })
        } else {
            Err(erros)
        }
    }

    pub(super) fn anexo(&self, sigla: &str) -> Option<&Anexo> {
        self.anexos.iter().find(|anexo| anexo.sigla == sigla)
    }
}

fn ler_par(catalogo: &Catalogo, lido: &ParLido, caminho: &str, erros: &mut Vec<Violacao>) -> ParDeAliquotas {
    let mut ler = |texto: &Option<String>, aliquota: &CampoNumerico| {
        converter(informado(texto)?, &Formato::ALIQUOTA)
            .map_err(|detalhe| {
                let campo = format!("{caminho}/{}", aliquota.campo);
                erros.push(catalogo.global(aliquota.invalido, &campo, &detalhe));
            })
            .ok()
    };
    ParDeAliquotas { p_cbs: ler(&lido.p_cbs, &ALIQUOTA_CBS), p_ibs: ler(&lido.p_ibs, &ALIQUOTA_IBS) }
}
