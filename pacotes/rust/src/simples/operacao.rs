use super::aliquotas::{Fatos, Linhas};
use super::catalogo::{Catalogo, recente, vigentes};
use super::conta::Compra;
use super::entrada::Operacao;
use crate::decimal::Decimal;
use crate::json::Json;
use crate::tabelas::{Base, Linha};

pub(super) struct Contexto<'a> {
    pub(super) nucleo: &'a Base,
    pub(super) catalogo: &'a Catalogo,
    pub(super) data: String,
    pub(super) tp_doc: i32,
    pub(super) regime: Linha<'a>,
    pub(super) compra: Option<Compra>,
    pub(super) vocabulario: Option<String>,
    pub(super) admite_seletivo: bool,
    pub(super) casas: Option<i64>,
    pub(super) sigla: String,
    pub(super) ncm_zero: bool,
}

pub(super) enum Fonte {
    Informadas,
    Linha(Linhas, Fatos),
    Nenhuma,
}

pub(super) struct Preparo<'a> {
    pub(super) contexto: Contexto<'a>,
    pub(super) fonte: Fonte,
    pub(super) avisos: Vec<String>,
}

pub(super) fn branco(t: &str) -> bool {
    t.chars().all(char::is_whitespace)
}

pub(super) fn inteiro(t: &str) -> Option<i32> {
    t.trim_matches(|c| c <= ' ').parse().ok()
}

fn informado(v: &Option<String>) -> Option<&str> {
    v.as_deref().filter(|t| !branco(t))
}

fn numero(v: &Option<String>) -> Option<i32> {
    informado(v).and_then(inteiro)
}

fn cru(v: &Option<String>) -> &str {
    v.as_deref().unwrap_or("null")
}

fn ou_nulo(v: Option<i32>) -> String {
    v.map_or_else(|| "null".to_string(), |v| v.to_string())
}

fn data_valida(t: &str) -> Option<String> {
    let aparada = t.trim_matches(|c| c <= ' ');
    let bytes = aparada.as_bytes();
    let formato =
        bytes.len() == 10 && bytes.iter().enumerate().all(|(i, b)| if i == 4 || i == 7 { *b == b'-' } else { b.is_ascii_digit() });
    (formato && crate::entrada::data_hora(&format!("{aparada}T00:00:00Z"))).then(|| aparada.to_string())
}

#[derive(Clone, Copy)]
struct Regime {
    crt: Option<i32>,
    tp_regime: Option<i32>,
    op_simp_nac: Option<i32>,
    reg_ap_ibs_cbs: Option<i32>,
}

impl Regime {
    fn descrever(self, vocabulario: &str) -> String {
        if vocabulario == "NFSE" {
            return format!("opSimpNac={}, regApIBSCBSSN={}", ou_nulo(self.op_simp_nac), ou_nulo(self.reg_ap_ibs_cbs));
        }
        match self.tp_regime {
            None => format!("CRT={}", ou_nulo(self.crt)),
            Some(t) => format!("CRT={}, tpRegimeIBSCBS={t}", ou_nulo(self.crt)),
        }
    }
}

struct Erros<'a> {
    catalogo: &'a Catalogo,
    lista: Vec<Json>,
}

impl<'a> Erros<'a> {
    fn incluir(&mut self, codigo: &str, campo: &str, detalhe: &str) {
        self.lista.push(self.catalogo.global(codigo, campo, detalhe));
    }

    fn identificacao(&mut self, o: &Operacao) {
        if informado(&o.id).is_none() {
            self.incluir("VSN-013", "id", "O identificador da operação (id) é obrigatório.");
        }
        if informado(&o.versao).is_none() {
            self.incluir("VSN-013", "versao", "A versão do payload (versao) é obrigatória.");
        }
    }

    fn data(&mut self, o: &Operacao) -> Option<String> {
        let Some(texto) = informado(&o.data) else {
            self.incluir("VSN-012", "data", "A data do fato gerador é obrigatória.");
            return None;
        };
        let data = data_valida(texto);
        if data.is_none() {
            self.incluir("VSN-012", "data", &format!("Data inválida, recebido: '{}' (esperado YYYY-MM-DD).", cru(&o.data)));
        }
        data
    }

    fn ente(&mut self, o: &Operacao) {
        if let Some(t) = informado(&o.tp_ente_gov) {
            if !inteiro(t).is_some_and(|v| (1..=4).contains(&v)) {
                self.incluir(
                    "VSN-024",
                    "tpEnteGov",
                    &format!("Tipo de ente governamental inválido, recebido: '{t}' (esperado 1, 2, 3 ou 4)."),
                );
            }
        }
    }

    fn itens(&mut self, o: &Operacao) {
        if o.itens.as_ref().is_none_or(Vec::is_empty) {
            self.incluir("VSN-011", "itens", "A lista de itens é obrigatória e não pode estar vazia.");
        }
    }

    fn documento_ausente(&mut self) {
        self.incluir("VSN-014", "tpDoc", "O tipo de documento fiscal (tpDoc) é obrigatório e não foi informado.");
    }

    fn nao_suportado(&mut self, o: &Operacao) {
        let detalhe = format!("Tipo de documento não suportado pelo cálculo do Simples Nacional, recebido: '{}'.", cru(&o.tp_doc));
        self.incluir("VSN-015", "tpDoc", &detalhe);
    }

    fn sem_tratamento(&mut self, nucleo: &Base, tp_doc: i32, data: &str) -> bool {
        let pendente = nucleo.por("tiposDfe", &tp_doc.to_string()).any(|t| !t.b("possuiTratamento") && t.vigente(data));
        if pendente {
            let detalhe = format!(
                "Tipo de documento fiscal (tpDoc) de código {tp_doc} ainda não possui tratamento implementado no cálculo do Simples Nacional."
            );
            self.incluir("VSN-015", "tpDoc", &detalhe);
        }
        pendente
    }

    fn crt(&mut self, o: &Operacao) -> Option<i32> {
        let crt = numero(&o.crt).filter(|v| (1..=4).contains(v));
        if crt.is_none() {
            let detalhe =
                format!("O Código de Regime Tributário (CRT) é obrigatório e deve ser 1, 2, 3 ou 4, recebido: '{}'.", cru(&o.crt));
            self.incluir("VSN-016", "CRT", &detalhe);
        }
        crt
    }

    fn tp_regime(&mut self, o: &Operacao) -> Option<Option<i32>> {
        let Some(texto) = informado(&o.tp_regime) else { return Some(None) };
        let tipo = inteiro(texto).filter(|v| *v == 1 || *v == 2);
        if tipo.is_none() {
            let detalhe = format!("Tipo de regime de apuração do IBS/CBS inválido, recebido: '{texto}' (esperado 1 ou 2).");
            self.incluir("VSN-017", "tpRegimeIBSCBS", &detalhe);
        }
        tipo.map(Some)
    }

    fn incompativel(&mut self, detalhe: &str) {
        self.incluir("VSN-018", "tpRegimeIBSCBS", detalhe);
    }

    fn escopo(&mut self, campo: &str, motivo: &str) {
        self.incluir("VSN-019", campo, &format!("Operação fora do escopo do cálculo do Simples Nacional: {motivo}"));
    }

    fn regime_assistido(&mut self, o: &Operacao) {
        let Some(crt) = self.crt(o) else { return };
        let Some(tipo) = self.tp_regime(o) else { return };
        match (crt, tipo) {
            (4, Some(_)) => self.incompativel("CRT=4 (MEI) não admite tpRegimeIBSCBS algum (regra C21a-30 da NT 2026.005)."),
            (1 | 2, Some(2)) => self.incompativel(&format!("CRT={crt} não admite tpRegimeIBSCBS=2 (regra C21a-10 da NT 2026.005).")),
            (3, Some(1)) => self.incompativel("CRT=3 não admite tpRegimeIBSCBS=1 (regra C21a-20 da NT 2026.005)."),
            _ => {}
        }
        if crt == 4 {
            self.escopo("CRT", "MEI (CRT=4) está fora do Evento de Tributação do Simples Nacional.");
        }
        if tipo == Some(1) {
            self.escopo("tpRegimeIBSCBS", "optante pelo regime regular do IBS/CBS (tpRegimeIBSCBS=1) tem a tributação calculada pelo regime regular, não por este endpoint.");
        }
        if crt == 3 && tipo.is_none() {
            self.escopo("CRT", "CRT=3 sem tpRegimeIBSCBS=2 (regime normal puro) não é Simples Nacional.");
        }
    }

    fn regime_crt(&mut self, o: &Operacao) {
        let Some(crt) = self.crt(o) else { return };
        let Some(Some(tipo)) = self.tp_regime(o) else { return };
        match (crt, tipo) {
            (4, 2) => self.incompativel("CRT=4 (MEI) não admite tpRegimeIBSCBS algum (regras C21a-10 e C21a-30 da NT 2026.005)."),
            (4, _) => self.incompativel("CRT=4 (MEI) não admite tpRegimeIBSCBS algum (regra C21a-30 da NT 2026.005)."),
            (1 | 2, 2) => self.incompativel(&format!("CRT={crt} não admite tpRegimeIBSCBS=2 (regra C21a-10 da NT 2026.005).")),
            (3, 1) => self.incompativel("CRT=3 não admite tpRegimeIBSCBS=1 (regra C21a-20 da NT 2026.005)."),
            _ => {}
        }
    }

    fn proibido(&mut self, valor: &Option<String>, campo: &str, documento: &str) {
        if let Some(v) = informado(valor) {
            let detalhe = format!("O campo {campo} não pertence ao vocabulário de regime do {documento}, recebido: '{v}'.");
            self.incluir("VSN-033", campo, &detalhe);
        }
    }

    fn regime_nfse(&mut self, o: &Operacao) {
        let Some(op) = numero(&o.op_simp_nac).filter(|v| (1..=4).contains(v)) else {
            let detalhe = format!(
                "A situação perante o Simples Nacional (opSimpNac) é obrigatória na NFS-e e deve ser 1, 2, 3 ou 4, recebido: '{}'.",
                cru(&o.op_simp_nac)
            );
            self.incluir("VSN-030", "opSimpNac", &detalhe);
            return;
        };
        let optante = op == 3 || op == 4;
        for (valor, campo, codigo, regra) in [
            (&o.reg_ap_ibs_cbs, "regApIBSCBSSN", "VSN-031", "regra 313 da NFS-e"),
            (&o.reg_ap_trib, "regApTribSN", "VSN-032", "regra E0166 da NFS-e, estendida pela NT 009"),
        ] {
            if let Some(v) = informado(valor) {
                if !inteiro(v).is_some_and(|n| (1..=3).contains(&n)) {
                    self.incluir(codigo, campo, &format!("O {campo} deve ser 1, 2 ou 3, recebido: '{v}'."));
                } else if !optante {
                    let nota = if campo == "regApTribSN" { " (regra E0162 da NFS-e)" } else { "" };
                    self.incluir(
                        codigo,
                        campo,
                        &format!("O {campo} não pode ser informado com opSimpNac={op} (não optante ou MEI){nota}."),
                    );
                }
            } else if optante {
                self.incluir(codigo, campo, &format!("O {campo} é obrigatório com opSimpNac={op} ({regra})."));
            }
        }
    }

    fn documento(&mut self, nucleo: &Base, o: &Operacao, data: Option<&str>) -> Option<(i32, Linha<'a>)> {
        let Some(texto) = informado(&o.tp_doc) else {
            self.documento_ausente();
            return None;
        };
        let Some(tp_doc) = inteiro(texto) else {
            self.nao_suportado(o);
            return None;
        };
        let data = data?;
        if self.sem_tratamento(nucleo, tp_doc, data) {
            return None;
        }
        let documento = documento_calculo(nucleo, self.catalogo, tp_doc, data);
        if documento.is_none() {
            self.nao_suportado(o);
        }
        documento.map(|d| (tp_doc, d))
    }

    fn fora_do_escopo(&mut self, vocabulario: &str, i: Regime, data: &str) {
        if vocabulario == "NFSE" {
            let motivo = match i.op_simp_nac {
                Some(1) => "prestador não optante pelo Simples Nacional (opSimpNac=1).".to_string(),
                Some(2) => "MEI (opSimpNac=2) está fora do cálculo do IBS e da CBS pelo Simples Nacional.".to_string(),
                op => format!(
                    "não há enquadramento vigente na data '{data}' para opSimpNac={} e regApIBSCBSSN={}.",
                    ou_nulo(op),
                    ou_nulo(i.reg_ap_ibs_cbs)
                ),
            };
            self.escopo("opSimpNac", &motivo);
        } else {
            let motivo = if i.crt == Some(4) {
                "MEI (CRT=4) está fora do Evento de Tributação do Simples Nacional.".to_string()
            } else if i.crt == Some(3) && i.tp_regime.is_none() {
                "CRT=3 sem tpRegimeIBSCBS=2 (regime normal puro) não é Simples Nacional.".to_string()
            } else {
                format!("não há enquadramento vigente na data '{data}' para {}.", i.descrever(vocabulario))
            };
            self.escopo("CRT", &motivo);
        }
    }

    fn compra(&mut self, o: &Operacao, data: &str) -> Result<Option<Compra>, ()> {
        let Some(ente) = numero(&o.tp_ente_gov) else { return Ok(None) };
        if ente == 1 {
            return Ok(Some(Compra { ente, fator: Decimal::default() }));
        }
        let fator = recente(vigentes(&self.catalogo.dados, "transicoesAliquotaCompraGov", data)).and_then(|t| t.d("fator"));
        let Some(fator) = fator else {
            let detalhe = format!("Não há parametrização de transição de compra governamental vigente para a data '{data}'.");
            self.incluir("VSN-025", "tpEnteGov", &detalhe);
            return Err(());
        };
        Ok(Some(Compra { ente, fator }))
    }
}

fn documento_calculo<'a>(nucleo: &Base, catalogo: &'a Catalogo, tp_doc: i32, data: &str) -> Option<Linha<'a>> {
    let tipo = tp_doc.to_string();
    let linhas = catalogo
        .dados
        .todas("tiposDfeCalculo")
        .filter(|d| d.vigente(data) && nucleo.por("tiposDfe", &tipo).any(|t| t.s("id") == d.s("tpdfId") && t.vigente(data)));
    recente(linhas)
}

fn regime<'a>(catalogo: &'a Catalogo, vocabulario: &str, i: Regime, data: &str) -> Option<Linha<'a>> {
    let texto = |v: Option<i32>| v.map(|v| v.to_string()).unwrap_or_default();
    let esperado = [
        ("crt", texto(i.crt)),
        ("tpregimeibscbs", texto(i.tp_regime)),
        ("opsimpnac", texto(i.op_simp_nac)),
        ("regapibscbssn", texto(i.reg_ap_ibs_cbs)),
    ];
    let apuracao = |e: &Linha| catalogo.dados.todas("regimesApuracao").find(|r| r.s("id") == e.s("rasnId") && r.vigente(data));
    let enquadramentos = catalogo.dados.todas("enquadramentosRegime").filter(|e| {
        e.vigente(data) && e.s("vocabularioRegime") == vocabulario && esperado.iter().all(|(c, v)| e.s(c) == v) && apuracao(e).is_some()
    });
    recente(enquadramentos).and_then(|e| apuracao(&e))
}

fn sigla_e_zero(nucleo: &Base, documento: Option<Linha>, data: &str) -> (String, bool) {
    let tipo = documento.and_then(|d| nucleo.todas("tiposDfe").find(|t| t.s("id") == d.s("tpdfId") && t.vigente(data)));
    tipo.map_or_else(Default::default, |t| (t.s("sigla").to_string(), t.b("permiteNcmZero")))
}

pub(super) fn assistido<'a>(nucleo: &'a Base, catalogo: &'a Catalogo, o: &Operacao) -> Result<Preparo<'a>, Vec<Json>> {
    let mut erros = Erros { catalogo, lista: Vec::new() };
    erros.identificacao(o);
    let data = erros.data(o);
    let documento = erros.documento(nucleo, o, data.as_deref());
    let sigla = data.as_deref().map(|data| sigla_e_zero(nucleo, documento.map(|(_, d)| d), data));
    erros.regime_assistido(o);
    erros.ente(o);
    erros.itens(o);
    let tp_doc = documento.map(|(t, _)| t);
    let (Some(data), Some((sigla, ncm_zero)), Some(tp_doc), Some(crt), true) =
        (data.clone(), sigla, tp_doc, numero(&o.crt), erros.lista.is_empty())
    else {
        return Err(erros.lista);
    };
    let pedido = Regime { crt: Some(crt), tp_regime: (crt == 3).then_some(2), op_simp_nac: None, reg_ap_ibs_cbs: None };
    let Some(apuracao) = regime(catalogo, "CRT", pedido, &data) else {
        let detalhe = format!(
            "Não há parametrização de regime de apuração do Simples Nacional vigente para CRT={} e tpRegimeIBSCBS={} na data '{data}'.",
            cru(&o.crt),
            cru(&o.tp_regime)
        );
        erros.incluir("VSN-026", "CRT", &detalhe);
        return Err(erros.lista);
    };
    let Ok(compra) = erros.compra(o, &data) else { return Err(erros.lista) };
    let contexto = Contexto {
        nucleo,
        catalogo,
        data,
        tp_doc,
        regime: apuracao,
        compra,
        vocabulario: None,
        admite_seletivo: true,
        casas: None,
        sigla,
        ncm_zero,
    };
    Ok(Preparo { contexto, fonte: Fonte::Informadas, avisos: Vec::new() })
}

pub(super) fn nao_assistido<'a>(nucleo: &'a Base, catalogo: &'a Catalogo, o: &Operacao) -> Result<Preparo<'a>, Vec<Json>> {
    let mut erros = Erros { catalogo, lista: Vec::new() };
    erros.identificacao(o);
    let data = erros.data(o);
    erros.ente(o);
    erros.itens(o);
    let documento = erros.documento(nucleo, o, data.as_deref());
    if let Some((_, d)) = documento {
        if d.s("vocabularioRegime") == "NFSE" {
            erros.proibido(&o.crt, "CRT", "NFS-e");
            erros.proibido(&o.tp_regime, "tpRegimeIBSCBS", "NFS-e");
            erros.regime_nfse(o);
        } else {
            erros.proibido(&o.op_simp_nac, "opSimpNac", "documento com CRT");
            erros.proibido(&o.reg_ap_ibs_cbs, "regApIBSCBSSN", "documento com CRT");
            erros.proibido(&o.reg_ap_trib, "regApTribSN", "documento com CRT");
            erros.regime_crt(o);
        }
        let quantidade = o.itens.as_ref().map_or(0, Vec::len);
        if let Some(maximo) = d.s("maximoItens").parse::<usize>().ok().filter(|m| quantidade > *m) {
            let admite = if maximo == 1 { "exatamente 1 item".to_string() } else { format!("no máximo {maximo} itens") };
            let tp = cru(&o.tp_doc).trim_matches(|c| c <= ' ');
            erros.incluir("VSN-034", "itens", &format!("O documento {tp} admite {admite}, recebidos {quantidade}."));
        }
    }
    let documento = documento.map(|(t, d)| {
        let vocabulario = d.s("vocabularioRegime").to_string();
        (
            t,
            vocabulario,
            d.b("inAdmiteIs"),
            d.s("casasAliquotaCalculo").parse().ok(),
            sigla_e_zero(nucleo, Some(d), data.as_deref().unwrap_or("")),
        )
    });
    let (Some(data), Some((tp_doc, vocabulario, admite_seletivo, casas, (sigla, ncm_zero))), true) =
        (data.clone(), documento, erros.lista.is_empty())
    else {
        return Err(erros.lista);
    };
    let informado = Regime {
        crt: numero(&o.crt),
        tp_regime: numero(&o.tp_regime),
        op_simp_nac: numero(&o.op_simp_nac),
        reg_ap_ibs_cbs: numero(&o.reg_ap_ibs_cbs),
    };
    let reg_ap_trib = numero(&o.reg_ap_trib);
    let Some(apuracao) = regime(catalogo, &vocabulario, informado, &data) else {
        erros.fora_do_escopo(&vocabulario, informado, &data);
        return Err(erros.lista);
    };
    let Ok(compra) = erros.compra(o, &data) else { return Err(erros.lista) };
    let mut avisos = Vec::new();
    let fonte = if apuracao.b("inCalculaTributos") {
        let Some(efetivas) = &o.efetivas else {
            erros.incluir(
                "VSN-039",
                "aliquotasEfetivas",
                "A linha de alíquotas efetivas do contribuinte (aliquotasEfetivas) é obrigatória no cálculo não assistido quando o regime calcula tributos.",
            );
            return Err(erros.lista);
        };
        let linhas = Linhas::ler(catalogo, efetivas)?;
        if apuracao.b("inGeraIbs") == linhas.impedimento {
            avisos.push(format!(
                "Regime de apuração {} ({}) diverge do indicador de impedimento por sublimite da linha de alíquotas ({})",
                apuracao.s("cd"),
                informado.descrever(&vocabulario),
                linhas.impedimento
            ));
        }
        let mut fatos = Fatos::default();
        fatos.colocar("CRT", informado.crt);
        fatos.colocar("regApIBSCBSSN", informado.reg_ap_ibs_cbs);
        fatos.colocar("regApTribSN", reg_ap_trib);
        Fonte::Linha(linhas, fatos)
    } else {
        Fonte::Nenhuma
    };
    if informado.reg_ap_ibs_cbs == Some(2) && reg_ap_trib == Some(1) {
        avisos.push("regApIBSCBSSN 2 (excesso de sublimite) com regApTribSN 1: incoerente \u{2014} quem excede o sublimite tem o ISS fora do Simples Nacional".into());
    }
    let contexto = Contexto {
        nucleo,
        catalogo,
        data,
        tp_doc,
        regime: apuracao,
        compra,
        vocabulario: Some(vocabulario),
        admite_seletivo,
        casas,
        sigla,
        ncm_zero,
    };
    Ok(Preparo { contexto, fonte, avisos })
}
