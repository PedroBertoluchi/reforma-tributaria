use super::{Nomenclatura, TratamentoDoItem, cst_da_situacao, exigir_data};
use crate::Calculadora;
use crate::calculo::anexo_aceita;
use crate::erro::{ErroDeCalculo, Resultado};
use crate::tabelas::{Base, ClassificacaoTributaria, NomenclaturaAplicavel, Vigente};

const CARACTERES_MAXIMOS_DO_CODIGO: usize = 20;

pub(super) fn codigo_numerico(codigo: &str) -> Option<String> {
    if codigo.chars().nth(CARACTERES_MAXIMOS_DO_CODIGO).is_some() {
        return None;
    }
    let limpo: String = codigo.chars().filter(|caractere| !matches!(caractere, '\0'..=' ' | '.' | '\u{a0}')).collect();
    let valido = (2..=9).contains(&limpo.len()) && limpo.bytes().all(|byte| byte.is_ascii_digit());
    valido.then_some(limpo)
}

fn vinculos_por_prefixo<'a>(
    base: &'a Base,
    nomenclatura: Nomenclatura,
    codigo: &str,
    data: &str,
) -> Vec<&'a NomenclaturaAplicavel> {
    let mut vinculos: Vec<&NomenclaturaAplicavel> = nomenclatura
        .anexos(base)
        .vigentes(data)
        .filter(|linha| !linha.codigo.is_empty() && codigo.starts_with(&linha.codigo))
        .collect();
    vinculos.sort_by_key(|linha| std::cmp::Reverse(linha.codigo.len()));
    vinculos
}

fn tratamentos_da_nomenclatura(
    base: &Base,
    nomenclatura: Nomenclatura,
    codigo: &str,
    data: &str,
) -> Resultado<Vec<TratamentoDoItem>> {
    let mut tratamentos: Vec<TratamentoDoItem> = Vec::new();
    for vinculo in vinculos_por_prefixo(base, nomenclatura, codigo, data) {
        let id = vinculo.classificacao.as_str();
        let vigente = |linha: &&ClassificacaoTributaria| linha.id == id && linha.vigente(data);
        let Some(classificacao) = base.tabelas.classificacoes.todas().find(vigente) else { continue };
        let repetida = tratamentos.iter().any(|lido| lido.c_class_trib == classificacao.codigo);
        if repetida || !anexo_aceita(base, nomenclatura, codigo, classificacao, data) {
            continue;
        }
        tratamentos.push(TratamentoDoItem {
            c_class_trib: classificacao.codigo.clone(),
            cst: cst_da_situacao(base, &classificacao.situacao)?,
            nomenclatura,
            prefixo: vinculo.codigo.clone(),
        });
    }
    Ok(tratamentos)
}

impl Calculadora {
    /// Classificações que a base vincula a um NCM ou NBS na data, do prefixo mais longo ao mais curto.
    pub fn tratamentos_do_item(&self, codigo: &str, data: &str) -> Resultado<Vec<TratamentoDoItem>> {
        exigir_data(data)?;
        let Some(limpo) = codigo_numerico(codigo) else {
            let recebido: String = codigo.chars().take(40).collect();
            return Err(ErroDeCalculo::consulta_invalida(format!("Código NCM ou NBS inválido: {recebido}")));
        };
        let base = self.base()?;
        let existentes: Vec<Nomenclatura> = [Nomenclatura::Ncm, Nomenclatura::Nbs]
            .into_iter()
            .filter(|nomenclatura| nomenclatura.cadastro(&base).vigente(&limpo, data).is_some())
            .collect();
        if existentes.is_empty() {
            let nbs = limpo.len() == Nomenclatura::Nbs.tamanho();
            let excecao = if nbs { "NbsNaoEncontrada" } else { "NcmNaoEncontrada" };
            return Err(base.recusa(excecao, &[&limpo, data]));
        }
        let mut tratamentos: Vec<TratamentoDoItem> = Vec::new();
        for nomenclatura in existentes {
            tratamentos.extend(tratamentos_da_nomenclatura(&base, nomenclatura, &limpo, data)?);
        }
        tratamentos.sort_by(|primeiro, segundo| {
            let por_especificidade = segundo.prefixo.len().cmp(&primeiro.prefixo.len());
            por_especificidade.then_with(|| primeiro.c_class_trib.cmp(&segundo.c_class_trib))
        });
        Ok(tratamentos)
    }
}
