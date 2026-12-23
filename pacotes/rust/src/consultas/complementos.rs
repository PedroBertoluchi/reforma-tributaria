use super::{AliquotaDoSeletivo, Cobranca, Nomenclatura, Origem, SeletivoDoItem, Tributo, exigir_data};
use crate::Calculadora;
use crate::erro::Resultado;
use crate::saida::texto_da_aliquota;
use crate::tabelas::Vigente;
use leitura::{Complementos, LinhaDoSeletivo, LinhaSemPercentual};
use std::sync::OnceLock;

mod leitura;

static LIDOS: OnceLock<Resultado<Complementos>> = OnceLock::new();

fn complementos() -> Resultado<&'static Complementos> {
    LIDOS.get_or_init(Complementos::embutidos).as_ref().map_err(Clone::clone)
}

pub(super) fn aliquota_de_referencia(tributo: Tributo, data: &str) -> Resultado<Option<Origem>> {
    let mut aliquotas = complementos()?.aliquotas.iter();
    let achada = aliquotas.find(|linha| linha.tributo == tributo && linha.periodo.vigente(data));
    Ok(achada.map(|linha| Origem::Complemento { valor: texto_da_aliquota(&linha.valor), fonte: linha.fonte.clone() }))
}

struct Achado<'a, T> {
    prefixo: &'a str,
    linha: &'a T,
}

fn mais_especifico<'a, T>(candidatos: impl Iterator<Item = Achado<'a, T>>) -> Option<Achado<'a, T>> {
    candidatos.reduce(|atual, outro| if outro.prefixo.len() > atual.prefixo.len() { outro } else { atual })
}

fn com_aliquota<'a>(
    lidos: &'a Complementos,
    nomenclatura: Nomenclatura,
    codigo: &str,
    data: &str,
) -> Option<Achado<'a, LinhaDoSeletivo>> {
    let alcancam = lidos
        .seletivo
        .iter()
        .filter(|linha| linha.nomenclatura == nomenclatura && linha.alcance.alcanca(&linha.prefixo, codigo, data))
        .map(|linha| Achado { prefixo: &linha.prefixo, linha });
    mais_especifico(alcancam)
}

fn sem_percentual_fixo<'a>(
    lidos: &'a Complementos,
    codigo: &str,
    data: &str,
) -> Option<Achado<'a, LinhaSemPercentual>> {
    let alcancam = lidos.sem_percentual_fixo.iter().flat_map(|linha| {
        linha
            .prefixos_ncm
            .iter()
            .filter(|prefixo| linha.alcance.alcanca(prefixo, codigo, data))
            .map(move |prefixo| Achado { prefixo, linha })
    });
    mais_especifico(alcancam)
}

fn na_data(aliquota: &AliquotaDoSeletivo, data: &str) -> AliquotaDoSeletivo {
    let mut vigente = aliquota.clone();
    vigente.variantes.retain(|variante| variante.fim.as_deref().is_none_or(|fim| data <= fim));
    vigente
}

fn seletivo_do_codigo(codigo: &str, data: &str) -> Resultado<Option<SeletivoDoItem>> {
    let nomenclatura = if codigo.len() == Nomenclatura::Nbs.tamanho() { Nomenclatura::Nbs } else { Nomenclatura::Ncm };
    let lidos = complementos()?;
    let fixado = com_aliquota(lidos, nomenclatura, codigo, data);
    let sem_percentual = match nomenclatura {
        Nomenclatura::Ncm => sem_percentual_fixo(lidos, codigo, data),
        Nomenclatura::Nbs => None,
    };
    let tamanho_do_fixado = fixado.as_ref().map_or(0, |achado| achado.prefixo.len());
    if let Some(achado) = sem_percentual.filter(|achado| achado.prefixo.len() > tamanho_do_fixado) {
        return Ok(Some(SeletivoDoItem::SemPercentualFixo(achado.linha.item.clone())));
    }
    Ok(fixado.map(|achado| SeletivoDoItem::Aliquota(na_data(&achado.linha.aliquota, data))))
}

impl Calculadora {
    /// Data em que a cobrança da CBS, do novo IBS e do Imposto Seletivo começa.
    pub fn cobranca(&self) -> Resultado<Cobranca> {
        Ok(complementos()?.cobranca.clone())
    }

    /// Imposto Seletivo de um NCM ou NBS na data, pelo prefixo mais específico.
    ///
    /// Devolve `None` quando não há Seletivo para o código na data. Código fora da tabela do Seletivo ou
    /// malformado também devolve `None`; só a data inválida é recusada.
    pub fn aliquota_do_seletivo(&self, codigo: &str, data: &str) -> Resultado<Option<SeletivoDoItem>> {
        exigir_data(data)?;
        match super::itens::codigo_numerico(codigo) {
            Some(limpo) => seletivo_do_codigo(&limpo, data),
            None => Ok(None),
        }
    }
}
