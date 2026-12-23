use crate::Violacao;
use crate::erro::ErroDeCalculo;
use crate::json::Json;
use crate::tabelas::{TabelasDoSimples, Vigente, preencher};
use std::sync::OnceLock;

const TEXTO: &str = include_str!("../../dados/simples.json");
const URL: &str = "http://localhost/calculadora/observabilidade/simples-nacional/erros?codigo=";

static EMBUTIDO: OnceLock<Result<Catalogo, ErroDeCalculo>> = OnceLock::new();

pub(super) struct Catalogo {
    pub(super) dados: TabelasDoSimples,
    raiz: Json,
}

impl Catalogo {
    pub(super) fn embutido() -> Result<&'static Catalogo, ErroDeCalculo> {
        EMBUTIDO
            .get_or_init(|| {
                let raiz = Json::ler(TEXTO).map_err(|_| ErroDeCalculo::base_invalida())?;
                Ok(Catalogo { dados: TabelasDoSimples::carregar(&raiz)?, raiz })
            })
            .as_ref()
            .map_err(Clone::clone)
    }

    fn enumerado(&self, enumeracao: &str, chave: &str, valor: &str, campo: &str) -> &str {
        let regras = self.raiz.campo("regras");
        let lista = regras.and_then(|regras| regras.campo("enumeracoes")).and_then(|todas| todas.campo(enumeracao));
        let Some(Json::Lista(itens)) = lista else { return "" };
        itens
            .iter()
            .find(|item| item.campo_texto(chave) == Some(valor))
            .and_then(|item| item.campo_texto(campo))
            .unwrap_or_default()
    }

    pub(super) fn erro(&self, codigo: &str, ponteiro: &str, detalhe: &str) -> Violacao {
        Violacao {
            r#type: format!("{URL}{codigo}"),
            title: self.enumerado("CodigoValidacaoSimples", "code", codigo, "titulo").into(),
            code: codigo.into(),
            pointer: ponteiro.into(),
            detail: detalhe.into(),
        }
    }

    pub(super) fn global(&self, codigo: &str, campo: &str, detalhe: &str) -> Violacao {
        self.erro(codigo, &format!("#/{campo}"), detalhe)
    }

    pub(super) fn motivo(&self, nome: &str, argumentos: &[&str]) -> Json {
        let modelo = self.enumerado("MotivoNaoCalculoSimplesEnum", "nome", nome, "descricaoBase");
        let descricao = preencher(modelo, argumentos);
        Json::Obj(vec![("codigo".into(), Json::texto(nome)), ("descricao".into(), Json::Texto(descricao))])
    }
}

pub(super) fn recente<'a, T: Vigente>(linhas: impl Iterator<Item = &'a T>) -> Option<&'a T> {
    linhas.reduce(|atual, outra| if outra.inicio() > atual.inicio() { outra } else { atual })
}
