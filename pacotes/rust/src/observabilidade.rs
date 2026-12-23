use crate::Resposta;
use crate::base_calculo::numero;
use crate::calculo::abrir;
use crate::decimal::Decimal;
use crate::entrada::{Lida, converter_inteiro, inteiro_de, ler};
use crate::erro::ErroDeCalculo;
use crate::json::Json;
use crate::saida::objeto;
use crate::tabelas::Base;
use std::sync::Arc;

pub(crate) const ROTA: &str = "/api/calculadora/observabilidade/regime-geral";

const ASSINATURA: &str = "org.springframework.http.ResponseEntity<br.gov.serpro.rtc.api.model.roc.ObservabilidadeROCDomain> br.gov.serpro.rtc.api.controller.ObservabilidadeController.calcularTributosObservabilidade(br.gov.serpro.rtc.api.model.input.OperacaoInput)";

const SERVIDOR: &str = "http://localhost";

const VALIDACOES: [(&str, &str, &str); 10] = [
    ("não deve ser nulo", "VAL-001", "Campo obrigatório não informado"),
    ("não deve estar em branco", "VAL-002", "Campo obrigatório em branco"),
    ("não deve estar vazio", "VAL-003", "Lista ou campo não pode estar vazio"),
    ("tamanho deve ser", "VAL-004", "Tamanho fora do intervalo permitido"),
    ("deve ser maior que ou igual à ", "VAL-005", "Valor abaixo do mínimo permitido"),
    ("deve ser menor que ou igual à ", "VAL-006", "Valor acima do máximo permitido"),
    ("deve ser menor que ou igual a ", "VAL-008", "Valor decimal acima do máximo permitido"),
    ("Informar somente", "VAL-009", "Formato inválido"),
    ("valor númerico fora", "VAL-010", "Quantidade de dígitos inválida"),
    ("deve ser maior ou igual a 0", "VAL-013", "Valor deve ser positivo ou zero"),
];

const TEXTUAIS: [&str; 8] = ["id", "versao", "uf", "cst", "cClassTrib", "ncm", "nbs", "unidade"];
const INTEIROS: [&str; 3] = ["numero", "municipio", "tpDoc"];

struct Detalhe {
    tipo: String,
    titulo: String,
    codigo: String,
    ponteiro: String,
    detalhe: String,
}

impl Detalhe {
    fn json(self) -> Json {
        Json::Obj(vec![
            ("type".into(), Json::Texto(self.tipo)),
            ("title".into(), Json::Texto(self.titulo)),
            ("code".into(), Json::Texto(self.codigo)),
            ("pointer".into(), Json::Texto(self.ponteiro)),
            ("detail".into(), Json::Texto(self.detalhe)),
        ])
    }
}

fn recebido(origem: &Json, caminho: &str) -> Option<String> {
    let valor = caminho.split('.').try_fold(origem, |o, nome| o.campo(nome))?;
    let nome = caminho.rsplit('.').next().unwrap_or(caminho);
    let textual = TEXTUAIS.contains(&nome);
    match valor {
        Json::Texto(t) | Json::Num(t) if textual => Some(t.clone()),
        Json::Bool(b) if textual => Some(b.to_string()),
        Json::Texto(t) if matches!(t.trim(), "" | "null") => None,
        v if INTEIROS.contains(&nome) => converter_inteiro(v, "java.lang.Long", 63).ok().map(|n| n.to_string()),
        Json::Texto(t) | Json::Num(t) => Decimal::ler(t.trim()).map(|d| numero(&d).para_texto()),
        Json::Lista(l) if l.is_empty() => Some("[]".into()),
        _ => None,
    }
}

fn violacoes(campos: &[(String, String)], origem: &Json, endereco: &str, ponteiro: &dyn Fn(&str) -> String) -> Vec<Json> {
    let mut erros: Vec<Detalhe> = campos
        .iter()
        .map(|(caminho, mensagem)| {
            let (codigo, titulo) = VALIDACOES
                .iter()
                .find(|(prefixo, _, _)| mensagem.starts_with(prefixo))
                .map_or(("VAL-000", "Erro de validação não categorizado"), |(_, c, t)| (*c, *t));
            let mut detalhe = format!("Campo '{caminho}' {mensagem}");
            if let Some(v) = recebido(origem, caminho) {
                detalhe.push_str(&format!(", recebido: '{v}'"));
            }
            Detalhe {
                tipo: format!("{endereco}?codigo={codigo}"),
                titulo: titulo.into(),
                codigo: codigo.into(),
                ponteiro: ponteiro(caminho),
                detalhe,
            }
        })
        .collect();
    erros.sort_by_cached_key(|e| format!("{}|{}|{}", e.ponteiro, e.codigo, e.detalhe));
    erros.into_iter().map(Detalhe::json).collect()
}

fn excecao(base: &Base, erro: ErroDeCalculo, indice: &str) -> (String, Json) {
    let problema = base.problema(&erro.codigo);
    let dado = |nome: &str| match problema.and_then(|p| p.campo(nome)) {
        Some(Json::Texto(t)) => Some(t.as_str()),
        _ => None,
    };
    let codigo = if problema.is_some() { erro.codigo.as_str() } else { "CAL-999" };
    let ponteiro = match dado("campo") {
        Some(campo) => format!("#/itens/{indice}/{campo}"),
        None => format!("#/itens/{indice}"),
    };
    let estado = dado("estado").unwrap_or("FALHA_TECNICA").to_string();
    let detalhe = Detalhe {
        tipo: format!("{SERVIDOR}/api/calculadora/observabilidade/erros?codigo={codigo}"),
        titulo: erro.titulo,
        codigo: codigo.into(),
        ponteiro,
        detalhe: erro.mensagem,
    };
    (estado, detalhe.json())
}

fn recusada(erros: Vec<Json>) -> (u16, Json) {
    let corpo = Json::Obj(vec![
        ("detail".into(), Json::Texto(format!("O cálculo contém {} erro(s).", erros.len()))),
        ("instance".into(), Json::texto(ROTA)),
        ("status".into(), Json::Num("422".into())),
        ("title".into(), Json::texto("Erros no processamento do cálculo")),
        ("type".into(), Json::texto("about:blank")),
        ("errors".into(), Json::Lista(erros)),
    ]);
    (422, corpo)
}

fn calcular(base: &Base, corpo: &str) -> Result<(u16, Json), ErroDeCalculo> {
    let Lida { raiz, operacao, campos, itens } = ler(corpo, ASSINATURA)?;
    if !campos.is_empty() {
        let endereco = format!("{SERVIDOR}/calculadora/observabilidade/erros");
        let ponteiro = |c: &str| format!("#/{}", c.replace('[', "/").replace(']', "").replace('.', "/"));
        return Ok(recusada(violacoes(&campos, &raiz, &endereco, &ponteiro)));
    }
    let mut sessao = match abrir(base, &operacao) {
        Ok(sessao) => sessao,
        Err(erro) if erro.codigo.is_empty() => return Err(erro),
        Err(erro) => return Ok(recusada(vec![excecao(base, erro, "-1").1])),
    };
    let brutos = match raiz.campo("itens") {
        Some(Json::Lista(l)) => l.as_slice(),
        _ => &[],
    };
    let mut objetos = Vec::new();
    let mut calculados = false;
    for (indice, ((item, campos), bruto)) in operacao.itens.iter().zip(&itens).zip(brutos).enumerate() {
        if item.nulo {
            return Err(ErroDeCalculo::interno(
                "java.lang.IllegalArgumentException: HV000116: The object to be validated must not be null.",
            ));
        }
        let posicao = i64::try_from(indice).unwrap_or(i64::MAX).saturating_add(1);
        let numero = inteiro_de(bruto, "numero", "java.lang.Integer", 31).ok().flatten().unwrap_or(posicao);
        let (estado, tributos, erros) = if campos.is_empty() {
            match sessao.item(item) {
                Ok(tributos) => {
                    calculados = true;
                    let estado = if item.aliquotas.is_some() { "CALCULO_SIMULADO" } else { "CALCULADO" };
                    (estado.to_string(), Some(tributos), None)
                }
                Err(erro) => {
                    let (estado, detalhe) = excecao(base, erro, &indice.to_string());
                    (estado, None, Some(Json::Lista(vec![detalhe])))
                }
            }
        } else {
            let endereco = format!("{SERVIDOR}/api/calculadora/observabilidade/erros");
            let erros = violacoes(campos, bruto, &endereco, &|c| format!("#/itens/{indice}/{c}"));
            ("INCONSISTENCIA_ENTRADA".to_string(), None, Some(Json::Lista(erros)))
        };
        let saida = objeto(vec![
            ("nObj", Some(Json::Num(numero.to_string()))),
            ("estadoItem", Some(Json::Texto(estado))),
            ("tribCalc", tributos),
            ("erros", erros),
        ]);
        objetos.push((numero, saida));
    }
    objetos.sort_by_key(|o| o.0);
    let total = calculados.then(|| objeto(vec![("tribCalc", Some(sessao.total()))]));
    let corpo = objeto(vec![
        ("oper", sessao.oper(&operacao)),
        ("objetos", Some(Json::Lista(objetos.into_iter().map(|o| o.1).collect()))),
        ("total", total),
    ]);
    Ok((200, corpo))
}

pub(crate) fn executar(base: Result<Arc<Base>, ErroDeCalculo>, corpo: &str) -> Resposta {
    match base.and_then(|base| calcular(&base, corpo)) {
        Ok((status, valor)) => Resposta { status, corpo: valor.para_texto() },
        Err(erro) => Resposta { status: erro.status, corpo: erro.para_json(ROTA).para_texto() },
    }
}
