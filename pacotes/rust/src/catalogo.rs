use crate::Calculadora;
use crate::consultas::exigir_data;
use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;
use crate::nomenclatura::Nomenclatura;
use std::collections::HashMap;
use std::sync::OnceLock;

const CATALOGO: &str = include_str!("../dados/catalogo.json");

static INDICE: OnceLock<Resultado<Indice>> = OnceLock::new();

/// Município com o nome oficial.
#[derive(Debug, Clone, PartialEq)]
pub struct Municipio {
    /// Código IBGE.
    pub codigo: u32,
    /// Nome; `None` quando o catálogo embutido não tem o município, como um criado na base de
    /// [`Calculadora::com_nucleo`].
    pub nome: Option<String>,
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

struct LinhaDeCatalogo<'a> {
    codigo: &'a str,
    descricao: &'a str,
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
        .map(|caractere| match caractere {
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
        .map(|caractere| match caractere {
            ' ' => (0, caractere),
            '-' => (1, caractere),
            '\'' => (2, caractere),
            _ => (3, caractere),
        })
        .collect()
}

fn invalido() -> ErroDeCalculo {
    ErroDeCalculo::interno("Catálogo inválido")
}

fn linhas<'a>(raiz: &'a Json, tabela: &str, chave: &str, valor: &str) -> Resultado<Vec<LinhaDeCatalogo<'a>>> {
    let tabela = raiz.campo(tabela).ok_or_else(invalido)?;
    let (Some(Json::Lista(colunas)), Some(Json::Lista(linhas))) = (tabela.campo("colunas"), tabela.campo("linhas"))
    else {
        return Err(invalido());
    };
    let posicao = |nome: &str| colunas.iter().position(|coluna| *coluna == Json::texto(nome)).ok_or_else(invalido);
    let (da_chave, do_valor) = (posicao(chave)?, posicao(valor)?);
    let texto = |celula: Option<&'a Json>| match celula {
        Some(Json::Texto(texto) | Json::Num(texto)) => Ok(texto.as_str()),
        _ => Err(invalido()),
    };
    linhas
        .iter()
        .map(|linha| match linha {
            Json::Lista(celulas) => {
                Ok(LinhaDeCatalogo { codigo: texto(celulas.get(da_chave))?, descricao: texto(celulas.get(do_valor))? })
            }
            _ => Err(invalido()),
        })
        .collect()
}

fn entradas(linhas: &[LinhaDeCatalogo]) -> Vec<Entrada> {
    let descricoes: HashMap<&str, &str> = linhas.iter().map(|linha| (linha.codigo, linha.descricao)).collect();
    let mut lista: Vec<Entrada> = linhas
        .iter()
        .map(|&LinhaDeCatalogo { codigo, descricao }| {
            let caminho: Vec<String> = (1..=codigo.len())
                .filter_map(|tamanho| codigo.get(..tamanho))
                .filter_map(|prefixo| descricoes.get(prefixo))
                .map(|descricao| descricao.to_string())
                .collect();
            let texto = normalizar(&caminho.join(" "));
            Entrada {
                item: ItemDeCatalogo { codigo: codigo.to_string(), descricao: descricao.to_string(), caminho },
                texto,
            }
        })
        .collect();
    lista.sort_by(|a, b| a.item.codigo.cmp(&b.item.codigo));
    lista
}

fn carregar() -> Resultado<Indice> {
    let raiz = Json::ler(CATALOGO).map_err(|_| invalido())?;
    let municipios = linhas(&raiz, "municipios", "codigo", "nome")?
        .into_iter()
        .filter_map(|linha| Some((linha.codigo.parse().ok()?, linha.descricao.to_string())))
        .collect();
    Ok(Indice {
        municipios,
        ncm: entradas(&linhas(&raiz, "ncm", "codigo", "descricao")?),
        nbs: entradas(&linhas(&raiz, "nbs", "codigo", "descricao")?),
    })
}

fn indice() -> Resultado<&'static Indice> {
    INDICE.get_or_init(carregar).as_ref().map_err(Clone::clone)
}

fn descricao(lista: &[Entrada], codigo: &str) -> Option<String> {
    let posicao = lista.binary_search_by(|entrada| entrada.item.codigo.as_str().cmp(codigo)).ok()?;
    lista.get(posicao).map(|entrada| entrada.item.descricao.clone())
}

impl Calculadora {
    /// Nome do município pelo código IBGE.
    pub fn nome_municipio(&self, codigo: u32) -> Option<String> {
        indice().ok()?.municipios.get(&codigo).cloned()
    }

    /// Municípios de uma UF com nome, em ordem alfabética.
    pub fn municipios_com_nome(&self, uf: &str) -> Resultado<Vec<Municipio>> {
        let indice = indice()?;
        let mut lista: Vec<Municipio> = self
            .municipios(uf)?
            .into_iter()
            .map(|codigo| Municipio { codigo, nome: indice.municipios.get(&codigo).cloned() })
            .collect();
        lista.sort_by_cached_key(|m| (ordem(m.nome.as_deref().unwrap_or_default()), m.codigo));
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
    pub fn buscar_ncm(&self, consulta: &str, data: Option<&str>) -> Resultado<Vec<ItemDeCatalogo>> {
        self.buscar(Nomenclatura::Ncm, &indice()?.ncm, consulta, data)
    }

    /// Busca NBS pelo começo do código ou por palavras das descrições, sem acento nem caixa.
    pub fn buscar_nbs(&self, consulta: &str, data: Option<&str>) -> Resultado<Vec<ItemDeCatalogo>> {
        self.buscar(Nomenclatura::Nbs, &indice()?.nbs, consulta, data)
    }

    fn buscar(
        &self,
        nomenclatura: Nomenclatura,
        lista: &[Entrada],
        consulta: &str,
        data: Option<&str>,
    ) -> Resultado<Vec<ItemDeCatalogo>> {
        data.map(exigir_data).transpose()?;
        let base = self.base()?;
        let pedido: String = consulta.chars().take(200).collect();
        let pedido = pedido.trim();
        let numerico = pedido.chars().all(|c| c.is_ascii_digit() || c == '.' || c.is_whitespace());
        let digitos: String =
            if numerico { pedido.chars().filter(char::is_ascii_digit).collect() } else { String::new() };
        let normalizado = normalizar(pedido);
        let termos: Vec<&str> = normalizado.split_whitespace().collect();
        if termos.is_empty() {
            return Ok(Vec::new());
        }
        Ok(lista
            .iter()
            .filter(|entrada| {
                if digitos.is_empty() {
                    termos.iter().all(|termo| entrada.texto.contains(termo))
                } else {
                    entrada.item.codigo.starts_with(&digitos)
                }
            })
            .filter(|entrada| {
                let cadastro = nomenclatura.cadastro(&base);
                data.is_none_or(|data| cadastro.vigente(&entrada.item.codigo, data).is_some())
            })
            .map(|entrada| entrada.item.clone())
            .collect())
    }
}
