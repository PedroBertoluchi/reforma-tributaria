use super::Base;
use super::leitura::Celula;
use crate::erro::{ErroDeCalculo, NAO_PREVISTO, NULO_DO_JAVA, Resultado, TITULO_NAO_PREVISTO};
use crate::json::Json;
use std::collections::HashMap;

struct Excecao {
    status: u16,
    mensagens: HashMap<String, String>,
}

pub(crate) struct Problema {
    pub(crate) codigo: Option<String>,
    excecao: String,
    titulo: String,
    caminho: String,
    pub(crate) estado: Option<String>,
    pub(crate) campo: Option<String>,
}

pub(super) struct CatalogoDeErros {
    excecoes: HashMap<String, Excecao>,
    problemas: Vec<Problema>,
}

fn campo_quebrado(nome: &str) -> ErroDeCalculo {
    ErroDeCalculo::base_invalida_porque(&format!("\"erros\" tem o campo {nome} ausente ou de tipo errado"))
}

fn lido<T: Celula>(objeto: &Json, nome: &str) -> Resultado<T> {
    objeto.ultimo_campo_ou_nulo(&[nome]).and_then(T::ler).ok_or_else(|| campo_quebrado(nome))
}

fn membros<'a>(objeto: &'a Json, nome: &str) -> Resultado<&'a [(String, Json)]> {
    match objeto.campo(nome) {
        Some(Json::Obj(membros)) => Ok(membros),
        _ => Err(campo_quebrado(nome)),
    }
}

impl Excecao {
    fn ler(definicao: &Json) -> Resultado<Self> {
        let mensagens = membros(definicao, "mensagens")?
            .iter()
            .map(|(modelo, texto)| Ok((modelo.clone(), String::ler(texto).ok_or_else(|| campo_quebrado("mensagens"))?)))
            .collect::<Resultado<_>>()?;
        Ok(Self { status: lido(definicao, "status")?, mensagens })
    }
}

impl Problema {
    fn ler(definicao: &Json) -> Resultado<Self> {
        Ok(Self {
            codigo: lido(definicao, "codigo")?,
            excecao: lido(definicao, "excecao")?,
            titulo: lido(definicao, "titulo")?,
            caminho: lido(definicao, "caminho")?,
            estado: lido(definicao, "estado")?,
            campo: lido(definicao, "campo")?,
        })
    }
}

impl CatalogoDeErros {
    pub(super) fn ler(raiz: &Json) -> Resultado<Self> {
        let erros = raiz.campo("erros").ok_or_else(ErroDeCalculo::base_invalida)?;
        let excecoes = membros(erros, "excecoes")?
            .iter()
            .map(|(nome, definicao)| Ok((nome.clone(), Excecao::ler(definicao)?)))
            .collect::<Resultado<_>>()?;
        let Some(Json::Lista(problemas)) = erros.campo("problemas") else {
            return Err(campo_quebrado("problemas"));
        };
        let problemas = problemas.iter().map(Problema::ler).collect::<Resultado<_>>()?;
        Ok(Self { excecoes, problemas })
    }
}

pub(crate) fn preencher(modelo: &str, argumentos: &[&str]) -> String {
    let mut argumentos = argumentos.iter();
    let mut mensagem = String::new();
    let mut resto = modelo.chars().peekable();
    while let Some(caractere) = resto.next() {
        if caractere == '%' && resto.next_if(|proximo| matches!(proximo, 's' | 'd')).is_some() {
            mensagem.push_str(argumentos.next().copied().unwrap_or(NULO_DO_JAVA));
        } else {
            mensagem.push(caractere);
        }
    }
    mensagem
}

impl Base {
    pub(crate) fn problema(&self, codigo: &str) -> Option<&Problema> {
        self.erros.problemas.iter().find(|problema| problema.codigo.as_deref() == Some(codigo))
    }

    fn montar<'a>(
        &'a self,
        excecao: &str,
        argumentos: &[&str],
        modelo: impl FnOnce(&'a Excecao) -> Option<&'a str>,
    ) -> ErroDeCalculo {
        let nome = format!("{excecao}Exception");
        let definicao = self.erros.excecoes.get(&nome);
        let Some((status, texto)) = definicao.and_then(|definicao| Some((definicao.status, modelo(definicao)?))) else {
            return ErroDeCalculo::base_invalida_porque(&format!("\"erros\" não tem a mensagem de {nome}"));
        };
        let problema = self.erros.problemas.iter().find(|problema| problema.excecao == nome);
        ErroDeCalculo {
            status,
            codigo: problema.and_then(|problema| problema.codigo.clone()),
            mensagem: preencher(texto, argumentos),
            titulo: problema.map_or(TITULO_NAO_PREVISTO, |problema| &problema.titulo).to_string(),
            caminho: problema.map_or(NAO_PREVISTO, |problema| &problema.caminho).to_string(),
            erros: Box::default(),
        }
    }

    pub(crate) fn erro(&self, excecao: &str, modelo: &str, argumentos: &[&str]) -> ErroDeCalculo {
        self.montar(excecao, argumentos, |definicao| definicao.mensagens.get(modelo).map(String::as_str))
    }

    pub(crate) fn recusa(&self, excecao: &str, argumentos: &[&str]) -> ErroDeCalculo {
        self.erro(excecao, "MESSAGE", argumentos)
    }

    pub(crate) fn recusa_generica<'a>(&'a self, mensagem: &'a str) -> ErroDeCalculo {
        self.montar("ErroGenericoValidacao", &[], |_| Some(mensagem))
    }

    pub(crate) fn campo_invalido<'a>(&'a self, mensagem: &'a str) -> ErroDeCalculo {
        self.montar("CampoInvalido", &[], |_| Some(mensagem))
    }
}
