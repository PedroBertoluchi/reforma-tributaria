use crate::decimal::Decimal;
use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;
use std::collections::HashMap;
use std::marker::PhantomData;

pub(super) fn texto_da_celula(valor: &Json) -> &str {
    match valor {
        Json::Texto(texto) | Json::Num(texto) => texto,
        _ => "",
    }
}

pub(super) trait Celula: Sized {
    fn ler(valor: &Json) -> Option<Self>;
}

impl Celula for String {
    fn ler(valor: &Json) -> Option<Self> {
        match valor {
            Json::Texto(texto) | Json::Num(texto) => Some(texto.clone()),
            _ => None,
        }
    }
}

impl Celula for bool {
    fn ler(valor: &Json) -> Option<Self> {
        match valor {
            Json::Bool(logico) => Some(*logico),
            _ => None,
        }
    }
}

impl Celula for Decimal {
    fn ler(valor: &Json) -> Option<Self> {
        Decimal::ler(texto_da_celula(valor))
    }
}

macro_rules! celula_inteira {
    ($($tipo:ty),+) => {
        $(
            impl Celula for $tipo {
                fn ler(valor: &Json) -> Option<Self> {
                    texto_da_celula(valor).parse().ok()
                }
            }
        )+
    };
}

celula_inteira!(i32, i64, u16, usize);

impl<T: Celula> Celula for Option<T> {
    fn ler(valor: &Json) -> Option<Self> {
        match valor {
            Json::Nulo => Some(None),
            Json::Texto(texto) if texto.is_empty() => Some(None),
            presente => T::ler(presente).map(Some),
        }
    }
}

pub(super) trait LinhaDeTabela: Sized {
    fn ler(cabecalho: &Cabecalho, linhas: &[&[Json]]) -> Resultado<Vec<Self>>;
}

#[derive(Clone, Copy)]
pub(super) struct ColunaRenomeada {
    pub(super) campo: &'static str,
    pub(super) coluna: &'static str,
}

pub(super) struct Cabecalho<'a> {
    tabela: &'static str,
    colunas: &'a [Json],
    renomeada: Option<ColunaRenomeada>,
}

pub(super) struct Coluna<T> {
    tabela: &'static str,
    nome: &'static str,
    posicao: usize,
    tipo: PhantomData<T>,
}

impl Cabecalho<'_> {
    pub(super) fn coluna<T: Celula>(&self, campo: &str, coluna: &'static str) -> Resultado<Coluna<T>> {
        let nome = match self.renomeada {
            Some(renomeada) if renomeada.campo == campo => renomeada.coluna,
            _ => coluna,
        };
        let posicao = self.colunas.iter().rposition(|lida| texto_da_celula(lida) == nome);
        let posicao =
            posicao.ok_or_else(|| ErroDeCalculo::tabela_invalida(self.tabela, &format!("não tem a coluna {nome}")))?;
        Ok(Coluna { tabela: self.tabela, nome, posicao, tipo: PhantomData })
    }
}

impl<T: Celula> Coluna<T> {
    pub(super) fn ler(&self, linha: &[Json]) -> Resultado<T> {
        linha.get(self.posicao).and_then(T::ler).ok_or_else(|| {
            let motivo = format!("tem valor de tipo errado na coluna {}", self.nome);
            ErroDeCalculo::tabela_invalida(self.tabela, &motivo)
        })
    }
}

struct Definicao<'a> {
    colunas: &'a [Json],
    linhas: Vec<&'a [Json]>,
}

pub(super) struct Definicoes<'a>(HashMap<&'a str, Definicao<'a>>);

impl<'a> Definicao<'a> {
    fn ler(nome: &str, definicao: &'a Json) -> Resultado<Self> {
        let (Some(Json::Lista(colunas)), Some(Json::Lista(linhas))) =
            (definicao.campo("colunas"), definicao.campo("linhas"))
        else {
            return Err(ErroDeCalculo::base_invalida());
        };
        let linhas = linhas
            .iter()
            .map(|linha| match linha {
                Json::Lista(valores) if valores.len() == colunas.len() => Ok(valores.as_slice()),
                _ => Err(ErroDeCalculo::tabela_invalida(nome, "tem linha diferente das colunas")),
            })
            .collect::<Resultado<_>>()?;
        Ok(Self { colunas, linhas })
    }
}

impl<'a> Definicoes<'a> {
    pub(super) fn ler(raiz: &'a Json) -> Resultado<Self> {
        let Some(Json::Obj(tabelas)) = raiz.campo("tabelas") else {
            return Err(ErroDeCalculo::base_invalida());
        };
        let definicoes = tabelas
            .iter()
            .map(|(nome, definicao)| Ok((nome.as_str(), Definicao::ler(nome, definicao)?)))
            .collect::<Resultado<_>>()?;
        Ok(Self(definicoes))
    }

    pub(super) fn tabela<T: LinhaDeTabela>(
        &self,
        nome: &'static str,
        renomeada: Option<ColunaRenomeada>,
    ) -> Resultado<Tabela<T>> {
        let definicao = self.0.get(nome).ok_or_else(|| ErroDeCalculo::tabela_invalida(nome, "está ausente"))?;
        let cabecalho = Cabecalho { tabela: nome, colunas: definicao.colunas, renomeada };
        let linhas = T::ler(&cabecalho, &definicao.linhas)?;
        Ok(Tabela { nome, linhas, indice: HashMap::new() })
    }
}

pub(crate) trait Vigente {
    fn inicio(&self) -> &str;
    fn fim(&self) -> Option<&str>;

    fn vigente(&self, data: &str) -> bool {
        self.inicio() <= data && self.fim().is_none_or(|fim| fim >= data)
    }
}

pub(crate) struct Tabela<T> {
    nome: &'static str,
    linhas: Vec<T>,
    indice: HashMap<String, Vec<usize>>,
}

impl<T> Tabela<T> {
    pub(super) fn indexada(mut self, chave: fn(&T) -> &str) -> Self {
        for (posicao, linha) in self.linhas.iter().enumerate() {
            self.indice.entry(chave(linha).to_string()).or_default().push(posicao);
        }
        self
    }

    pub(crate) fn nome(&self) -> &'static str {
        self.nome
    }

    pub(crate) fn todas(&self) -> std::slice::Iter<'_, T> {
        self.linhas.iter()
    }

    pub(crate) fn por<'a>(&'a self, chave: &str) -> impl Iterator<Item = &'a T> + use<'a, T> {
        let posicoes = self.indice.get(chave).into_iter().flatten();
        posicoes.filter_map(|&posicao| self.linhas.get(posicao))
    }
}

impl<T: Vigente> Tabela<T> {
    pub(crate) fn vigente(&self, chave: &str, data: &str) -> Option<&T> {
        self.por(chave).find(|linha| linha.vigente(data))
    }

    pub(crate) fn vigentes<'a, 'b>(&'a self, data: &'b str) -> impl Iterator<Item = &'a T> + use<'a, 'b, T> {
        self.todas().filter(move |linha| linha.vigente(data))
    }
}
