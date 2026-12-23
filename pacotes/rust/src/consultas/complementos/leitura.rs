use crate::consultas::{
    AliquotaDoSeletivo, Cobranca, FonteDoComplemento, Nomenclatura, SemPercentualFixo, SituacaoDaCobranca, Tributo,
    VarianteDoSeletivo,
};
use crate::decimal::Decimal;
use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;
use crate::tabelas::Vigente;

const COMPLEMENTOS: &str = include_str!("../../../dados/complementos.json");

pub(super) struct Periodo {
    inicio: String,
    fim: Option<String>,
}

impl Vigente for Periodo {
    fn inicio(&self) -> &str {
        &self.inicio
    }

    fn fim(&self) -> Option<&str> {
        self.fim.as_deref()
    }
}

pub(super) struct Alcance {
    periodo: Periodo,
    excecoes: Vec<String>,
}

impl Alcance {
    pub(super) fn alcanca(&self, prefixo: &str, codigo: &str, data: &str) -> bool {
        !prefixo.is_empty()
            && codigo.starts_with(prefixo)
            && self.periodo.vigente(data)
            && !self.excecoes.iter().any(|excecao| codigo.starts_with(excecao.as_str()))
    }
}

pub(super) struct AliquotaDeReferencia {
    pub(super) tributo: Tributo,
    pub(super) periodo: Periodo,
    pub(super) valor: Decimal,
    pub(super) fonte: FonteDoComplemento,
}

pub(super) struct LinhaDoSeletivo {
    pub(super) nomenclatura: Nomenclatura,
    pub(super) prefixo: String,
    pub(super) alcance: Alcance,
    pub(super) aliquota: AliquotaDoSeletivo,
}

pub(super) struct LinhaSemPercentual {
    pub(super) prefixos_ncm: Vec<String>,
    pub(super) alcance: Alcance,
    pub(super) item: SemPercentualFixo,
}

pub(super) struct Complementos {
    pub(super) cobranca: Cobranca,
    pub(super) aliquotas: Vec<AliquotaDeReferencia>,
    pub(super) seletivo: Vec<LinhaDoSeletivo>,
    pub(super) sem_percentual_fixo: Vec<LinhaSemPercentual>,
}

fn quebrado(nome: &str) -> ErroDeCalculo {
    ErroDeCalculo::base_invalida_porque(&format!("\"complementos\" tem o campo {nome} ausente ou de tipo errado"))
}

fn campo<'a>(objeto: &'a Json, nome: &str) -> Resultado<&'a Json> {
    objeto.campo(nome).ok_or_else(|| quebrado(nome))
}

fn texto_de(valor: &Json, nome: &str) -> Resultado<String> {
    match valor {
        Json::Texto(texto) => Ok(texto.clone()),
        _ => Err(quebrado(nome)),
    }
}

fn texto(objeto: &Json, nome: &str) -> Resultado<String> {
    texto_de(campo(objeto, nome)?, nome)
}

fn opcional(objeto: &Json, nome: &str) -> Resultado<Option<String>> {
    objeto.campo(nome).map(|valor| texto_de(valor, nome)).transpose()
}

fn anulavel(objeto: &Json, nome: &str) -> Resultado<Option<String>> {
    objeto.ultimo_campo_ou_nulo(&[nome]).ok_or_else(|| quebrado(nome))?;
    opcional(objeto, nome)
}

fn lista<T>(objeto: &Json, nome: &str, ler: impl Fn(&Json) -> Resultado<T>) -> Resultado<Vec<T>> {
    match campo(objeto, nome)? {
        Json::Lista(itens) => itens.iter().map(ler).collect(),
        _ => Err(quebrado(nome)),
    }
}

fn textos(objeto: &Json, nome: &str) -> Resultado<Vec<String>> {
    lista(objeto, nome, |item| texto_de(item, nome))
}

fn fonte(objeto: &Json) -> Resultado<FonteDoComplemento> {
    let fonte = campo(objeto, "fonte")?;
    Ok(FonteDoComplemento {
        titulo: texto(fonte, "titulo")?,
        data: texto(fonte, "data")?,
        url: texto(fonte, "url")?,
        trecho: opcional(fonte, "trecho")?,
    })
}

fn periodo(linha: &Json) -> Resultado<Periodo> {
    Ok(Periodo { inicio: texto(linha, "inicio")?, fim: anulavel(linha, "fim")? })
}

fn alcance(linha: &Json) -> Resultado<Alcance> {
    Ok(Alcance { periodo: periodo(linha)?, excecoes: textos(linha, "excecoes")? })
}

fn cobranca(dado: &Json) -> Resultado<Cobranca> {
    let lida = texto(dado, "situacao")?;
    let situacao = [SituacaoDaCobranca::Provisoria, SituacaoDaCobranca::Confirmada]
        .into_iter()
        .find(|situacao| situacao.texto() == lida)
        .ok_or_else(|| quebrado("situacao"))?;
    Ok(Cobranca {
        inicio: texto(dado, "inicio")?,
        situacao,
        texto: texto(dado, "texto")?,
        antes: texto(dado, "antes")?,
        fonte: fonte(dado)?,
    })
}

fn aliquota_de_referencia(linha: &Json) -> Resultado<AliquotaDeReferencia> {
    let sigla = texto(linha, "tributo")?;
    let tributo = [Tributo::Cbs, Tributo::IbsUf, Tributo::IbsMun]
        .into_iter()
        .find(|tributo| tributo.sigla() == sigla)
        .ok_or_else(|| quebrado("tributo"))?;
    Ok(AliquotaDeReferencia {
        tributo,
        periodo: periodo(linha)?,
        valor: Decimal::ler(&texto(linha, "valor")?).ok_or_else(|| quebrado("valor"))?,
        fonte: fonte(linha)?,
    })
}

fn variante(linha: &Json) -> Resultado<VarianteDoSeletivo> {
    Ok(VarianteDoSeletivo {
        condicao: texto(linha, "condicao")?,
        ad_valorem: texto(linha, "adValorem")?,
        ad_rem: anulavel(linha, "adRem")?,
        unidade: opcional(linha, "unidade")?,
        conta: texto(linha, "conta")?,
        fim: opcional(linha, "fim")?,
    })
}

fn linha_do_seletivo(linha: &Json) -> Resultado<LinhaDoSeletivo> {
    let (nomenclatura, prefixo) = match opcional(linha, Nomenclatura::Ncm.campo())? {
        Some(prefixo) => (Nomenclatura::Ncm, prefixo),
        None => (Nomenclatura::Nbs, texto(linha, Nomenclatura::Nbs.campo())?),
    };
    let variantes = match linha.campo("variantes") {
        Some(_) => lista(linha, "variantes", variante)?,
        None => Vec::new(),
    };
    let aliquota = AliquotaDoSeletivo {
        ad_valorem: texto(linha, "adValorem")?,
        ad_rem: anulavel(linha, "adRem")?,
        unidade: anulavel(linha, "unidade")?,
        variantes,
        condicao: anulavel(linha, "condicao")?,
        fonte: fonte(linha)?,
    };
    Ok(LinhaDoSeletivo { nomenclatura, prefixo, alcance: alcance(linha)?, aliquota })
}

fn linha_sem_percentual(linha: &Json) -> Resultado<LinhaSemPercentual> {
    Ok(LinhaSemPercentual {
        prefixos_ncm: textos(linha, Nomenclatura::Ncm.campo())?,
        alcance: alcance(linha)?,
        item: SemPercentualFixo { texto: texto(linha, "texto")?, fonte: fonte(linha)? },
    })
}

impl Complementos {
    fn ler(conteudo: &str) -> Resultado<Self> {
        let raiz = Json::ler(conteudo).map_err(|_| ErroDeCalculo::base_invalida())?;
        Ok(Self {
            cobranca: cobranca(campo(&raiz, "cobranca")?)?,
            aliquotas: lista(&raiz, "aliquotas", aliquota_de_referencia)?,
            seletivo: lista(&raiz, "seletivo", linha_do_seletivo)?,
            sem_percentual_fixo: lista(&raiz, "seletivoSemPercentualFixo", linha_sem_percentual)?,
        })
    }

    pub(super) fn embutidos() -> Resultado<Self> {
        Self::ler(COMPLEMENTOS)
    }
}

#[cfg(test)]
mod tests {
    use super::{COMPLEMENTOS, Complementos};

    #[test]
    fn campo_ausente_ou_mal_escrito_e_recusado() {
        assert!(Complementos::ler(COMPLEMENTOS).is_ok());
        let nomes = ["cobranca", "situacao", "aliquotas", "tributo", "valor", "seletivo", "excecoes", "inicio", "fim"];
        for nome in nomes.into_iter().chain(["adValorem", "adRem", "fonte", "url", "seletivoSemPercentualFixo"]) {
            let mal_escrito = COMPLEMENTOS.replace(&format!("\"{nome}\":"), "\"outro\":");
            assert!(Complementos::ler(&mal_escrito).is_err(), "{nome}");
        }
    }
}
