use crate::erro::ErroDeCalculo;
use crate::json::Json;
use crate::tabelas::{Base, Linha};
use std::sync::OnceLock;

const TEXTO: &str = include_str!("../../dados/simples.json");
const URL: &str = "http://localhost/calculadora/observabilidade/simples-nacional/erros?codigo=";

static EMBUTIDO: OnceLock<Result<Catalogo, ErroDeCalculo>> = OnceLock::new();

pub(super) struct Catalogo {
    pub(super) dados: Base,
    raiz: Json,
}

impl Catalogo {
    pub(super) fn embutido() -> Result<&'static Catalogo, ErroDeCalculo> {
        EMBUTIDO
            .get_or_init(|| {
                let raiz = Json::ler(TEXTO).map_err(|_| ErroDeCalculo::interno("Base de dados invalida"))?;
                Ok(Catalogo { dados: Base::carregar(TEXTO)?, raiz })
            })
            .as_ref()
            .map_err(Clone::clone)
    }

    fn enumerado(&self, enumeracao: &str, chave: &str, valor: &str, campo: &str) -> &str {
        let lista = self.raiz.campo("regras").and_then(|r| r.campo("enumeracoes")).and_then(|e| e.campo(enumeracao));
        let Some(Json::Lista(itens)) = lista else { return "" };
        match itens.iter().find(|i| matches!(i.campo(chave), Some(Json::Texto(t)) if t == valor)).and_then(|i| i.campo(campo)) {
            Some(Json::Texto(t)) => t,
            _ => "",
        }
    }

    pub(super) fn erro(&self, codigo: &str, ponteiro: &str, detalhe: &str) -> Json {
        let titulo = self.enumerado("CodigoValidacaoSimples", "code", codigo, "titulo");
        Json::Obj(vec![
            ("type".into(), Json::Texto(format!("{URL}{codigo}"))),
            ("title".into(), Json::texto(titulo)),
            ("code".into(), Json::texto(codigo)),
            ("pointer".into(), Json::texto(ponteiro)),
            ("detail".into(), Json::texto(detalhe)),
        ])
    }

    pub(super) fn global(&self, codigo: &str, campo: &str, detalhe: &str) -> Json {
        self.erro(codigo, &format!("#/{campo}"), detalhe)
    }

    pub(super) fn motivo(&self, nome: &str, argumentos: &[&str]) -> Json {
        let modelo = self.enumerado("MotivoNaoCalculoSimplesEnum", "nome", nome, "descricaoBase");
        let mut partes = modelo.split("%s");
        let mut descricao = partes.next().unwrap_or("").to_string();
        for (i, parte) in partes.enumerate() {
            descricao.push_str(argumentos.get(i).copied().unwrap_or("null"));
            descricao.push_str(parte);
        }
        Json::Obj(vec![("codigo".into(), Json::texto(nome)), ("descricao".into(), Json::Texto(descricao))])
    }
}

pub(super) fn vigentes<'a>(base: &'a Base, tabela: &str, data: &'a str) -> impl Iterator<Item = Linha<'a>> {
    base.todas(tabela).filter(move |l| l.vigente(data))
}

pub(super) fn recente<'a>(linhas: impl Iterator<Item = Linha<'a>>) -> Option<Linha<'a>> {
    linhas.reduce(|a, b| if b.s("inicio") > a.s("inicio") { b } else { a })
}
