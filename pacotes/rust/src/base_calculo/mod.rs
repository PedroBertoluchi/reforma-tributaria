mod mercadorias;
mod nfse;
mod unificada;

pub(crate) use crate::pedagio::numero;
pub use unificada::Componentes;
pub(crate) use unificada::Natureza;

use crate::decimal::Decimal;
use crate::entrada::{Leitura, inteiro_de, raiz};
use crate::erro::ErroDeCalculo;
use crate::json::Json;
use crate::tabelas::Base;

type R<T> = Result<T, ErroDeCalculo>;

const PACOTE: &str = "br.gov.serpro.rtc.api.model";

fn corpo_de(corpo: &str, entrada: &str, saida: &str, metodo: &str) -> R<Json> {
    let tipo = format!("{PACOTE}.input.basecalculo.{entrada}");
    let assinatura = format!(
        "org.springframework.http.ResponseEntity<{PACOTE}.output.basecalculo.{saida}> br.gov.serpro.rtc.api.controller.BaseCalculoController.{metodo}({tipo})"
    );
    raiz(corpo, &tipo, &assinatura)
}

fn inteiro(o: &Json, nome: &str) -> R<Option<i64>> {
    inteiro_de(o, nome, "java.lang.Integer", 31)
}

fn campo_invalido(base: &Base, mensagem: &str) -> ErroDeCalculo {
    base.erro("CampoInvalido", mensagem, &[])
}

pub(crate) fn executar(base: &Base, rota: &str, corpo: &str) -> Option<R<Json>> {
    match rota.strip_prefix("/api/calculadora/base-calculo/")? {
        "base-calculo-unificada" => Some(unificada::rota(base, corpo)),
        "base-calculo-unificada-nfse" => Some(nfse::rota(base, corpo)),
        "cbs-ibs-mercadorias" => Some(mercadorias::cbs_ibs(base, corpo)),
        "is-mercadorias" => Some(mercadorias::seletivo(base, corpo)),
        _ => None,
    }
}
