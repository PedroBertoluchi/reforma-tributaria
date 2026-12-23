use super::aliquotas::{DESCRICAO_ALIQUOTA, Escolha, Fatos, Linhas, converter, escolher};
use super::catalogo::{recente, vigentes};
use super::conta::{Insumo, Tributos, calcular, sem_calculo};
use super::entrada::Item;
use super::iss;
use super::nomenclatura::{self, Falha};
use super::operacao::{Contexto, Fonte, branco};
use crate::decimal::Decimal;
use crate::json::Json;
use crate::saida::objeto;
use crate::tabelas::Linha;

const CBS: &str = "2";
const DESCRICAO_VALOR: &str = "até 13 dígitos inteiros e até 2 casas decimais, sem notação científica (ex.: 1000.00)";

struct Coletor<'a> {
    contexto: &'a Contexto<'a>,
    indice: usize,
    estado: &'static str,
    erros: Vec<Json>,
}

impl Coletor<'_> {
    fn ponteiro(&self, campo: Option<&str>) -> String {
        match campo {
            Some(c) => format!("#/itens/{}/{c}", self.indice),
            None => format!("#/itens/{}", self.indice),
        }
    }

    fn no_ponteiro(&mut self, codigo: &str, ponteiro: &str, detalhe: &str) {
        if self.estado == "CALCULADO" {
            self.estado = "INCONSISTENCIA_ENTRADA";
        }
        self.erros.push(self.contexto.catalogo.erro(codigo, ponteiro, detalhe));
    }

    fn erro(&mut self, codigo: &str, campo: &str, detalhe: &str) {
        let ponteiro = self.ponteiro(Some(campo));
        self.no_ponteiro(codigo, &ponteiro, detalhe);
    }

    fn nomenclatura(&mut self, resultado: Result<(), Falha>) -> bool {
        let Err(f) = resultado else { return true };
        let ponteiro = self.ponteiro(f.campo);
        self.no_ponteiro(f.codigo, &ponteiro, &f.mensagem);
        false
    }

    fn converter(&mut self, valor: &str, campo: &str, codigo: &str, casas: (usize, usize), descricao: &str) -> Option<Decimal> {
        converter(valor, casas.0, casas.1, descricao).map_err(|detalhe| self.erro(codigo, campo, &detalhe)).ok()
    }

    fn valor(&mut self, texto: &Option<String>, campo: &str, ausente: &str, invalido: &str) -> Option<Decimal> {
        let Some(v) = texto.as_deref().filter(|t| !branco(t)) else {
            self.erro(ausente, campo, "O campo é obrigatório e não foi informado.");
            return None;
        };
        self.converter(v, campo, invalido, (13, 2), DESCRICAO_VALOR)
    }

    fn seletivo_nao_admitido(&mut self, texto: &Option<String>) {
        let Some(v) = texto.as_deref().filter(|t| !branco(t)) else { return };
        if self.converter(v, "valorImpostoSeletivo", "VSN-003", (13, 2), DESCRICAO_VALOR).is_some_and(|d| !d.eh_zero()) {
            let detalhe = format!("O documento não tem Imposto Seletivo: o valor deve ser zero ou não ser informado, recebido: '{v}'.");
            self.erro("VSN-035", "valorImpostoSeletivo", &detalhe);
        }
    }

    fn aliquota(&mut self, texto: &Option<String>, exigida: bool, campo: &str, ausente: &str, invalido: &str) -> Option<Decimal> {
        let Some(v) = texto.as_deref().filter(|t| !branco(t)) else {
            if exigida {
                self.erro(ausente, campo, "A alíquota é exigida para o cálculo do item e não foi informada.");
            }
            return None;
        };
        self.converter(v, campo, invalido, (3, 34), DESCRICAO_ALIQUOTA)
    }
}

struct Atividade<'a> {
    codigo: Option<String>,
    linha: Option<Linha<'a>>,
    admissivel: bool,
}

#[derive(Default)]
struct Aliquotas {
    p_ibs: Option<Decimal>,
    p_cbs: Option<Decimal>,
    resolucao: Option<Json>,
}

pub(super) struct Processado {
    pub(super) numero: i64,
    pub(super) objeto: Json,
    pub(super) resolucao: Option<Json>,
    pub(super) tributos: Option<Tributos>,
}

fn aparado(t: &str) -> &str {
    t.trim_matches(|c| c <= ' ')
}

fn codigo_atividade(contexto: &Contexto, texto: &Option<String>) -> Option<String> {
    let codigo = aparado(texto.as_deref().filter(|t| !branco(t))?);
    let um_digito = codigo.len() == 1 && codigo.bytes().all(|b| b.is_ascii_digit());
    Some(if contexto.vocabulario.is_some() && um_digito { format!("0{codigo}") } else { codigo.to_string() })
}

fn texto_ou_nulo(v: Option<&str>) -> Json {
    v.map_or(Json::Nulo, Json::texto)
}

#[derive(Default)]
struct Resolucao<'a> {
    atividade: Option<&'a str>,
    anexo: Option<&'a str>,
    tipo: Option<&'a str>,
    regra: Option<&'a str>,
    p_ibs: Option<&'a Decimal>,
    p_cbs: Option<&'a Decimal>,
    motivo: &'a str,
    avisos: Vec<String>,
}

impl Resolucao<'_> {
    fn json(self, numero: Option<i32>) -> Json {
        let decimal = |v: Option<&Decimal>| v.map_or(Json::Nulo, |d| Json::Texto(d.texto()));
        let campos = [
            ("numero", numero.map_or(Json::Nulo, |n| Json::Num(n.to_string()))),
            ("cAtivSN", texto_ou_nulo(self.atividade)),
            ("anexoAplicado", texto_ou_nulo(self.anexo)),
            ("tipoAliquota", texto_ou_nulo(self.tipo)),
            ("regraAliquota", texto_ou_nulo(self.regra)),
            ("pIBSSN", decimal(self.p_ibs)),
            ("pCBSSN", decimal(self.p_cbs)),
            ("motivo", Json::texto(self.motivo)),
            ("avisos", Json::Lista(self.avisos.into_iter().map(Json::Texto).collect())),
        ];
        Json::Obj(campos.into_iter().map(|(c, v)| (c.to_string(), v)).collect())
    }
}

fn nao_implementado(contexto: &Contexto, codigo: &str) -> bool {
    let (base, data) = (contexto.nucleo, contexto.data.as_str());
    base.por("classificacoes", codigo).filter(|c| c.vigente(data) && tributa_cbs(contexto, c)).any(|c| {
        base.por("tratamentosClassificacoes", c.s("id"))
            .filter(|v| v.vigente(data))
            .any(|v| base.por("tratamentos", v.s("tratamento")).any(|t| t.b("possuiAjuste") && t.vigente(data)))
    })
}

fn tributa_cbs(contexto: &Contexto, classificacao: &Linha) -> bool {
    contexto.nucleo.por("tributosSituacoes", CBS).any(|v| v.s("situacao") == classificacao.s("situacao"))
}

fn tipo_receita<'a>(contexto: &Contexto<'a>, codigo: &str) -> Option<Linha<'a>> {
    let vocabulario = contexto.vocabulario.as_deref();
    contexto
        .catalogo
        .dados
        .todas("tiposReceitaBruta")
        .filter(|t| {
            let proprio = t.s("vocabularioRegime");
            t.s("cd") == codigo && t.vigente(&contexto.data) && (proprio.is_empty() || Some(proprio) == vocabulario)
        })
        .reduce(|a, b| {
            let chave = |t: &Linha<'a>| (!t.s("vocabularioRegime").is_empty(), t.s("inicio"));
            if chave(&b) > chave(&a) { b } else { a }
        })
}

fn classificar<'a>(contexto: &Contexto<'a>, texto: &Option<String>, coletor: &mut Coletor) -> Option<(Linha<'a>, Option<Linha<'a>>)> {
    let campo = "cClassTrib";
    let Some(codigo) = texto.as_deref().filter(|t| !branco(t)).map(aparado) else {
        coletor.erro("VSN-020", campo, "O código de classificação tributária (cClassTrib) é obrigatório e não foi informado.");
        return None;
    };
    let (nucleo, data, tp_doc) = (contexto.nucleo, contexto.data.as_str(), contexto.tp_doc);
    let com_cbs = || nucleo.por("classificacoes", codigo).filter(|c| tributa_cbs(contexto, c));
    let Some(classificacao) = recente(com_cbs().filter(|c| c.vigente(data))) else {
        let detalhe =
            format!("O cClassTrib '{codigo}' não existe ou não está vigente na data '{data}': o tpRBSN não pôde ser determinado.");
        coletor.erro("VSN-021", campo, &detalhe);
        return None;
    };
    let tipo_doc = tp_doc.to_string();
    let vinculado = com_cbs().any(|c| {
        nucleo
            .por("tiposDfeClassificacoes", c.s("id"))
            .any(|v| v.vigente(data) && nucleo.por("tiposDfe", &tipo_doc).any(|t| t.s("id") == v.s("tipoDfe") && t.vigente(data)))
    });
    if !vinculado {
        let detalhe = format!("O cClassTrib '{codigo}' não é admissível para o tipo de documento fiscal {tp_doc}.");
        coletor.erro("VSN-022", campo, &detalhe);
        return None;
    }
    let tp_rbsn = classificacao.s("tpRBSN");
    let receita = tipo_receita(contexto, tp_rbsn);
    if receita.is_none() {
        let detalhe = format!("Não há parametrização de efeito vigente para o tipo de receita bruta tpRBSN={tp_rbsn} na data '{data}'.");
        coletor.erro("VSN-026", campo, &detalhe);
    }
    Some((classificacao, receita))
}

fn atividade<'a>(contexto: &Contexto<'a>, texto: &Option<String>, receita: Option<Linha>, coletor: &mut Coletor) -> Atividade<'a> {
    let Some(codigo) = codigo_atividade(contexto, texto) else { return Atividade { codigo: None, linha: None, admissivel: false } };
    let (catalogo, data) = (contexto.catalogo, contexto.data.as_str());
    let linha = recente(catalogo.dados.todas("atividades").filter(|a| a.s("cativsn") == codigo && a.vigente(data)));
    let tipo_doc = contexto.tp_doc.to_string();
    let admissivel = linha.is_some_and(|a| {
        vigentes(&catalogo.dados, "tiposDfeAtividades", data).any(|v| {
            v.s("atsnId") == a.s("id") && contexto.nucleo.por("tiposDfe", &tipo_doc).any(|t| t.s("id") == v.s("tpdfId") && t.vigente(data))
        })
    });
    if let (true, Some(a), Some(r)) = (admissivel, linha, receita) {
        if a.b("inNaoTributavel") && r.b("inVedadoNaoTributavel") {
            let detalhe = format!(
                "O código de atividade '{codigo}' (Operações não Tributáveis) é incompatível com cClassTrib de tpRBSN={}.",
                r.s("cd")
            );
            coletor.erro("VSN-023", "cAtivSN", &detalhe);
        }
    }
    Atividade { codigo: Some(codigo), linha, admissivel }
}

struct Exigencia {
    cbs: bool,
    ibs: bool,
}

fn exigir(escolha: &Escolha, faltando: (&str, &str), coletor: &mut Coletor) {
    let (codigo, campo) = faltando;
    let anexo = escolha.anexo.as_deref().unwrap_or("null");
    let sem = escolha.tipo.as_deref() == Some("SEM_REDISTRIBUICAO") && !escolha.sem_ausente;
    let detalhe = if escolha.tipo.as_deref() == Some("PAR_UNICO") {
        format!("A alíquota {campo} do anexo {anexo} é exigida para o cálculo do item e não está na linha de alíquotas.")
    } else {
        format!(
            "A alíquota {campo} do anexo {anexo} (par {} redistribuição do ISS, regra {}) é exigida para o cálculo do item e não está na linha de alíquotas.",
            if sem { "sem" } else { "com" },
            escolha.regra.as_deref().unwrap_or("null")
        )
    };
    let caminho = escolha.caminho.as_deref().unwrap_or("null");
    coletor.no_ponteiro(codigo, &format!("#/aliquotasEfetivas/{caminho}/{campo}"), &detalhe);
}

fn da_linha(item: &Item, atividade: &Atividade, exigencia: Exigencia, linha: &Linhas, fatos: &Fatos, coletor: &mut Coletor) -> Aliquotas {
    let cativ = atividade.codigo.as_deref();
    let Some(a) = atividade.linha else {
        let resolucao = Resolucao { atividade: cativ, motivo: "ATIVIDADE_DESCONHECIDA", ..Resolucao::default() };
        return Aliquotas { resolucao: Some(resolucao.json(item.numero)), ..Aliquotas::default() };
    };
    let contexto = coletor.contexto;
    let mut fatos = fatos.clone();
    let mut avisos = Vec::new();
    if atividade.admissivel {
        let avaliacao = iss::avaliar(contexto.vocabulario.as_deref() == Some("NFSE"), &a, item, &mut fatos);
        for r in avaliacao.recusas {
            coletor.erro(r.codigo, r.campo, &r.detalhe);
        }
        avisos = avaliacao.avisos;
    }
    let escolha = escolher(contexto.catalogo, &contexto.data, &a, atividade.admissivel, linha, &fatos);
    if escolha.motivo == "FATOR_R_AUSENTE" {
        let detalhe = format!("O fatorR é exigido: a atividade {} é sujeita ao fator \"r\" (Anexo III ou V).", cativ.unwrap_or("null"));
        coletor.no_ponteiro("VSN-040", "#/aliquotasEfetivas/fatorR", &detalhe);
    }
    if escolha.sem_ausente {
        let anexo = escolha.anexo.as_deref().unwrap_or("null");
        avisos.push(format!(
            "Par sem redistribuição do ISS ausente no anexo {anexo}; aplicado o par com redistribuição, igual quando o ISS não passa do teto."
        ));
    }
    let p_cbs = escolha.par.as_ref().and_then(|p| p.p_cbs.clone());
    let p_ibs = escolha.par.as_ref().and_then(|p| p.p_ibs.clone());
    if escolha.caminho.is_some() {
        if exigencia.cbs && p_cbs.is_none() {
            exigir(&escolha, ("VSN-004", "pCBSSN"), coletor);
        }
        if exigencia.ibs && p_ibs.is_none() {
            exigir(&escolha, ("VSN-006", "pIBSSN"), coletor);
        }
    }
    let resolucao = Resolucao {
        atividade: cativ,
        anexo: escolha.anexo.as_deref(),
        tipo: escolha.tipo.as_deref(),
        regra: escolha.regra.as_deref(),
        p_ibs: p_ibs.as_ref(),
        p_cbs: p_cbs.as_ref(),
        motivo: escolha.motivo,
        avisos,
    };
    let resolucao = Some(resolucao.json(item.numero));
    Aliquotas { p_ibs, p_cbs, resolucao }
}

fn motivo(contexto: &Contexto, atividade: &Atividade) -> Option<Json> {
    let catalogo = contexto.catalogo;
    let Some(codigo) = atividade.codigo.as_deref() else { return Some(catalogo.motivo("CATIVSN_AUSENTE", &[])) };
    if atividade.linha.is_none() {
        return Some(catalogo.motivo("CATIVSN_DESCONHECIDO", &[codigo]));
    }
    let documento = Some(contexto.sigla.as_str()).filter(|s| !s.is_empty()).unwrap_or("informado");
    (!atividade.admissivel)
        .then(|| catalogo.motivo("CATIVSN_INADMISSIVEL_NO_DOCUMENTO", &[codigo, documento, &contexto.tp_doc.to_string()]))
}

pub(super) fn processar(contexto: &Contexto, fonte: &Fonte, item: &Item, indice: usize) -> Processado {
    let mut coletor = Coletor { contexto, indice, estado: "CALCULADO", erros: Vec::new() };
    let numero = item.numero.map_or_else(|| i64::try_from(indice).unwrap_or(i64::MAX).saturating_add(1), i64::from);
    if item.numero.is_none() {
        coletor.erro("VSN-010", "numero", "O número do item é obrigatório.");
    }
    let codigo = item.classificacao.as_deref().filter(|t| !branco(t)).map(aparado);
    if let Some(codigo) = codigo.filter(|c| nao_implementado(contexto, c)) {
        coletor.estado = "NAO_IMPLEMENTADO";
        let detalhe = format!(
            "A classificação tributária '{codigo}' ainda não possui tratamento implementado no cálculo do Simples Nacional na data '{}'. Essa funcionalidade está prevista no roadmap e será disponibilizada em versão futura.",
            contexto.data
        );
        let ponteiro = coletor.ponteiro(Some("cClassTrib"));
        coletor.erros.push(contexto.catalogo.erro("VSN-027", &ponteiro, &detalhe));
        let resolucao = matches!(fonte, Fonte::Linha(..)).then(|| {
            let cativ = codigo_atividade(contexto, &item.atividade);
            Resolucao { atividade: cativ.as_deref(), motivo: "ITEM_NAO_IMPLEMENTADO", ..Resolucao::default() }.json(item.numero)
        });
        return com_erros(numero, coletor, resolucao);
    }
    let ncm = item.ncm.as_deref().filter(|n| !(contexto.ncm_zero && matches!(*n, "00" | "00000000")));
    let nbs = item.nbs.as_deref();
    let base_calculo = coletor.valor(&item.base_calculo, "baseCalculo", "VSN-001", "VSN-002");
    let estrutura = coletor.nomenclatura(nomenclatura::estrutura(contexto.nucleo, ncm, nbs, &contexto.data));
    let seletivo = if contexto.admite_seletivo {
        coletor.valor(&item.seletivo, "valorImpostoSeletivo", "VSN-003", "VSN-003")
    } else {
        coletor.seletivo_nao_admitido(&item.seletivo);
        None
    };
    let classificacao = classificar(contexto, &item.classificacao, &mut coletor);
    let receita = classificacao.and_then(|(_, r)| r);
    if let Some((c, _)) = classificacao.filter(|_| estrutura && coletor.erros.is_empty()) {
        coletor.nomenclatura(nomenclatura::por_classificacao(contexto.nucleo, &contexto.sigla, &c, ncm, nbs, &contexto.data));
    }
    let calcula = contexto.regime.b("inCalculaTributos");
    let mut ativa = Atividade { codigo: None, linha: None, admissivel: false };
    let mut aliquotas = Aliquotas::default();
    if calcula {
        ativa = atividade(contexto, &item.atividade, receita, &mut coletor);
        let cbs = ativa.linha.is_some() && ativa.admissivel && receita.is_some_and(|r| r.b("inExigeAliquota"));
        let exigencia = Exigencia { cbs, ibs: cbs && contexto.regime.b("inGeraIbs") };
        match fonte {
            Fonte::Informadas => {
                aliquotas.p_cbs = coletor.aliquota(&item.p_cbs, exigencia.cbs, "pCBSSN", "VSN-004", "VSN-005");
                aliquotas.p_ibs = coletor.aliquota(&item.p_ibs, exigencia.ibs, "pIBSSN", "VSN-006", "VSN-007");
            }
            Fonte::Linha(linha, fatos) => aliquotas = da_linha(item, &ativa, exigencia, linha, fatos, &mut coletor),
            Fonte::Nenhuma => {}
        }
    }
    if !coletor.erros.is_empty() {
        return com_erros(numero, coletor, aliquotas.resolucao);
    }
    let (Some(receita), Some(base_calculo)) = (receita, base_calculo) else {
        coletor.estado = "FALHA_TECNICA";
        let ponteiro = coletor.ponteiro(None);
        coletor.erros.push(contexto.catalogo.erro("VSN-999", &ponteiro, "Falha no cálculo do item"));
        return com_erros(numero, coletor, aliquotas.resolucao);
    };
    let insumo = Insumo {
        regime: contexto.regime,
        receita,
        base_calculo: &base_calculo,
        seletivo: seletivo.as_ref(),
        p_ibs: aliquotas.p_ibs,
        p_cbs: aliquotas.p_cbs,
        compra: contexto.compra.as_ref(),
        casas: contexto.casas,
    };
    let razao = if calcula { motivo(contexto, &ativa) } else { Some(contexto.catalogo.motivo("REGIME_SOMENTE_RECEITA", &[])) };
    let (tributos_json, tributos) = if razao.is_some() { sem_calculo(&insumo) } else { calcular(&insumo) };
    let objeto = objeto(vec![
        ("nObj", Some(Json::Num(numero.to_string()))),
        ("estadoItem", Some(Json::texto(if razao.is_some() { "NAO_CALCULADO" } else { "CALCULADO" }))),
        ("motivoEstado", razao),
        ("tribCalc", Some(tributos_json)),
    ]);
    Processado { numero, objeto, resolucao: aliquotas.resolucao, tributos: Some(tributos) }
}

fn com_erros(numero: i64, coletor: Coletor, resolucao: Option<Json>) -> Processado {
    let objeto = objeto(vec![
        ("nObj", Some(Json::Num(numero.to_string()))),
        ("estadoItem", Some(Json::texto(coletor.estado))),
        ("erros", Some(Json::Lista(coletor.erros))),
    ]);
    Processado { numero, objeto, resolucao, tributos: None }
}
