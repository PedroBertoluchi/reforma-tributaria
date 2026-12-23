use super::*;

const COMUNS: [&str; 6] = ["valorBem", "ajusteAcrescimos", "juros", "multas", "encargos", "outrosTributos"];

struct Valores(Vec<(&'static str, Decimal)>);

impl Valores {
    fn de(&self, nome: &str) -> Decimal {
        self.0.iter().find(|(n, _)| *n == nome).map(|(_, v)| v.clone()).unwrap_or_default()
    }

    fn somar(&self, nomes: &[&str]) -> Decimal {
        nomes.iter().fold(Decimal::default(), |total, n| total.mais(&self.de(n)))
    }
}

type Extincao = (i64, &'static [(&'static str, &'static str)]);

struct Regra {
    soma: &'static [&'static str],
    subtrai: &'static [&'static str],
    inicio: (i64, &'static str),
    extintos: &'static [Extincao],
}

const ICMS_ISS: Extincao = (2033, &[("icms", "ICMS"), ("iss", "ISS")]);

const PIS_COFINS: Extincao =
    (2027, &[("cofins", "COFINS"), ("cofinsImportacao", "COFINS Importação"), ("pis", "PIS"), ("pisImportacao", "PIS Importação")]);

const SELETIVO: Regra = Regra {
    soma: &["freteCobrado", "demaisImportancias"],
    subtrai: &["cosip", "ipi", "descontoIncondicional", "bonificacao", "devolucaoVendas", "icms", "iss"],
    inicio: (2027, "Para IS, o ano do fato gerador deve ser 2027 ou superior"),
    extintos: &[ICMS_ISS],
};

const CBS_IBS: Regra = Regra {
    soma: &["frete", "impostoSeletivo", "demaisImportancias"],
    subtrai: &["cosip", "ipi", "descontoIncondicional", "pis", "pisImportacao", "cofins", "cofinsImportacao", "icms", "iss"],
    inicio: (2026, "Para CBS/IBS, o ano do fato gerador deve ser 2026 ou superior"),
    extintos: &[PIS_COFINS, ICMS_ISS],
};

fn calcular(base: &Base, o: &Json, regra: &Regra) -> R<Json> {
    let mut l = Leitura::default();
    let ano = inteiro(o, "anoFatoGerador")?;
    l.obrigatorio(&ano, "anoFatoGerador");
    if ano.is_some_and(|a| a <= 0) {
        l.falha("anoFatoGerador", "deve ser maior que 0");
    }
    let mut valores = Valores(Vec::new());
    let mut nulos = Vec::new();
    for nome in COMUNS.iter().chain(regra.soma).chain(regra.subtrai) {
        match l.valor(o, nome, "", None)? {
            Some(v) => valores.0.push((nome, v)),
            None if matches!(o, Json::Obj(c) if c.iter().any(|(n, _)| n == nome)) => nulos.push(*nome),
            None => {}
        }
    }
    l.concluir()?;
    let ano = ano.unwrap_or_default();
    if ano < regra.inicio.0 {
        return Err(campo_invalido(base, regra.inicio.1));
    }
    for (extincao, campos) in regra.extintos {
        if campos.iter().any(|(c, _)| nulos.contains(c)) {
            return Err(ErroDeCalculo::interno(""));
        }
        let informados: Vec<&str> = campos.iter().filter(|(c, _)| !valores.de(c).eh_zero()).map(|(_, n)| *n).collect();
        if ano >= *extincao && !informados.is_empty() {
            let mensagem = format!("Os seguintes campos não podem ser informados a partir de {extincao}: {}", informados.join(", "));
            return Err(campo_invalido(base, &mensagem));
        }
    }
    if !nulos.is_empty() {
        return Err(ErroDeCalculo::interno(""));
    }
    let resultado = valores.somar(&COMUNS).mais(&valores.somar(regra.soma)).menos(&valores.somar(regra.subtrai));
    if resultado.eh_negativo() {
        return Err(campo_invalido(
            base,
            "Base de cálculo não pode ser negativa. A soma dos valores que não integram a base é maior que a soma dos valores que integram a base.",
        ));
    }
    Ok(Json::Obj(vec![("baseCalculo".into(), numero(&resultado))]))
}

pub(super) fn cbs_ibs(base: &Base, corpo: &str) -> R<Json> {
    let o = corpo_de(corpo, "BaseCalculoCibsInput", "BaseCalculoCibsModel", "calcularCibs")?;
    calcular(base, &o, &CBS_IBS)
}

pub(super) fn seletivo(base: &Base, corpo: &str) -> R<Json> {
    let o = corpo_de(corpo, "BaseCalculoISMercadoriasInput", "BaseCalculoISMercadoriasModel", "calcularISMercadorias")?;
    calcular(base, &o, &SELETIVO)
}
