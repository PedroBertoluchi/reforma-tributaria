use crate::Violacao;
use crate::json::Json;
use crate::modelo::Membro;

/// Recusa do motor, com o status, o título e a mensagem do serviço oficial.
#[derive(Debug, Clone, PartialEq)]
pub struct ErroDeCalculo {
    /// Status HTTP do serviço oficial.
    pub status: u16,
    /// Código do problema, quando o motor informa.
    pub codigo: String,
    /// Mensagem (`detail`).
    pub mensagem: String,
    /// Título (`title`).
    pub titulo: String,
    /// Último trecho do endereço em `type`.
    pub caminho: String,
    /// Violações listadas na recusa da observabilidade e do Simples Nacional.
    pub erros: Box<[Violacao]>,
}

const NAO_PREVISTO: &str = "erro-de-sistema-nao-previsto";

impl ErroDeCalculo {
    fn geral(status: u16, titulo: &str, mensagem: String) -> Self {
        Self { status, codigo: String::new(), mensagem, titulo: titulo.into(), caminho: NAO_PREVISTO.into(), erros: Box::default() }
    }

    pub(crate) fn de_resposta(status: u16, corpo: &Json) -> Self {
        let texto = |nome: &str| match corpo.campo(nome) {
            Some(Json::Texto(t)) => t.clone(),
            _ => String::new(),
        };
        let tipo = texto("type");
        Self {
            status,
            codigo: String::new(),
            mensagem: texto("detail"),
            titulo: texto("title"),
            caminho: tipo.rsplit('/').next().unwrap_or_default().into(),
            erros: <Vec<Violacao> as Membro>::ler(corpo.campo("errors")).unwrap_or_default().into(),
        }
    }

    pub(crate) fn interno(mensagem: &str) -> Self {
        Self::geral(500, "Erro de sistema não previsto", mensagem.into())
    }

    pub(crate) fn rota_desconhecida(nome: &str) -> Self {
        Self::geral(404, "Rota não encontrada", format!("Rota não encontrada: {nome}"))
    }

    pub(crate) fn leitura(mensagem: String) -> Self {
        Self::geral(400, "Erro de sistema não previsto", format!("JSON parse error: {mensagem}"))
    }

    pub(crate) fn corpo_ausente(assinatura: &str) -> Self {
        Self::geral(400, "Erro de sistema não previsto", format!("Required request body is missing: public {assinatura}"))
    }

    pub(crate) fn campos(mut campos: Vec<String>) -> Self {
        campos.sort_by(|a, b| {
            let partes = |t: &str| t.split_once(": ").map(|(caminho, resto)| (caminho.to_string(), resto.to_string()));
            partes(a).cmp(&partes(b))
        });
        let lista = campos.concat();
        Self::geral(400, "Campos inválidos.", format!("Um ou mais campos são inválidos - {lista}"))
    }

    /// Corpo de problema do serviço oficial para a rota.
    pub fn para_json(&self, rota: &str) -> Json {
        let mut campos = vec![
            ("detail".into(), Json::texto(&self.mensagem)),
            ("instance".into(), Json::texto(rota)),
            ("status".into(), Json::Num(self.status.to_string())),
            ("title".into(), Json::texto(&self.titulo)),
            ("type".into(), Json::Texto(format!("http://localhost/errors/{}", self.caminho))),
        ];
        if self.mensagem.is_empty() {
            campos.remove(0);
        }
        Json::Obj(campos)
    }
}

impl std::fmt::Display for ErroDeCalculo {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.mensagem)
    }
}

impl std::error::Error for ErroDeCalculo {}
