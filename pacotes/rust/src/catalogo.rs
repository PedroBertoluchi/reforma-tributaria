use crate::Calculadora;
use crate::consultas::exigir_data;
use crate::erro::ErroDeCalculo;
use crate::json::Json;
use std::collections::HashMap;
use std::sync::OnceLock;

type R<T> = Result<T, ErroDeCalculo>;

const CATALOGO: &str = include_str!("../dados/catalogo.json");

static INDICE: OnceLock<R<Indice>> = OnceLock::new();

/// Município com o nome oficial.
#[derive(Debug, Clone, PartialEq)]
pub struct Municipio {
    /// Código IBGE.
    pub codigo: u32,
    /// Nome.
    pub nome: String,
}

/// Código NCM ou NBS com as descrições.
#[derive(Debug, Clone, PartialEq)]
pub struct ItemDeCatalogo {
    /// Código sem pontos.
    pub codigo: String,
    /// Descrição do próprio código.
    pub descricao: String,
    /// Descrições dos níveis, do mais geral até o próprio código.
    pub caminho: Vec<String>,
}

struct Entrada {
    item: ItemDeCatalogo,
    texto: String,
}

struct Indice {
    municipios: HashMap<u32, String>,
    ncm: Vec<Entrada>,
    nbs: Vec<Entrada>,
}

fn normalizar(texto: &str) -> String {
    texto
        .chars()
        .flat_map(char::to_lowercase)
        .filter(|c| !('\u{300}'..='\u{36f}').contains(c))
        .map(|c| match c {
            'á' | 'à' | 'â' | 'ã' | 'ä' | 'å' => 'a',
            'é' | 'è' | 'ê' | 'ë' | 'ẽ' => 'e',
            'í' | 'ì' | 'î' | 'ï' => 'i',
            'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
            'ú' | 'ù' | 'û' | 'ü' => 'u',
            'ç' => 'c',
            'ñ' => 'n',
            'ý' | 'ÿ' => 'y',
            outro => outro,
        })
        .collect()
}

fn ordem(nome: &str) -> Vec<(u8, char)> {
    normalizar(nome)
        .chars()
        .map(|c| match c {
            ' ' => (0, c),
            '-' => (1, c),
            '\'' => (2, c),
            _ => (3, c),
        })
        .collect()
}

fn linhas<'a>(raiz: &'a Json, tabela: &str, chave: &str, valor: &str) -> R<Vec<(&'a str, &'a str)>> {
    let invalido = || ErroDeCalculo::interno("Catalogo invalido");
    let tabela = raiz.campo(tabela).ok_or_else(invalido)?;
    let (Some(Json::Lista(colunas)), Some(Json::Lista(linhas))) = (tabela.campo("colunas"), tabela.campo("linhas")) else {
        return Err(invalido());
    };
    let posicao = |nome: &str| colunas.iter().position(|c| *c == Json::texto(nome)).ok_or_else(invalido);
    let (i, j) = (posicao(chave)?, posicao(valor)?);
    let texto = |v: Option<&'a Json>| match v {
        Some(Json::Texto(t) | Json::Num(t)) => Ok(t.as_str()),
        _ => Err(invalido()),
    };
    linhas
        .iter()
        .map(|l| match l {
            Json::Lista(l) => Ok((texto(l.get(i))?, texto(l.get(j))?)),
            _ => Err(invalido()),
        })
        .collect()
}

fn entradas(linhas: &[(&str, &str)]) -> Vec<Entrada> {
    let descricoes: HashMap<&str, &str> = linhas.iter().copied().collect();
    let mut lista: Vec<Entrada> = linhas
        .iter()
        .map(|(codigo, descricao)| {
            let caminho: Vec<String> =
                (1..=codigo.len()).filter_map(|n| codigo.get(..n)).filter_map(|p| descricoes.get(p)).map(|d| d.to_string()).collect();
            let texto = normalizar(&caminho.join(" "));
            Entrada { item: ItemDeCatalogo { codigo: codigo.to_string(), descricao: descricao.to_string(), caminho }, texto }
        })
        .collect();
    lista.sort_by(|a, b| a.item.codigo.cmp(&b.item.codigo));
    lista
}

fn carregar() -> R<Indice> {
    let raiz = Json::ler(CATALOGO).map_err(|_| ErroDeCalculo::interno("Catalogo invalido"))?;
    let municipios =
        linhas(&raiz, "municipios", "codigo", "nome")?.into_iter().filter_map(|(c, n)| Some((c.parse().ok()?, n.to_string()))).collect();
    Ok(Indice {
        municipios,
        ncm: entradas(&linhas(&raiz, "ncm", "codigo", "descricao")?),
        nbs: entradas(&linhas(&raiz, "nbs", "codigo", "descricao")?),
    })
}

fn indice() -> R<&'static Indice> {
    INDICE.get_or_init(carregar).as_ref().map_err(Clone::clone)
}

fn descricao(lista: &[Entrada], codigo: &str) -> Option<String> {
    let i = lista.binary_search_by(|e| e.item.codigo.as_str().cmp(codigo)).ok()?;
    lista.get(i).map(|e| e.item.descricao.clone())
}

impl Calculadora {
    /// Nome do município pelo código IBGE.
    pub fn nome_municipio(&self, codigo: u32) -> Option<String> {
        indice().ok()?.municipios.get(&codigo).cloned()
    }

    /// Municípios de uma UF com nome, em ordem alfabética.
    pub fn municipios_com_nome(&self, uf: &str) -> R<Vec<Municipio>> {
        let indice = indice()?;
        let mut lista: Vec<Municipio> = self
            .municipios(uf)?
            .into_iter()
            .map(|codigo| Municipio { codigo, nome: indice.municipios.get(&codigo).cloned().unwrap_or_default() })
            .collect();
        lista.sort_by_cached_key(|m| (ordem(&m.nome), m.codigo));
        Ok(lista)
    }

    /// Descrição de um código NCM.
    pub fn descricao_ncm(&self, codigo: &str) -> Option<String> {
        descricao(&indice().ok()?.ncm, codigo)
    }

    /// Descrição de um código NBS.
    pub fn descricao_nbs(&self, codigo: &str) -> Option<String> {
        descricao(&indice().ok()?.nbs, codigo)
    }

    /// Busca NCM pelo começo do código ou por palavras das descrições, sem acento nem caixa.
    pub fn buscar_ncm(&self, consulta: &str, data: Option<&str>) -> R<Vec<ItemDeCatalogo>> {
        self.buscar("ncm", &indice()?.ncm, consulta, data)
    }

    /// Busca NBS pelo começo do código ou por palavras das descrições, sem acento nem caixa.
    pub fn buscar_nbs(&self, consulta: &str, data: Option<&str>) -> R<Vec<ItemDeCatalogo>> {
        self.buscar("nbs", &indice()?.nbs, consulta, data)
    }

    fn buscar(&self, tabela: &str, lista: &[Entrada], consulta: &str, data: Option<&str>) -> R<Vec<ItemDeCatalogo>> {
        data.map(exigir_data).transpose()?;
        let base = self.base()?;
        let pedido: String = consulta.chars().take(200).collect();
        let pedido = pedido.trim();
        let numerico = pedido.chars().all(|c| c.is_ascii_digit() || c == '.' || c.is_whitespace());
        let digitos: String = if numerico { pedido.chars().filter(char::is_ascii_digit).collect() } else { String::new() };
        let normalizado = normalizar(pedido);
        let termos: Vec<&str> = normalizado.split_whitespace().collect();
        if termos.is_empty() {
            return Ok(Vec::new());
        }
        Ok(lista
            .iter()
            .filter(|e| if digitos.is_empty() { termos.iter().all(|t| e.texto.contains(t)) } else { e.item.codigo.starts_with(&digitos) })
            .filter(|e| data.is_none_or(|d| base.por(tabela, &e.item.codigo).any(|l| l.vigente(d))))
            .map(|e| e.item.clone())
            .collect())
    }
}
