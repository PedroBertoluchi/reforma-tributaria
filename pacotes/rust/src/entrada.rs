use crate::base_calculo::Componentes;
use crate::decimal::Decimal;
use crate::erro::ErroDeCalculo;
use crate::json::Json;
use crate::tabelas::Base;

pub(crate) mod tipadas;

pub(crate) const ITENS_MAXIMOS: usize = 2000;

type R<T> = Result<T, ErroDeCalculo>;

pub(crate) fn de_tipo(tipo: &str) -> ErroDeCalculo {
    ErroDeCalculo::leitura(format!("Cannot deserialize value of type `{tipo}`"))
}

pub(crate) fn convertido<T>(o: &Json, nome: &str, converter: impl Fn(&Json) -> R<Option<T>>) -> R<Option<T>> {
    let Json::Obj(campos) = o else { return Ok(None) };
    let mut ultimo = None;
    for (_, valor) in campos.iter().filter(|(c, _)| c == nome) {
        ultimo = match valor {
            Json::Nulo => None,
            v => converter(v)?,
        };
    }
    Ok(ultimo)
}

fn como_texto(v: &Json, nome: &str) -> R<Option<String>> {
    match v {
        Json::Texto(t) | Json::Num(t) => Ok(Some(t.clone())),
        Json::Bool(b) => Ok(Some(b.to_string())),
        _ => Err(ErroDeCalculo::leitura(format!("Cannot deserialize value of type `java.lang.String` ({nome})"))),
    }
}

pub(crate) fn texto_de(o: &Json, nome: &str) -> R<Option<String>> {
    convertido(o, nome, |v| como_texto(v, nome))
}

pub(crate) fn data_hora_de(o: &Json, nome: &str) -> R<Option<String>> {
    convertido(o, nome, |v| {
        let lido = como_texto(v, nome)?;
        match lido.as_ref().filter(|t| !data_hora(t)) {
            Some(t) => Err(ErroDeCalculo::leitura(format!(
                "Campo '{nome}' [{t}] inválido. Formato esperado: 'yyyy-MM-dd'T'HH:mm:ssXXX'. Exemplo de valor: '2026-01-05T13:45:00-03:00 ou 2026-05-22T10:57:23Z'"
            ))),
            None => Ok(lido),
        }
    })
}

fn sem_valor(t: &str) -> bool {
    matches!(t.trim(), "" | "null")
}

pub(crate) fn decimal_de(o: &Json, nome: &str) -> R<Option<Decimal>> {
    convertido(o, nome, |v| {
        let t = match v {
            Json::Num(t) => t,
            Json::Texto(t) if sem_valor(t) => return Ok(None),
            Json::Texto(t) => t.trim(),
            _ => return Err(de_tipo("java.math.BigDecimal")),
        };
        Decimal::ler(t).map(Some).ok_or_else(|| {
            ErroDeCalculo::leitura(format!(
                "Cannot deserialize value of type `java.math.BigDecimal` from String \"{}\": not a valid representation",
                t.chars().take(80).collect::<String>()
            ))
        })
    })
}

pub(crate) fn converter_inteiro(v: &Json, tipo: &str, bits: u32) -> R<i64> {
    let invalido = |t: &str| {
        ErroDeCalculo::leitura(format!("Cannot deserialize value of type `{tipo}` from String \"{t}\": not a valid `{tipo}` value"))
    };
    let escrito = match v {
        Json::Num(t) => {
            let texto = Decimal::ler(t).ok_or_else(|| invalido(t))?.texto();
            texto.split('.').next().unwrap_or_default().to_string()
        }
        Json::Texto(t) => {
            let aparado = t.trim();
            let digitos = aparado.strip_prefix(['+', '-']).unwrap_or(aparado);
            if digitos.is_empty() || !digitos.bytes().all(|b| b.is_ascii_digit()) {
                return Err(invalido(t));
            }
            aparado.to_string()
        }
        _ => return Err(de_tipo(tipo)),
    };
    let fora = || ErroDeCalculo::leitura(format!("Numeric value ({escrito}) out of range of `{tipo}`"));
    let n: i64 = escrito.parse().map_err(|_| fora())?;
    if bits < 63 && i32::try_from(n).is_err() {
        return Err(fora());
    }
    Ok(n)
}

pub(crate) fn inteiro_de(o: &Json, nome: &str, tipo: &str, bits: u32) -> R<Option<i64>> {
    convertido(o, nome, |v| match v {
        Json::Texto(t) if sem_valor(t) => Ok(None),
        v => converter_inteiro(v, tipo, bits).map(Some),
    })
}

pub(crate) fn objeto_de<'a>(o: &'a Json, nome: &str, tipo: &str) -> R<Option<&'a Json>> {
    let Json::Obj(campos) = o else { return Ok(None) };
    let mut ultimo = None;
    for (_, valor) in campos.iter().filter(|(c, _)| c == nome) {
        ultimo = match valor {
            Json::Nulo => None,
            Json::Obj(_) => Some(valor),
            _ => return Err(de_tipo(tipo)),
        };
    }
    Ok(ultimo)
}

pub(crate) fn total_de(o: &Json, nome: &str) -> usize {
    let Json::Obj(campos) = o else { return 0 };
    campos
        .iter()
        .filter(|(c, _)| c == nome)
        .map(|(_, v)| if let Json::Lista(itens) = v { itens.len() } else { 0 })
        .fold(0, usize::saturating_add)
}

pub(crate) fn lista_de<'a>(o: &'a Json, nome: &str, tipo: &str) -> R<Option<&'a [Json]>> {
    let Json::Obj(campos) = o else { return Ok(None) };
    let mut ultimo = None;
    for (_, valor) in campos.iter().filter(|(c, _)| c == nome) {
        ultimo = match valor {
            Json::Nulo => None,
            Json::Lista(itens) => Some(itens.as_slice()),
            _ => return Err(de_tipo(tipo)),
        };
    }
    Ok(ultimo)
}

#[derive(Debug, Clone, Default)]
pub struct Selecao {
    pub cst: String,
    pub classificacao: String,
}

#[derive(Debug, Clone, Default)]
pub struct Seletivo {
    pub selecao: Selecao,
    pub base_calculo: Option<Decimal>,
    pub quantidade: Option<Decimal>,
    pub unidade: Option<String>,
    pub imposto_informado: Option<Decimal>,
}

#[derive(Debug, Clone, Default)]
pub struct Aliquotas {
    pub cbs: Option<Decimal>,
    pub ibs_estadual: Option<Decimal>,
    pub ibs_municipal: Option<Decimal>,
    pub seletivo_ad_valorem: Option<Decimal>,
    pub seletivo_ad_rem: Option<Decimal>,
}

#[derive(Debug, Clone, Default)]
pub struct Item {
    pub nulo: bool,
    pub numero: u64,
    pub ncm: Option<String>,
    pub nbs: Option<String>,
    pub selecao: Selecao,
    pub base_calculo: Option<Decimal>,
    pub quantidade: Option<Decimal>,
    pub unidade: Option<String>,
    pub seletivo: Option<Seletivo>,
    pub regular: Option<Selecao>,
    pub componentes: Option<Componentes>,
    pub aliquotas: Option<Aliquotas>,
}

#[derive(Debug, Clone, Default)]
pub struct Operacao {
    pub data: Option<String>,
    pub municipio: u64,
    pub uf: Option<String>,
    pub tipo_documento: Option<u64>,
    pub ente: Option<u8>,
    pub tipo_operacao: Option<u8>,
    pub compra_governamental: bool,
    pub itens: Vec<Item>,
}

pub(crate) fn data_hora(v: &str) -> bool {
    let formato = |modelo: &str, t: &str| {
        modelo.len() == t.len() && modelo.bytes().zip(t.bytes()).all(|(m, c)| if m == b'd' { c.is_ascii_digit() } else { m == c })
    };
    let Some((principal, zona)) = v.split_at_checked(19) else { return false };
    let zona_ok = zona == "Z" || formato("+dd:dd", zona) || formato("-dd:dd", zona);
    if !formato("dddd-dd-ddTdd:dd:dd", principal) || !zona_ok {
        return false;
    }
    let numero = |i: usize, n: usize| v.get(i..i.saturating_add(n)).and_then(|p| p.parse::<u32>().ok()).unwrap_or(u32::MAX);
    let (ano, mes, dia) = (numero(0, 4), numero(5, 2), numero(8, 2));
    let bissexto = ano % 4 == 0 && (ano % 100 != 0 || ano % 400 == 0);
    let dias = match mes {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if bissexto => 29,
        2 => 28,
        _ => 0,
    };
    let zona_valida = zona == "Z" || (zona.get(1..3).is_some_and(|h| h <= "18") && zona.get(4..6).is_some_and(|m| m <= "59"));
    (1..=dias).contains(&dia) && numero(11, 2) < 24 && numero(14, 2) < 60 && numero(17, 2) < 60 && zona_valida
}

#[derive(Default)]
pub(crate) struct Leitura {
    pub(crate) campos: Vec<(String, String)>,
}

impl Leitura {
    pub(crate) fn falha(&mut self, caminho: &str, mensagem: &str) {
        self.campos.push((caminho.into(), mensagem.into()));
    }

    pub(crate) fn concluir(self) -> Result<(), ErroDeCalculo> {
        concluir(&self.campos)
    }

    pub(crate) fn texto(&self, o: &Json, nome: &str) -> Result<Option<String>, ErroDeCalculo> {
        texto_de(o, nome)
    }

    pub(crate) fn decimal(&self, o: &Json, nome: &str) -> Result<Option<Decimal>, ErroDeCalculo> {
        decimal_de(o, nome)
    }

    fn inteiro(
        &mut self,
        o: &Json,
        nome: &str,
        caminho: &str,
        faixa: (u64, Option<u64>),
        tipo: &str,
    ) -> Result<Option<u64>, ErroDeCalculo> {
        let bits = if tipo == "Long" { 63 } else { 31 };
        let Some(n) = inteiro_de(o, nome, &format!("java.lang.{tipo}"), bits)? else { return Ok(None) };
        let valor = u64::try_from(n).ok();
        if valor.is_none_or(|v| v < faixa.0) {
            self.falha(caminho, &format!("deve ser maior que ou igual à {}", faixa.0));
        } else if let Some(maximo) = faixa.1.filter(|m| valor.is_some_and(|v| v > *m)) {
            self.falha(caminho, &format!("deve ser menor que ou igual à {maximo}"));
        }
        Ok(Some(valor.unwrap_or(0)))
    }

    pub(crate) fn obrigatorio<T>(&mut self, v: &Option<T>, caminho: &str) {
        if v.is_none() {
            self.falha(caminho, "não deve ser nulo");
        }
    }

    fn codigo(&mut self, o: &Json, nome: &str, prefixo: &str, tamanho: usize) -> Result<String, ErroDeCalculo> {
        let caminho = format!("{prefixo}{nome}");
        let v = self.texto(o, nome)?;
        self.obrigatorio(&v, &caminho);
        if let Some(t) = &v {
            if t.is_empty() || !t.chars().all(|c| c.is_ascii_digit()) {
                self.falha(&caminho, "Informar somente dígitos");
            }
            if t.chars().count() != tamanho {
                self.falha(&caminho, &format!("tamanho deve ser entre {tamanho} e {tamanho}"));
            }
        }
        Ok(v.unwrap_or_default())
    }

    fn selecao(&mut self, o: &Json, prefixo: &str) -> Result<Selecao, ErroDeCalculo> {
        Ok(Selecao { cst: self.codigo(o, "cst", prefixo, 3)?, classificacao: self.codigo(o, "cClassTrib", prefixo, 6)? })
    }

    pub(crate) fn valor(
        &mut self,
        o: &Json,
        nome: &str,
        prefixo: &str,
        digitos: Option<(i64, i64)>,
    ) -> Result<Option<Decimal>, ErroDeCalculo> {
        let v = self.decimal(o, nome)?;
        if let Some(d) = &v {
            let caminho = format!("{prefixo}{nome}");
            if d.eh_negativo() {
                self.falha(&caminho, "deve ser maior ou igual a 0");
            }
            if let Some((i, f)) = digitos.filter(|(i, f)| d.casas_inteiras() > *i || d.escala() > *f) {
                self.falha(&caminho, &format!("valor númerico fora do limite (<{i} dígito>.<{f} dígitos> esperar)"));
            }
        }
        Ok(v)
    }

    fn aliquota(&mut self, o: &Json, nome: &str, prefixo: &str) -> Result<Option<Decimal>, ErroDeCalculo> {
        let v = self.valor(o, nome, prefixo, Some((3, 4)))?;
        if v.as_ref().is_some_and(|d| *d > Decimal::inteiro(100)) {
            self.falha(&format!("{prefixo}{nome}"), "deve ser menor que ou igual a 100.00");
        }
        Ok(v)
    }

    fn item(&mut self, o: &Json) -> Result<Item, ErroDeCalculo> {
        let numero = self.inteiro(o, "numero", "numero", (1, Some(9_999_999)), "Integer")?;
        self.obrigatorio(&numero, "numero");
        let seletivo = match objeto_de(o, "impostoSeletivo", "br.gov.serpro.rtc.api.model.input.ImpostoSeletivoInput")? {
            None => None,
            Some(s) => {
                let q = "impostoSeletivo.".to_string();
                let base = self.valor(s, "baseCalculo", &q, Some((13, 2)))?;
                self.obrigatorio(&base, &format!("{q}baseCalculo"));
                Some(Seletivo {
                    selecao: self.selecao(s, &q)?,
                    base_calculo: base,
                    quantidade: self.valor(s, "quantidade", &q, Some((11, 4)))?,
                    unidade: self.texto(s, "unidade")?,
                    imposto_informado: self.valor(s, "impostoInformado", &q, Some((13, 2)))?,
                })
            }
        };
        let regular = match objeto_de(o, "tributacaoRegular", "br.gov.serpro.rtc.api.model.input.TributacaoRegularInput")? {
            None => None,
            Some(s) => Some(self.selecao(s, "tributacaoRegular.")?),
        };
        let aliquotas = match objeto_de(o, "aliquotasNominais", "br.gov.serpro.rtc.api.model.input.AliquotasNominaisInput")? {
            None => None,
            Some(a) => {
                let q = "aliquotasNominais.".to_string();
                let mut r = Aliquotas {
                    cbs: self.aliquota(a, "cbs", &q)?,
                    ibs_estadual: self.aliquota(a, "ibsEstadual", &q)?,
                    ibs_municipal: self.aliquota(a, "ibsMunicipal", &q)?,
                    ..Aliquotas::default()
                };
                if let Some(s) = objeto_de(a, "impostoSeletivo", "br.gov.serpro.rtc.api.model.input.AliquotasNominaisImpostoSeletivo")? {
                    let q = format!("{q}impostoSeletivo.");
                    r.seletivo_ad_valorem = self.aliquota(s, "adValorem", &q)?;
                    r.seletivo_ad_rem = self.valor(s, "adRem", &q, None)?;
                }
                Some(r)
            }
        };
        let componentes = match objeto_de(o, "gComponentesBC", "br.gov.serpro.rtc.api.model.input.basecalculo.ComponentesBaseCalculoInput")?
        {
            None => None,
            Some(c) => Componentes::ler(self, c, "gComponentesBC.")?.informados(),
        };
        let quantidade = self.decimal(o, "quantidade")?;
        if quantidade.as_ref().is_some_and(|d| d.casas_inteiras() > 11 || d.escala() > 4) {
            self.falha("quantidade", "valor númerico fora do limite (<11 dígito>.<4 dígitos> esperar)");
        }
        Ok(Item {
            nulo: false,
            numero: numero.unwrap_or(0),
            ncm: self.texto(o, "ncm")?,
            nbs: self.texto(o, "nbs")?,
            selecao: self.selecao(o, "")?,
            base_calculo: self.valor(o, "baseCalculo", "", Some((13, 2)))?,
            quantidade,
            unidade: self.texto(o, "unidade")?,
            seletivo,
            regular,
            componentes,
            aliquotas,
        })
    }
}

pub(crate) fn raiz(corpo: &str, tipo: &str, assinatura: &str) -> Result<Json, ErroDeCalculo> {
    raiz_com(corpo, tipo, assinatura, Json::ler)
}

pub(crate) fn raiz_com(corpo: &str, tipo: &str, assinatura: &str, ler: fn(&str) -> Result<Json, String>) -> R<Json> {
    let ausente = || ErroDeCalculo::corpo_ausente(assinatura);
    if corpo.trim_start_matches('\u{feff}').trim().is_empty() {
        return Err(ausente());
    }
    match ler(corpo).map_err(ErroDeCalculo::leitura)? {
        o @ Json::Obj(_) => Ok(o),
        Json::Nulo => Err(ausente()),
        Json::Lista(_) => Err(ErroDeCalculo::leitura(format!(
            "Cannot deserialize value of type `{tipo}` from Array value (token `JsonToken.START_ARRAY`)"
        ))),
        Json::Texto(t) => Err(ErroDeCalculo::leitura(format!(
            "Cannot construct instance of `{tipo}` (although at least one Creator exists): no String-argument constructor/factory method to deserialize from String value ('{t}')"
        ))),
        _ => Err(ErroDeCalculo::leitura(format!("Cannot deserialize value of type `{tipo}`"))),
    }
}

pub(crate) fn concluir(campos: &[(String, String)]) -> Result<(), ErroDeCalculo> {
    if campos.is_empty() {
        return Ok(());
    }
    Err(ErroDeCalculo::campos(campos.iter().map(|(caminho, mensagem)| format!("[{caminho}: {mensagem}] ")).collect()))
}

pub(crate) struct Lida {
    pub(crate) raiz: Json,
    pub(crate) operacao: Operacao,
    pub(crate) campos: Vec<(String, String)>,
    pub(crate) itens: Vec<Vec<(String, String)>>,
}

impl Operacao {
    pub(crate) fn de_json(_base: &Base, corpo: &str) -> Result<Self, ErroDeCalculo> {
        let lida = ler(
            corpo,
            "org.springframework.http.ResponseEntity<br.gov.serpro.rtc.api.model.roc.ROCDomain> br.gov.serpro.rtc.api.controller.CalculadoraTributoController.calcularTributos(br.gov.serpro.rtc.api.model.input.OperacaoInput)",
        )?;
        let mut campos = lida.campos;
        for (i, item) in lida.itens.into_iter().enumerate() {
            campos.extend(item.into_iter().map(|(caminho, mensagem)| (format!("itens[{i}].{caminho}"), mensagem)));
        }
        concluir(&campos)?;
        Ok(lida.operacao)
    }
}

pub(crate) fn ler(corpo: &str, assinatura: &str) -> Result<Lida, ErroDeCalculo> {
    let raiz = raiz(corpo, "br.gov.serpro.rtc.api.model.input.OperacaoInput", assinatura)?;
    let mut l = Leitura::default();
    let mut itens_lidos = Vec::new();
    let mut datas = Vec::new();
    for nome in ["dhFatoGerador", "dataHoraEmissao"] {
        let v = data_hora_de(&raiz, nome)?;
        datas.push(v.and_then(|t| t.get(..10).map(str::to_string)));
    }
    for nome in ["id", "versao"] {
        let v = l.texto(&raiz, nome)?;
        l.obrigatorio(&v, nome);
    }
    let municipio = l.inteiro(&raiz, "municipio", "municipio", (0, Some(9_999_999)), "Long")?;
    l.obrigatorio(&municipio, "municipio");
    let uf = l.texto(&raiz, "uf")?;
    if uf.as_ref().is_some_and(|u| u.chars().count() != 2) {
        l.falha("uf", "tamanho deve ser entre 2 e 2");
    }
    let mut o = Operacao {
        data: datas.into_iter().flatten().next(),
        municipio: municipio.unwrap_or(0),
        uf,
        tipo_documento: l.inteiro(&raiz, "tpDoc", "tpDoc", (1, Some(999)), "Integer")?,
        ..Operacao::default()
    };
    if let Some(g) = objeto_de(&raiz, "gCompraGov", "br.gov.serpro.rtc.api.model.input.CompraGovernamentalInput")? {
        o.compra_governamental = true;
        for (nome, classe, maximo) in [("tpEnteGov", "TipoEnteGovernamental", 6_u8), ("tpOperGov", "TipoOperacaoGovernamental", 5)] {
            let enumeracao = format!("br.gov.serpro.rtc.api.model.input.calculadora.enumeration.{classe}");
            let v = convertido(g, nome, |v| {
                let t = match v {
                    Json::Texto(t) => t.trim(),
                    Json::Num(t) if !t.contains(['.', 'e', 'E']) => t,
                    _ => return Err(de_tipo(&enumeracao)),
                };
                (1..=maximo).find(|n: &u8| n.to_string() == t).map(Some).ok_or_else(|| {
                    let aceitos = (1..=maximo).map(|n| n.to_string()).collect::<Vec<_>>().join(", ");
                    ErroDeCalculo::leitura(format!(
                        "Cannot deserialize value of type `{enumeracao}` from String \"{t}\": not one of the values accepted for Enum class: [{aceitos}]"
                    ))
                })
            })?;
            if maximo == 6 {
                l.obrigatorio(&v, "gCompraGov.tpEnteGov");
                o.ente = v;
            } else {
                o.tipo_operacao = v;
            }
        }
    }
    if total_de(&raiz, "itens") > ITENS_MAXIMOS {
        return Err(ErroDeCalculo::leitura("Quantidade de itens acima do limite".into()));
    }
    match lista_de(&raiz, "itens", "java.util.ArrayList")? {
        Some(itens) if !itens.is_empty() => {
            for item in itens {
                let mut propria = Leitura::default();
                o.itens.push(match item {
                    Json::Nulo => Item { nulo: true, ..Item::default() },
                    Json::Obj(_) => propria.item(item)?,
                    _ => return Err(de_tipo("br.gov.serpro.rtc.api.model.input.ItemOperacaoInput")),
                });
                itens_lidos.push(propria.campos);
            }
        }
        _ => l.falha("itens", "não deve estar vazio"),
    }
    Ok(Lida { raiz, operacao: o, campos: l.campos, itens: itens_lidos })
}
