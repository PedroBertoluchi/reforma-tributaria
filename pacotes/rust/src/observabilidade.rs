use crate::calculo::{Sessao, abrir};
use crate::decimal::Decimal;
use crate::entrada::{
    FalhaDeCampo, ItemLido, LeituraDaOperacao, OperacaoLida, TipoInteiro, aparado, converter_inteiro, inteiro_de, ler,
    raiz_da_operacao,
};
use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;
use crate::saida::{numero, objeto};
use crate::serializacao::Serializavel;
use crate::tabelas::Base;
use crate::{Servico, Violacao};

pub(crate) const ROTA: &str = "/api/calculadora/observabilidade/regime-geral";
pub(crate) const SERVICO: Servico = Servico { ler: |corpo| raiz_da_operacao(corpo, ASSINATURA), calcular };
const TITULO_DA_RECUSA: &str = "Erros no processamento do cálculo";

const ASSINATURA: &str = "org.springframework.http.ResponseEntity<\
    br.gov.serpro.rtc.api.model.roc.ObservabilidadeROCDomain> \
    br.gov.serpro.rtc.api.controller.ObservabilidadeController.calcularTributosObservabilidade(\
    br.gov.serpro.rtc.api.model.input.OperacaoInput)";

const ERROS_DO_CORPO: &str = "http://localhost/calculadora/observabilidade/erros";
const ERROS_DO_ITEM: &str = "http://localhost/api/calculadora/observabilidade/erros";

const VALIDACOES: [(&str, &str, &str); 11] = [
    ("não deve ser nulo", "VAL-001", "Campo obrigatório não informado"),
    ("não deve estar em branco", "VAL-002", "Campo obrigatório em branco"),
    ("não deve estar vazio", "VAL-003", "Lista ou campo não pode estar vazio"),
    ("tamanho deve ser", "VAL-004", "Tamanho fora do intervalo permitido"),
    ("deve ser maior que ou igual à ", "VAL-005", "Valor abaixo do mínimo permitido"),
    ("deve ser menor que ou igual à ", "VAL-006", "Valor acima do máximo permitido"),
    ("deve ser maior que ou igual a ", "VAL-007", "Valor decimal abaixo do mínimo permitido"),
    ("deve ser menor que ou igual a ", "VAL-008", "Valor decimal acima do máximo permitido"),
    ("Informar somente", "VAL-009", "Formato inválido"),
    ("valor númerico fora", "VAL-010", "Quantidade de dígitos inválida"),
    ("deve ser maior ou igual a 0", "VAL-013", "Valor deve ser positivo ou zero"),
];

const TEXTUAIS: [&str; 8] = ["id", "versao", "uf", "cst", "cClassTrib", "ncm", "nbs", "unidade"];
const INTEIROS: [&str; 3] = ["numero", "municipio", "tpDoc"];

struct Apontamento {
    estado: String,
    violacao: Violacao,
}

#[derive(Clone, Copy)]
struct ItemRecebido<'a> {
    indice: usize,
    item: Option<&'a ItemLido>,
    falhas: &'a [FalhaDeCampo],
    bruto: &'a Json,
}

struct ItemObservado {
    numero: i64,
    estado: String,
    tributos: Option<Json>,
    erros: Option<Vec<Violacao>>,
}

impl ItemObservado {
    fn json(self) -> Json {
        objeto(vec![
            ("nObj", Some(Json::Num(self.numero.to_string()))),
            ("estadoItem", Some(Json::Texto(self.estado))),
            ("tribCalc", self.tributos),
            ("erros", self.erros.map(|erros| erros.escrever())),
        ])
    }
}

fn valor_recebido(origem: &Json, caminho: &str) -> Option<String> {
    let valor = caminho.split('.').try_fold(origem, |objeto, nome| objeto.campo(nome))?;
    let nome = caminho.rsplit('.').next().unwrap_or(caminho);
    let textual = TEXTUAIS.contains(&nome);
    match valor {
        Json::Texto(texto) | Json::Num(texto) if textual => Some(texto.clone()),
        Json::Bool(logico) if textual => Some(logico.to_string()),
        Json::Texto(texto) if matches!(aparado(texto), "" | "null") => None,
        inteiro if INTEIROS.contains(&nome) => {
            converter_inteiro(inteiro, TipoInteiro::Long).ok().map(|lido| lido.to_string())
        }
        Json::Texto(texto) | Json::Num(texto) => {
            Decimal::ler(aparado(texto)).map(|decimal| numero(&decimal).para_texto())
        }
        Json::Lista(itens) if itens.is_empty() => Some("[]".into()),
        _ => None,
    }
}

fn violacoes(
    falhas: &[FalhaDeCampo],
    origem: &Json,
    endereco: &str,
    ponteiro: &dyn Fn(&str) -> String,
) -> Vec<Violacao> {
    let mut violacoes: Vec<Violacao> = falhas
        .iter()
        .map(|FalhaDeCampo { caminho, mensagem }| {
            let (codigo, titulo) = VALIDACOES
                .iter()
                .find(|(prefixo, _, _)| mensagem.starts_with(prefixo))
                .map_or(("VAL-000", "Erro de validação não categorizado"), |&(_, codigo, titulo)| (codigo, titulo));
            let mut detalhe = format!("Campo '{caminho}' {mensagem}");
            if let Some(recebido) = valor_recebido(origem, caminho) {
                detalhe.push_str(&format!(", recebido: '{recebido}'"));
            }
            Violacao {
                r#type: format!("{endereco}?codigo={codigo}"),
                title: titulo.into(),
                code: codigo.into(),
                pointer: ponteiro(caminho),
                detail: detalhe,
            }
        })
        .collect();
    violacoes.sort_by_cached_key(|violacao| format!("{}|{}|{}", violacao.pointer, violacao.code, violacao.detail));
    violacoes
}

fn excecao(base: &Base, erro: ErroDeCalculo, indice: &str) -> Apontamento {
    let problema = erro.codigo.as_deref().and_then(|codigo| base.problema(codigo));
    let codigo = problema.and_then(|problema| problema.codigo.as_deref()).unwrap_or("CAL-999");
    let ponteiro = match problema.and_then(|problema| problema.campo.as_deref()) {
        Some(campo) => format!("#/itens/{indice}/{campo}"),
        None => format!("#/itens/{indice}"),
    };
    let violacao = Violacao {
        r#type: format!("{ERROS_DO_ITEM}?codigo={codigo}"),
        title: erro.titulo,
        code: codigo.into(),
        pointer: ponteiro,
        detail: erro.mensagem,
    };
    let estado = problema.and_then(|problema| problema.estado.as_deref()).unwrap_or("FALHA_TECNICA");
    Apontamento { estado: estado.to_string(), violacao }
}

fn recusada_na_entrada(falhas: &[FalhaDeCampo], raiz: &Json) -> ErroDeCalculo {
    let ponteiro = |caminho: &str| format!("#/{}", caminho.replace('[', "/").replace(']', "").replace('.', "/"));
    ErroDeCalculo::recusa_de_itens(TITULO_DA_RECUSA, violacoes(falhas, raiz, ERROS_DO_CORPO, &ponteiro))
}

fn processar_item(base: &Base, sessao: &mut Sessao, recebido: ItemRecebido) -> Resultado<ItemObservado> {
    let ItemRecebido { indice, item, falhas, bruto } = recebido;
    let Some(item) = item else {
        return Err(ErroDeCalculo::interno(
            "java.lang.IllegalArgumentException: HV000116: The object to be validated must not be null.",
        ));
    };
    let posicao = i64::try_from(indice).unwrap_or(i64::MAX).saturating_add(1);
    let numero = inteiro_de(bruto, "numero", TipoInteiro::Integer).ok().flatten().unwrap_or(posicao);
    if !falhas.is_empty() {
        let erros = violacoes(falhas, bruto, ERROS_DO_ITEM, &|caminho| format!("#/itens/{indice}/{caminho}"));
        let estado = "INCONSISTENCIA_ENTRADA".to_string();
        return Ok(ItemObservado { numero, estado, tributos: None, erros: Some(erros) });
    }
    Ok(match sessao.item(item) {
        Ok(tributos) => {
            let estado = if item.aliquotas.is_some() { "CALCULO_SIMULADO" } else { "CALCULADO" };
            ItemObservado { numero, estado: estado.to_string(), tributos: Some(tributos), erros: None }
        }
        Err(erro) => {
            let apontamento = excecao(base, erro, &indice.to_string());
            let erros = Some(vec![apontamento.violacao]);
            ItemObservado { numero, estado: apontamento.estado, tributos: None, erros }
        }
    })
}

fn calculada(sessao: &Sessao, operacao: &OperacaoLida, mut observados: Vec<ItemObservado>) -> Resultado<Json> {
    observados.sort_by_key(|observado| observado.numero);
    let algum_calculado = observados.iter().any(|observado| observado.tributos.is_some());
    let total = algum_calculado.then(|| objeto(vec![("tribCalc", Some(sessao.total()))]));
    Ok(objeto(vec![
        ("oper", sessao.oper(operacao)?),
        ("objetos", Some(Json::Lista(observados.into_iter().map(ItemObservado::json).collect()))),
        ("total", total),
    ]))
}

fn calcular(base: &Base, raiz: &Json) -> Resultado<Json> {
    let LeituraDaOperacao { operacao, falhas, falhas_dos_itens } = ler(raiz)?;
    if !falhas.is_empty() {
        return Err(recusada_na_entrada(&falhas, raiz));
    }
    let mut sessao = match abrir(base, &operacao) {
        Ok(sessao) => sessao,
        Err(erro) if erro.codigo.is_none() => return Err(erro),
        Err(erro) => {
            let violacoes = vec![excecao(base, erro, "-1").violacao];
            return Err(ErroDeCalculo::recusa_de_itens(TITULO_DA_RECUSA, violacoes));
        }
    };
    let brutos = match raiz.campo("itens") {
        Some(Json::Lista(itens)) => itens.as_slice(),
        _ => &[],
    };
    let observados = operacao
        .itens
        .iter()
        .zip(&falhas_dos_itens)
        .zip(brutos)
        .enumerate()
        .map(|(indice, ((item, falhas), bruto))| {
            let item = item.as_ref();
            processar_item(base, &mut sessao, ItemRecebido { indice, item, falhas, bruto })
        })
        .collect::<Resultado<Vec<_>>>()?;
    calculada(&sessao, &operacao, observados)
}
