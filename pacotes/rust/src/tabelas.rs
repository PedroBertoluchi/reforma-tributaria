use crate::decimal::Decimal;
use crate::erro::ErroDeCalculo;
use crate::json::Json;
use std::collections::HashMap;

const CHAVES: [(&str, &str); 25] = [
    ("aliquotasAdRem", "id"),
    ("aliquotasAdRemProduto", "ncm"),
    ("aliquotasAdValorem", "id"),
    ("aliquotasAdValoremProduto", "ncm"),
    ("aliquotasAdValoremServico", "nbs"),
    ("aliquotasPadrao", "referencia"),
    ("aliquotasReferencia", "tributo"),
    ("classificacoes", "codigo"),
    ("excecoesNcmAplicavel", "vinculo"),
    ("excecoesNbsAplicavel", "vinculo"),
    ("fundamentacoes", "classificacao"),
    ("municipios", "codigo"),
    ("nbs", "codigo"),
    ("nbsAplicavel", "classificacao"),
    ("ncm", "codigo"),
    ("ncmAplicavel", "classificacao"),
    ("percentuaisReducao", "classificacao"),
    ("situacoesTributarias", "id"),
    ("tiposDfe", "tipo"),
    ("tiposDfeClassificacoes", "classificacao"),
    ("tratamentos", "id"),
    ("tratamentosClassificacoes", "classificacao"),
    ("tributos", "id"),
    ("tributosSituacoes", "tributo"),
    ("ufs", "sigla"),
];

#[derive(Default)]
struct Tabela {
    colunas: HashMap<String, usize>,
    linhas: Vec<Vec<Json>>,
    indice: HashMap<String, Vec<usize>>,
}

pub struct Base {
    tabelas: HashMap<String, Tabela>,
    erros: Json,
}

#[derive(Clone, Copy)]
pub struct Linha<'a> {
    colunas: &'a HashMap<String, usize>,
    valores: &'a [Json],
}

fn chave(v: &Json) -> &str {
    match v {
        Json::Texto(t) | Json::Num(t) => t,
        _ => "",
    }
}

impl<'a> Linha<'a> {
    fn valor(&self, coluna: &str) -> Option<&'a Json> {
        self.colunas.get(coluna).and_then(|&i| self.valores.get(i))
    }

    pub fn s(&self, coluna: &str) -> &'a str {
        self.valor(coluna).map_or("", chave)
    }

    pub fn b(&self, coluna: &str) -> bool {
        self.valor(coluna) == Some(&Json::Bool(true))
    }

    pub fn d(&self, coluna: &str) -> Option<Decimal> {
        Decimal::ler(self.s(coluna))
    }

    pub fn vigente(&self, data: &str) -> bool {
        let fim = self.s("fim");
        self.s("inicio") <= data && (fim.is_empty() || fim >= data)
    }
}

impl Base {
    pub fn carregar(nucleo: &str) -> Result<Self, ErroDeCalculo> {
        let invalido = || ErroDeCalculo::interno("Base de dados invalida");
        let raiz = Json::ler(nucleo).map_err(|_| invalido())?;
        let Some(Json::Obj(todas)) = raiz.campo("tabelas") else {
            return Err(invalido());
        };
        let mut tabelas = HashMap::new();
        for (nome, t) in todas {
            let (Some(Json::Lista(colunas)), Some(Json::Lista(linhas))) = (t.campo("colunas"), t.campo("linhas")) else {
                return Err(invalido());
            };
            let mut tabela =
                Tabela { colunas: colunas.iter().enumerate().map(|(i, c)| (chave(c).to_string(), i)).collect(), ..Tabela::default() };
            tabela.linhas = linhas.iter().filter_map(|l| if let Json::Lista(v) = l { Some(v.clone()) } else { None }).collect();
            let coluna = CHAVES.iter().find(|(t, _)| t == nome).and_then(|(_, c)| tabela.colunas.get(*c)).copied();
            if let Some(c) = coluna {
                for (i, l) in tabela.linhas.iter().enumerate() {
                    let k = l.get(c).map_or("", chave).to_string();
                    tabela.indice.entry(k).or_default().push(i);
                }
            }
            tabelas.insert(nome.clone(), tabela);
        }
        Ok(Self { tabelas, erros: raiz.campo("erros").cloned().ok_or_else(invalido)? })
    }

    pub fn todas<'a>(&'a self, tabela: &str) -> impl Iterator<Item = Linha<'a>> {
        self.tabelas.get(tabela).into_iter().flat_map(|t| t.linhas.iter().map(|v| Linha { colunas: &t.colunas, valores: v }))
    }

    pub fn por<'a>(&'a self, tabela: &str, valor: &str) -> impl Iterator<Item = Linha<'a>> {
        self.tabelas.get(tabela).into_iter().flat_map(move |t| {
            t.indice.get(valor).into_iter().flatten().filter_map(|&i| t.linhas.get(i)).map(|v| Linha { colunas: &t.colunas, valores: v })
        })
    }

    pub fn problema(&self, codigo: &str) -> Option<&Json> {
        match self.erros.campo("problemas") {
            Some(Json::Lista(l)) if !codigo.is_empty() => l.iter().find(|p| p.campo("codigo").map(chave) == Some(codigo)),
            _ => None,
        }
    }

    pub fn erro(&self, excecao: &str, modelo: &str, argumentos: &[&str]) -> ErroDeCalculo {
        let nome = format!("{excecao}Exception");
        let definicao = self.erros.campo("excecoes").and_then(|e| e.campo(&nome));
        let status = definicao.and_then(|d| d.campo("status")).map(chave).and_then(|s| s.parse().ok()).unwrap_or(500);
        let texto = definicao.and_then(|d| d.campo("mensagens")).and_then(|m| m.campo(modelo)).map_or(modelo, chave);
        let mut argumentos = argumentos.iter();
        let mut mensagem = String::new();
        let mut resto = texto.chars().peekable();
        while let Some(c) = resto.next() {
            if c == '%' && resto.next_if(|d| matches!(d, 's' | 'd')).is_some() {
                mensagem.push_str(argumentos.next().copied().unwrap_or("null"));
            } else {
                mensagem.push(c);
            }
        }
        let problema = match self.erros.campo("problemas") {
            Some(Json::Lista(l)) => l.iter().find(|p| p.campo("excecao").map(chave) == Some(&nome)),
            _ => None,
        };
        let do_problema = |c: &str, padrao: &str| problema.and_then(|p| p.campo(c)).map_or(padrao, chave).to_string();
        ErroDeCalculo {
            status,
            codigo: do_problema("codigo", ""),
            mensagem,
            titulo: do_problema("titulo", "Erro de sistema não previsto"),
            caminho: do_problema("caminho", "erro-de-sistema-nao-previsto"),
            erros: Box::default(),
        }
    }
}
