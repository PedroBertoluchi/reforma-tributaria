use crate::json::Json;
use crate::saida::objeto;
use crate::serializacao::Serializavel;
use crate::{Violacao, rota_completa, simples};

/// Recusa do motor, com o status, o título e a mensagem do serviço oficial.
#[derive(Debug, Clone, PartialEq)]
pub struct ErroDeCalculo {
    /// Status HTTP do serviço oficial.
    pub status: u16,
    /// Código do problema, quando o motor informa.
    pub codigo: Option<String>,
    /// Mensagem (`detail`).
    pub mensagem: String,
    /// Título (`title`).
    pub titulo: String,
    /// Último trecho do endereço em `type`, ou `about:blank` nas recusas que listam violações.
    pub caminho: String,
    /// Violações listadas na recusa da observabilidade e do Simples Nacional.
    pub erros: Box<[Violacao]>,
}

pub(crate) type Resultado<T> = Result<T, ErroDeCalculo>;

pub(crate) const NAO_PREVISTO: &str = "erro-de-sistema-nao-previsto";
pub(crate) const TITULO_NAO_PREVISTO: &str = "Erro de sistema não previsto";
pub(crate) const NULO_DO_JAVA: &str = "null";
const BASE_INVALIDA: &str = "Base de dados inválida";
pub(crate) const DIVISAO_INDEFINIDA: &str = "Division undefined";
const CAMPOS_INVALIDOS: &str = "Campos inválidos.";
const SEM_TIPO: &str = "about:blank";

impl ErroDeCalculo {
    fn geral(status: u16, titulo: &str, mensagem: String) -> Self {
        Self {
            status,
            codigo: None,
            mensagem,
            titulo: titulo.into(),
            caminho: NAO_PREVISTO.into(),
            erros: Box::default(),
        }
    }

    pub(crate) fn recusa_de_itens(titulo: &str, erros: Vec<Violacao>) -> Self {
        let mensagem = format!("O cálculo contém {} erro(s).", erros.len());
        Self { caminho: SEM_TIPO.into(), erros: erros.into(), ..Self::geral(422, titulo, mensagem) }
    }

    pub(crate) fn incompreensivel(self) -> Self {
        Self { titulo: "Mensagem incompreensível".into(), caminho: "mensagem-incompreensivel".into(), ..self }
    }

    pub(crate) fn interno(mensagem: &str) -> Self {
        Self::geral(500, TITULO_NAO_PREVISTO, mensagem.into())
    }

    pub(crate) fn base_invalida() -> Self {
        Self::interno(BASE_INVALIDA)
    }

    pub(crate) fn base_invalida_porque(motivo: &str) -> Self {
        Self::interno(&format!("{BASE_INVALIDA}: {motivo}"))
    }

    pub(crate) fn tabela_invalida(tabela: &str, motivo: &str) -> Self {
        Self::base_invalida_porque(&format!("a tabela {tabela} {motivo}"))
    }

    pub(crate) fn consulta_invalida(mensagem: String) -> Self {
        Self { codigo: Some("CampoInvalido".into()), ..Self::geral(400, CAMPOS_INVALIDOS, mensagem) }
    }

    pub(crate) fn rota_desconhecida(nome: &str) -> Self {
        Self::geral(404, "Rota não encontrada", format!("Rota não encontrada: {nome}"))
    }

    pub(crate) fn leitura(mensagem: impl std::fmt::Display) -> Self {
        Self::geral(400, TITULO_NAO_PREVISTO, format!("JSON parse error: {mensagem}"))
    }

    pub(crate) fn corpo_ausente(assinatura: &str) -> Self {
        let mensagem = format!("Required request body is missing: public {assinatura}");
        Self::geral(400, TITULO_NAO_PREVISTO, mensagem)
    }

    pub(crate) fn campos(mut campos: Vec<String>) -> Self {
        campos.sort_by_cached_key(|falha| {
            falha.split_once(": ").map(|(caminho, mensagem)| (caminho.to_string(), mensagem.to_string()))
        });
        let lista = campos.concat();
        Self::geral(400, CAMPOS_INVALIDOS, format!("Um ou mais campos são inválidos - {lista}"))
    }

    /// Corpo de problema do serviço oficial para a rota, o mesmo que
    /// [`Calculadora::executar`](crate::Calculadora::executar) devolve.
    pub fn para_json(&self, rota: &str) -> String {
        let rota = &rota_completa(rota);
        let tipo = match self.caminho.as_str() {
            SEM_TIPO => SEM_TIPO.into(),
            caminho => format!("http://localhost/errors/{caminho}"),
        };
        let tipo = Some(Json::Texto(tipo));
        let titulo = Some(Json::texto(&self.titulo));
        let status = Some(Json::Num(self.status.to_string()));
        let detalhe = Some(Json::texto(&self.mensagem));
        let instancia = Some(Json::texto(rota));
        let erros =
            (!self.erros.is_empty()).then(|| Json::Lista(self.erros.iter().map(Serializavel::escrever).collect()));
        let problema = objeto(if simples::atende(rota) {
            vec![
                ("type", tipo),
                ("title", titulo),
                ("status", status),
                ("detail", detalhe),
                ("instance", instancia),
                ("errors", erros),
            ]
        } else {
            vec![
                ("detail", detalhe.filter(|_| !self.mensagem.is_empty())),
                ("instance", instancia),
                ("status", status),
                ("title", titulo),
                ("type", tipo),
                ("errors", erros),
            ]
        });
        problema.para_texto()
    }
}

impl std::fmt::Display for ErroDeCalculo {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.mensagem)
    }
}

impl std::error::Error for ErroDeCalculo {}
