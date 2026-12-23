mod mercadorias;
mod nfse;
mod unificada;

pub(crate) use unificada::{Componentes, Natureza};

use crate::entrada::{TipoInteiro, inteiro_de, raiz};
use crate::erro::Resultado;
use crate::json::Json;
use crate::{PREFIXO_DAS_ROTAS, Servico};

const PACOTE: &str = "br.gov.serpro.rtc.api.model";
const ANO_SEM_PIS_COFINS: i64 = 2027;
const ANO_SEM_ICMS_ISS: i64 = 2033;

fn corpo_de(corpo: &str, entrada: &str, saida: &str, metodo: &str) -> Resultado<Json> {
    let tipo = format!("{PACOTE}.input.basecalculo.{entrada}");
    let assinatura = format!(
        "org.springframework.http.ResponseEntity<{PACOTE}.output.basecalculo.{saida}> \
         br.gov.serpro.rtc.api.controller.BaseCalculoController.{metodo}({tipo})"
    );
    raiz(corpo, &tipo, &assinatura)
}

fn inteiro(objeto: &Json, nome: &str) -> Resultado<Option<i64>> {
    inteiro_de(objeto, nome, TipoInteiro::Integer)
}

pub(crate) fn servico(rota: &str) -> Option<Servico> {
    match rota.strip_prefix(PREFIXO_DAS_ROTAS)?.strip_prefix("base-calculo/")? {
        "base-calculo-unificada" => Some(unificada::SERVICO),
        "base-calculo-unificada-nfse" => Some(nfse::SERVICO),
        "cbs-ibs-mercadorias" => Some(mercadorias::SERVICO_CBS_IBS),
        "is-mercadorias" => Some(mercadorias::SERVICO_SELETIVO),
        _ => None,
    }
}
