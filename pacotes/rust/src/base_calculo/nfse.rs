use super::{ANO_SEM_ICMS_ISS, ANO_SEM_PIS_COFINS, PACOTE, corpo_de, inteiro};
use crate::Servico;
use crate::decimal::Decimal;
use crate::entrada::{
    Leitura, TipoInteiro, aparado, converter_inteiro, convertido, de_tipo, decimal_de, lista_de, objeto_de, so_espacos,
    texto_de, total_de,
};
use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;
use crate::saida::numero;
use crate::tabelas::Base;

const NAO_OPTANTE: i64 = 1;
const MEI: i64 = 2;
const ME_EPP: i64 = 3;
const PENDENTE: i64 = 4;
const DOCUMENTOS_MAXIMOS: usize = 2000;

#[derive(Clone, Copy, PartialEq)]
enum Situacao {
    Comum,
    SalaoParceiro,
    Locacao,
}

struct DocumentoDeAjuste {
    tipo: String,
    valor: Decimal,
    descricao: String,
}

struct Locacao {
    copropriedade: Decimal,
    total: Decimal,
    desconto: Decimal,
    ajustes: Decimal,
}

struct Nfse {
    ano: i64,
    opcao: i64,
    situacao: Situacao,
    servico: Decimal,
    desconto: Decimal,
    issqn: Decimal,
    pis: Decimal,
    cofins: Decimal,
    regime: Option<i64>,
    documentos: Vec<Option<DocumentoDeAjuste>>,
    locacao: Option<Locacao>,
}

#[derive(Default)]
struct Apontamentos {
    avisos: Vec<String>,
    erros: Vec<Json>,
}

impl Apontamentos {
    fn avisar(&mut self, aviso: impl Into<String>) {
        self.avisos.push(aviso.into());
    }

    fn recusar(&mut self, codigo: &str, mensagem: &str) {
        let campos = vec![("codigo".into(), Json::texto(codigo)), ("mensagem".into(), Json::texto(mensagem))];
        self.erros.push(Json::Obj(campos));
    }
}

#[derive(Default)]
struct Ajustes {
    do_servico: Decimal,
    do_parceiro: Decimal,
}

fn codigo(objeto: &Json, nome: &str, classe: &str, maximo: i64) -> Resultado<Option<i64>> {
    convertido(objeto, nome, |valor| {
        let lido = converter_inteiro(valor, TipoInteiro::Int)?;
        if (1..=maximo).contains(&lido) {
            return Ok(Some(lido));
        }
        Err(ErroDeCalculo::leitura(format!(
            "Cannot construct instance of `{PACOTE}.input.basecalculo.enumeration.{classe}`, \
             problem: Código inválido para {classe}: {lido}"
        )))
    })
}

fn ler_situacao(objeto: &Json) -> Resultado<Option<Situacao>> {
    const VALORES: [(&str, Situacao); 3] =
        [("comum", Situacao::Comum), ("salaoParceiro", Situacao::SalaoParceiro), ("locacao9903", Situacao::Locacao)];
    let tipo = format!("{PACOTE}.input.basecalculo.enumeration.SituacaoOperacaoNfse");
    convertido(objeto, "situacao", |valor| {
        let (texto, numerico) = match valor {
            Json::Texto(texto) => (aparado(texto), false),
            Json::Num(numero) if !numero.contains(['.', 'e', 'E']) => (numero.as_str(), true),
            _ => return Err(de_tipo(&tipo)),
        };
        let posicao = if numerico && texto == "-0" { "0" } else { texto };
        VALORES
            .iter()
            .enumerate()
            .find(|(indice, (nome, _))| indice.to_string() == posicao || (!numerico && *nome == texto))
            .map(|(_, (_, situacao))| Some(*situacao))
            .ok_or_else(|| {
                ErroDeCalculo::leitura(format!(
                    "Cannot deserialize value of type `{tipo}` from String \"{texto}\": \
                     not one of the values accepted for Enum class: [comum, salaoParceiro, locacao9903]"
                ))
            })
    })
}

fn exigido(leitura: &mut Leitura, objeto: &Json, nome: &str, prefixo: &str) -> Resultado<Decimal> {
    let lido = leitura.valor(objeto, nome, prefixo, None)?;
    leitura.obrigatorio(&lido, &format!("{prefixo}{nome}"));
    Ok(lido.unwrap_or_default())
}

fn ler_documentos(leitura: &mut Leitura, objeto: &Json) -> Resultado<Vec<Option<DocumentoDeAjuste>>> {
    let lista = lista_de(objeto, "documentos")?;
    if total_de(objeto, "documentos") > DOCUMENTOS_MAXIMOS {
        return Err(ErroDeCalculo::leitura("Lista de documentos inválida"));
    }
    lista
        .unwrap_or_default()
        .iter()
        .enumerate()
        .map(|(indice, lido)| match lido {
            Json::Nulo => Ok(None),
            Json::Obj(_) => ler_documento(leitura, lido, indice).map(Some),
            _ => Err(de_tipo(&format!("{PACOTE}.input.basecalculo.DocumentoAjusteNfseInput"))),
        })
        .collect()
}

fn ler_documento(leitura: &mut Leitura, objeto: &Json, indice: usize) -> Resultado<DocumentoDeAjuste> {
    let prefixo = format!("documentos[{indice}].");
    let tipo = texto_de(objeto, "tpAjusteBC")?;
    if tipo.as_ref().is_none_or(|informado| so_espacos(informado)) {
        leitura.falha(&format!("{prefixo}tpAjusteBC"), "não deve estar em branco");
    }
    Ok(DocumentoDeAjuste {
        tipo: tipo.unwrap_or_default(),
        valor: exigido(leitura, objeto, "vAjusteAplic", &prefixo)?,
        descricao: texto_de(objeto, "xTpAjusteBC")?.unwrap_or_default(),
    })
}

fn ler_locacao(leitura: &mut Leitura, objeto: &Json) -> Resultado<Option<Locacao>> {
    let tipo = format!("{PACOTE}.input.basecalculo.LocacaoNfseInput");
    let Some(grupo) = objeto_de(objeto, "locacao", &tipo)? else { return Ok(None) };
    Ok(Some(Locacao {
        copropriedade: exigido(leitura, grupo, "pCopropriedade", "locacao.")?,
        total: exigido(leitura, grupo, "vTotOper", "locacao.")?,
        desconto: exigido(leitura, grupo, "vDescIncondTot", "locacao.")?,
        ajustes: exigido(leitura, grupo, "somaAjustesLocImoveis", "locacao.")?,
    }))
}

fn raiz_da_nfse(corpo: &str) -> Resultado<Json> {
    corpo_de(corpo, "BaseCalculoUnificadaNfseInput", "BaseCalculoUnificadaNfseOutput", "calcularBaseUnificadaNfse")
}

fn ler(objeto: &Json) -> Resultado<Nfse> {
    let mut leitura = Leitura::default();
    let ano = inteiro(objeto, "anoFatoGerador")?;
    leitura.obrigatorio(&ano, "anoFatoGerador");
    let opcao = codigo(objeto, "opSimpNac", "OpcaoSimplesNacional", 4)?;
    leitura.obrigatorio(&opcao, "opSimpNac");
    let situacao = ler_situacao(objeto)?;
    leitura.obrigatorio(&situacao, "situacao");
    let valor = |nome: &str| decimal_de(objeto, nome).map(Option::unwrap_or_default);
    let (servico, desconto, issqn) = (valor("vServ")?, valor("vDescIncond")?, valor("vISSQN")?);
    let (pis, cofins) = (valor("vPIS")?, valor("vCOFINS")?);
    let regime = codigo(objeto, "regApIBSCBSSN", "RegimeApuracaoIbsCbsSN", 3)?;
    let documentos = ler_documentos(&mut leitura, objeto)?;
    let locacao = ler_locacao(&mut leitura, objeto)?;
    leitura.concluir()?;
    Ok(Nfse {
        ano: ano.unwrap_or_default(),
        opcao: opcao.unwrap_or_default(),
        situacao: situacao.unwrap_or(Situacao::Comum),
        servico,
        desconto,
        issqn,
        pis,
        cofins,
        regime,
        documentos,
        locacao,
    })
}

fn saida(apontamentos: Apontamentos, rg: Option<Decimal>, sn: Option<Decimal>) -> Json {
    let base = |calculada: Option<Decimal>| calculada.map_or(Json::Nulo, |valor| numero(&valor));
    Json::Obj(vec![
        ("avisos".into(), Json::Lista(apontamentos.avisos.into_iter().map(Json::Texto).collect())),
        ("baseRG".into(), base(rg)),
        ("baseSN".into(), base(sn)),
        ("erros".into(), Json::Lista(apontamentos.erros)),
    ])
}

fn base_rg(nfse: &Nfse, ajustes: &Ajustes) -> Decimal {
    let zero = Decimal::default();
    let (pis, cofins) = if nfse.ano < ANO_SEM_PIS_COFINS { (&nfse.pis, &nfse.cofins) } else { (&zero, &zero) };
    if let (Situacao::Locacao, Some(locacao)) = (nfse.situacao, &nfse.locacao) {
        let fator = locacao.copropriedade.mover(2);
        return fator
            .vezes(&locacao.total)
            .menos(&fator.vezes(&locacao.desconto))
            .menos(&fator.vezes(&locacao.ajustes))
            .menos(pis)
            .menos(cofins);
    }
    let issqn = if nfse.ano < ANO_SEM_ICMS_ISS { &nfse.issqn } else { &zero };
    nfse.servico.menos(&nfse.desconto).menos(&ajustes.do_servico).menos(issqn).menos(pis).menos(cofins)
}

fn base_sn(nfse: &Nfse, ajustes: &Ajustes) -> Option<Decimal> {
    let regime = nfse.regime.filter(|_| nfse.opcao > MEI)?;
    let bruta = match (nfse.situacao, &nfse.locacao) {
        (Situacao::Locacao, Some(locacao)) => {
            let fator = locacao.copropriedade.mover(2);
            fator.vezes(&locacao.total).menos(&fator.vezes(&locacao.desconto))
        }
        _ => nfse.servico.menos(&nfse.desconto),
    };
    let ajustada = bruta.menos(&ajustes.do_servico);
    if nfse.situacao == Situacao::SalaoParceiro && regime <= 2 {
        return Some(ajustada.menos(&ajustes.do_parceiro));
    }
    Some(ajustada)
}

fn validar_regime(nfse: &Nfse, apontamentos: &mut Apontamentos) {
    if nfse.opcao > MEI && nfse.regime.is_none() {
        apontamentos.recusar("EXXX-REGAP", "Campo regApIBSCBSSN obrigatório para optante do Simples Nacional");
    }
    if nfse.opcao == NAO_OPTANTE && nfse.regime.is_some() {
        apontamentos.recusar("EXXX-REGAP", "Campo regApIBSCBSSN proibido para não optante do Simples Nacional");
    }
    if nfse.situacao == Situacao::Locacao && (nfse.opcao == MEI || nfse.opcao == ME_EPP) {
        apontamentos.recusar("EXXX-LOC-SN", "Locação de imóveis incompatível com optante do Simples Nacional");
    }
}

fn somar_ajustes(nfse: &Nfse, apontamentos: &mut Apontamentos) -> Resultado<Ajustes> {
    let locacao = nfse.situacao == Situacao::Locacao;
    let mut ajustes = Ajustes::default();
    for documento in &nfse.documentos {
        let Some(documento) = documento else {
            return Err(ErroDeCalculo::interno(&format!(
                "Cannot invoke \"{PACOTE}.input.basecalculo.DocumentoAjusteNfseInput.getTpAjusteBC()\" \
                 because \"doc\" is null"
            )));
        };
        let repercute_ibs = matches!(documento.tipo.as_str(), "101" | "102" | "103" | "104" | "105" | "199");
        if !repercute_ibs && documento.tipo != "9" {
            apontamentos.avisar(format!("Tipo de ajuste '{}' desconhecido: documento ignorado", documento.tipo));
        } else if documento.tipo == "199" && so_espacos(&documento.descricao) {
            apontamentos.recusar("LEIAUTE-XTP", "Campo xTpAjusteBC obrigatório para tipo de ajuste 199");
        } else if !locacao && repercute_ibs {
            ajustes.do_servico = ajustes.do_servico.mais(&documento.valor);
        } else if !locacao {
            ajustes.do_parceiro = ajustes.do_parceiro.mais(&documento.valor);
        }
    }
    Ok(ajustes)
}

fn apontar_mei(nfse: &Nfse, apontamentos: &mut Apontamentos) {
    apontamentos.avisar("E1302: Operação MEI: bases de cálculo não aplicáveis");
    if !nfse.documentos.is_empty() {
        apontamentos.recusar("E0436", "Documentos de ajuste não são permitidos para MEI");
    }
}

fn validar_ajustes(nfse: &Nfse, ajustes: &Ajustes, apontamentos: &mut Apontamentos) {
    if ajustes.do_servico > Decimal::default() && ajustes.do_servico >= nfse.servico {
        let mensagem = format!(
            "Soma dos ajustes ({}) excede ou iguala o valor do serviço ({})",
            ajustes.do_servico.com_escala(2).texto(),
            nfse.servico.com_escala(2).texto()
        );
        apontamentos.recusar("E1534", &mensagem);
    }
    let locacao = nfse.situacao == Situacao::Locacao;
    if locacao && !nfse.documentos.is_empty() {
        apontamentos.avisar("Documentos de ajuste ignorados em contexto de locação de imóveis");
    }
    if !locacao && nfse.locacao.is_some() {
        apontamentos.avisar("Grupo locacao ignorado fora de contexto de locação de imóveis");
    }
}

fn apontar_base_negativa(nome: &str, calculada: Option<&Decimal>, apontamentos: &mut Apontamentos) {
    if let Some(negativa) = calculada.filter(|valor| valor.eh_negativo()) {
        let mensagem = format!("Base de cálculo {nome} negativa: {}", negativa.texto());
        apontamentos.recusar("BASE-NEGATIVA", &mensagem);
    }
}

pub(super) const SERVICO: Servico = Servico { ler: raiz_da_nfse, calcular };

fn calcular(base: &Base, objeto: &Json) -> Resultado<Json> {
    let nfse = ler(objeto)?;
    if nfse.situacao == Situacao::Locacao && nfse.locacao.is_none() {
        return Err(base.campo_invalido("Campo locacao obrigatório quando situacao é locacao9903"));
    }
    let mut apontamentos = Apontamentos::default();
    validar_regime(&nfse, &mut apontamentos);
    let ajustes = somar_ajustes(&nfse, &mut apontamentos)?;
    if nfse.opcao == MEI {
        apontar_mei(&nfse, &mut apontamentos);
        return Ok(saida(apontamentos, None, None));
    }
    validar_ajustes(&nfse, &ajustes, &mut apontamentos);
    let rg = base_rg(&nfse, &ajustes).com_escala(2);
    let sn = base_sn(&nfse, &ajustes).map(|valor| valor.com_escala(2));
    if nfse.opcao == PENDENTE {
        apontamentos.avisar("Optante pendente: cálculo realizado com ressalva");
    }
    apontar_base_negativa("RG", Some(&rg), &mut apontamentos);
    apontar_base_negativa("SN", sn.as_ref(), &mut apontamentos);
    Ok(saida(apontamentos, Some(rg), sn))
}
