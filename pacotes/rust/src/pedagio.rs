use crate::aliquota_propria::aliquota_aplicavel;
use crate::decimal::Decimal;
use crate::entrada::{data_hora_de, decimal_de, inteiro_de, lista_de, texto_de, total_de};
use crate::erro::ErroDeCalculo;
use crate::json::Json;
use crate::saida::{moeda, objeto};
use crate::tabelas::Base;
use std::collections::HashSet;

type R<T> = Result<T, ErroDeCalculo>;

const TRECHOS_MAXIMOS: usize = 2000;
const CBS: u8 = 2;
const IBS_UF: u8 = 3;
const IBS_MUN: u8 = 4;
const TIPO: &str = "br.gov.serpro.rtc.api.model.input.pedagio.PedagioInput";

#[derive(Default)]
struct Trecho {
    nulo: bool,
    numero: i32,
    municipio: u64,
    uf: String,
    extensao: Decimal,
}

struct Pedagio {
    emissao: String,
    origem: u64,
    uf_origem: String,
    cst: String,
    classificacao: String,
    base_calculo: Decimal,
    trechos: Vec<Trecho>,
}

fn invalido(tipo: &str) -> ErroDeCalculo {
    ErroDeCalculo::leitura(format!("Cannot deserialize value of type `{tipo}`"))
}

#[derive(Default)]
struct Leitura {
    falhas: Vec<String>,
}

impl Leitura {
    fn falha(&mut self, caminho: &str, mensagem: &str) {
        self.falhas.push(format!("[{caminho}: {mensagem}] "));
    }

    fn obrigatorio<T>(&mut self, v: Option<T>, caminho: &str) -> Option<T> {
        if v.is_none() {
            self.falha(caminho, "não deve ser nulo");
        }
        v
    }

    fn texto(&self, o: &Json, nome: &str) -> R<Option<String>> {
        texto_de(o, nome)
    }

    fn decimal(&self, o: &Json, nome: &str) -> R<Option<Decimal>> {
        decimal_de(o, nome)
    }

    fn inteiro(&mut self, o: &Json, nome: &str, caminho: &str, minimo: i64, maximo: Option<i64>) -> R<Option<i64>> {
        let (tipo, bits) = if nome == "numero" { ("java.lang.Integer", 31) } else { ("java.lang.Long", 63) };
        let lido = inteiro_de(o, nome, tipo, bits)?;
        let valor = self.obrigatorio(lido, caminho);
        if valor.is_some_and(|v| v < minimo) {
            self.falha(caminho, &format!("deve ser maior que ou igual à {minimo}"));
        } else if let Some(m) = maximo.filter(|m| valor.is_some_and(|v| v > *m)) {
            self.falha(caminho, &format!("deve ser menor que ou igual à {m}"));
        }
        Ok(valor)
    }

    fn fixo(&mut self, o: &Json, nome: &str, caminho: &str, tamanho: usize) -> R<String> {
        let lido = self.texto(o, nome)?;
        let valor = self.obrigatorio(lido, caminho);
        if valor.as_ref().is_some_and(|t| t.encode_utf16().count() != tamanho) {
            self.falha(caminho, &format!("tamanho deve ser entre {tamanho} e {tamanho}"));
        }
        Ok(valor.unwrap_or_default())
    }

    fn trecho(&mut self, o: &Json, i: usize) -> R<Trecho> {
        if *o == Json::Nulo {
            return Ok(Trecho { nulo: true, ..Trecho::default() });
        }
        if !matches!(o, Json::Obj(_)) {
            return Err(invalido("br.gov.serpro.rtc.api.model.input.pedagio.TrechoPedagioInput"));
        }
        let p = format!("trechos[{i}].");
        let numero = self.inteiro(o, "numero", &format!("{p}numero"), 1, None)?;
        let numero = match numero {
            Some(n) => i32::try_from(n).map_err(|_| invalido("java.lang.Integer"))?,
            None => 0,
        };
        let municipio = self.inteiro(o, "municipio", &format!("{p}municipio"), 0, Some(9_999_999))?;
        let uf = self.fixo(o, "uf", &format!("{p}uf"), 2)?;
        let lida = self.decimal(o, "extensao")?;
        let extensao = self.obrigatorio(lida, &format!("{p}extensao")).unwrap_or_default();
        Ok(Trecho { nulo: false, numero, municipio: municipio.and_then(|m| u64::try_from(m).ok()).unwrap_or(0), uf, extensao })
    }
}

fn emissao(l: &mut Leitura, raiz: &Json) -> R<String> {
    let lida = data_hora_de(raiz, "dataHoraEmissao")?;
    let valor = l.obrigatorio(lida, "dataHoraEmissao").unwrap_or_default();
    Ok(match valor.strip_suffix("+00:00").or_else(|| valor.strip_suffix("-00:00")) {
        Some(local) => format!("{local}Z"),
        None => valor,
    })
}

fn ler(corpo: &str) -> R<Pedagio> {
    let raiz = Json::ler(corpo).map_err(ErroDeCalculo::leitura)?;
    if !matches!(raiz, Json::Obj(_)) {
        return Err(invalido(TIPO));
    }
    let mut l = Leitura::default();
    let emissao = emissao(&mut l, &raiz)?;
    let origem = l.inteiro(&raiz, "codigoMunicipioOrigem", "codigoMunicipioOrigem", 0, Some(9_999_999))?;
    let uf_origem = l.fixo(&raiz, "ufMunicipioOrigem", "ufMunicipioOrigem", 2)?;
    let cst = l.fixo(&raiz, "cst", "cst", 3)?;
    let classificacao = l.fixo(&raiz, "cClassTrib", "cClassTrib", 6)?;
    let lida = l.decimal(&raiz, "baseCalculo")?;
    let base_calculo = l.obrigatorio(lida, "baseCalculo").unwrap_or_default();
    if base_calculo.eh_negativo() {
        l.falha("baseCalculo", "deve ser maior ou igual a 0");
    }
    if base_calculo.casas_inteiras() > 13 || base_calculo.escala() > 2 {
        l.falha("baseCalculo", "valor númerico fora do limite (<13 dígito>.<2 dígitos> esperar)");
    }
    let mut trechos = Vec::new();
    if total_de(&raiz, "trechos") > TRECHOS_MAXIMOS {
        return Err(ErroDeCalculo::leitura("Quantidade de trechos acima do limite".into()));
    }
    match lista_de(&raiz, "trechos", "java.util.ArrayList")? {
        Some(lista) if !lista.is_empty() => {
            for (i, t) in lista.iter().enumerate() {
                trechos.push(l.trecho(t, i)?);
            }
        }
        _ => l.falha("trechos", "não deve estar vazio"),
    }
    if !l.falhas.is_empty() {
        return Err(ErroDeCalculo::campos(l.falhas));
    }
    let origem = origem.and_then(|m| u64::try_from(m).ok()).unwrap_or(0);
    Ok(Pedagio { emissao, origem, uf_origem, cst, classificacao, base_calculo, trechos })
}

fn validar_municipio(base: &Base, municipio: u64, sigla: &str) -> R<()> {
    let codigo = municipio.to_string();
    let Some(m) = base.por("municipios", &codigo).next() else {
        return Err(base.erro("MunicipioNaoEncontrado", "MESSAGE", &[&codigo]));
    };
    let pertence = base.todas("ufs").any(|u| u.s("codigo") == m.s("uf") && u.s("sigla").to_lowercase() == sigla.to_lowercase());
    if pertence { Ok(()) } else { Err(base.erro("MunicipioNaoPertencente", "MESSAGE", &[&codigo, sigla])) }
}

fn aliquota<'a>(base: &Base, tributo: u8, data: &str, uf: &'a str, municipio: &'a str) -> R<Decimal> {
    let chave = tributo.to_string();
    let filtro = |v| if v == "null" { "" } else { v };
    aliquota_aplicavel(base, &chave, data, filtro(uf), filtro(municipio))?
        .ok_or_else(|| base.erro("AliquotaNaoEncontrada", "MESSAGE", &[&chave, uf, municipio, data]))
}

fn centavo() -> Decimal {
    Decimal::inteiro(1).mover(2)
}

fn truncar(v: &Decimal) -> Decimal {
    let r = v.com_escala(2);
    if !v.eh_negativo() && r > *v {
        r.menos(&centavo())
    } else if v.eh_negativo() && r < *v {
        r.mais(&centavo())
    } else {
        r
    }
}

fn somar(valores: &[Decimal]) -> Decimal {
    valores.iter().fold(Decimal::default(), |s, v| s.mais(v))
}

fn ratear(exatas: &[Decimal]) -> Vec<Decimal> {
    let mut parcelas: Vec<Decimal> = exatas.iter().map(truncar).collect();
    let restos: Vec<Decimal> = exatas.iter().zip(&parcelas).map(|(e, p)| e.menos(p)).collect();
    let mut ordem: Vec<(usize, &Decimal)> = restos.iter().enumerate().collect();
    ordem.sort_by(|a, b| b.1.cmp(a.1));
    let mut falta = somar(exatas).com_escala(2).menos(&somar(&parcelas));
    for &(i, _) in ordem.iter().cycle() {
        if falta <= Decimal::default() {
            break;
        }
        if let Some(p) = parcelas.get_mut(i) {
            *p = p.mais(&centavo());
        }
        falta = falta.menos(&centavo());
    }
    parcelas
}

pub(crate) fn numero(v: &Decimal) -> Json {
    let ajustado = v.casas_inteiras().saturating_sub(1);
    if v.escala() >= 0 && ajustado >= -6 {
        return Json::Num(v.texto());
    }
    let digitos = v.mover(v.escala().saturating_neg()).texto();
    let (sinal, digitos) = match digitos.strip_prefix('-') {
        Some(d) => ("-", d),
        None => ("", digitos.as_str()),
    };
    let mut mantissa = String::new();
    for (i, c) in digitos.chars().enumerate() {
        if i == 1 {
            mantissa.push('.');
        }
        mantissa.push(c);
    }
    Json::Num(format!("{sinal}{mantissa}E{ajustado:+}"))
}

struct Rateio {
    linhas: Vec<Json>,
    total: Json,
}

fn tributo(p: &Pedagio, ordenados: &[&Trecho], aliquotas: &[Decimal], extensao_total: &Decimal) -> R<Rateio> {
    let dividir = |v: Decimal| {
        v.dividir(extensao_total).ok_or_else(|| ErroDeCalculo::interno(if v.eh_zero() { "Division undefined" } else { "Division by zero" }))
    };
    let mut exatas = Vec::with_capacity(ordenados.len());
    for (t, a) in ordenados.iter().zip(aliquotas) {
        exatas.push(dividir(p.base_calculo.vezes(&a.mover(2)).vezes(&t.extensao))?);
    }
    let parcelas = ratear(&exatas);
    let mut linhas = Vec::with_capacity(ordenados.len());
    for ((t, a), parcela) in ordenados.iter().zip(aliquotas).zip(&parcelas) {
        let efetiva = dividir(a.mover(2).vezes(&t.extensao))?.mover(-2).com_escala(4);
        linhas.push(objeto(vec![
            ("aliquota", Some(numero(&a.com_escala(a.escala().max(0))))),
            ("aliquotaEfetiva", Some(numero(&efetiva))),
            ("tributoCalculado", Some(numero(parcela))),
        ]));
    }
    let soma = somar(&parcelas);
    let total = objeto(vec![
        ("baseCalculo", Some(moeda(&p.base_calculo))),
        ("valorApurado", Some(moeda(&soma))),
        ("valorDevido", Some(moeda(&soma))),
        ("valorTributo", Some(moeda(&soma))),
    ]);
    Ok(Rateio { linhas, total })
}

pub(crate) fn calcular(base: &Base, corpo: &str) -> R<Json> {
    let p = ler(corpo)?;
    let mut vistos = HashSet::new();
    for t in &p.trechos {
        if t.nulo {
            return Err(ErroDeCalculo::interno(""));
        }
        if !vistos.insert(t.numero) {
            return Err(base.erro("CampoInvalido", &format!("Número de trecho duplicado: {}", t.numero), &[]));
        }
    }
    validar_municipio(base, p.origem, &p.uf_origem)?;
    for t in &p.trechos {
        validar_municipio(base, t.municipio, &t.uf)?;
    }
    let extensao_total = p.trechos.iter().fold(Decimal::default(), |s, t| s.mais(&t.extensao));
    let mut ordenados: Vec<&Trecho> = p.trechos.iter().collect();
    ordenados.sort_by_key(|t| t.numero);
    let data = p.emissao.get(..10).unwrap_or_default();
    let (mut cbs, mut estadual, mut municipal) = (Vec::new(), Vec::new(), Vec::new());
    for t in &ordenados {
        let estado = base.por("ufs", &t.uf.to_uppercase()).next().map_or("null", |u| u.s("codigo"));
        cbs.push(aliquota(base, CBS, data, "null", "null")?);
        estadual.push(aliquota(base, IBS_UF, data, estado, "null")?);
        municipal.push(aliquota(base, IBS_MUN, data, "null", &t.municipio.to_string())?);
    }
    let cbs = tributo(&p, &ordenados, &cbs, &extensao_total)?;
    let estadual = tributo(&p, &ordenados, &estadual, &extensao_total)?;
    let municipal = tributo(&p, &ordenados, &municipal, &extensao_total)?;
    let trechos = ordenados
        .iter()
        .zip(cbs.linhas.into_iter().zip(estadual.linhas).zip(municipal.linhas))
        .map(|(t, ((c, e), m))| {
            objeto(vec![
                ("baseCalculo", Some(numero(&p.base_calculo))),
                ("cbs", Some(c)),
                ("extensaoTrecho", Some(numero(&t.extensao))),
                ("ibsEstadual", Some(e)),
                ("ibsMunicipal", Some(m)),
                ("municipio", Some(Json::Num(t.municipio.to_string()))),
                ("numero", Some(Json::Num(t.numero.to_string()))),
                ("uf", Some(Json::texto(&t.uf))),
            ])
        })
        .collect();
    let totais = objeto(vec![
        ("cbsTotal", Some(cbs.total)),
        ("ibsEstadualTotal", Some(estadual.total)),
        ("ibsMunicipalTotal", Some(municipal.total)),
    ]);
    Ok(objeto(vec![
        ("baseCalculo", Some(numero(&p.base_calculo))),
        ("cClassTrib", Some(Json::texto(&p.classificacao))),
        ("cst", Some(Json::texto(&p.cst))),
        ("dataHoraEmissao", Some(Json::texto(&p.emissao))),
        ("extensaoTotal", Some(numero(&extensao_total))),
        ("municipioOrigem", Some(Json::Num(p.origem.to_string()))),
        ("total", Some(totais)),
        ("trechos", Some(Json::Lista(trechos))),
        ("ufMunicipioOrigem", Some(Json::texto(&p.uf_origem))),
    ]))
}
