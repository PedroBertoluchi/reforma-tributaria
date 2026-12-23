use super::{ANO_SEM_ICMS_ISS, ANO_SEM_PIS_COFINS, corpo_de, inteiro};
use crate::Servico;
use crate::decimal::Decimal;
use crate::entrada::Leitura;
use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;
use crate::saida::numero;
use crate::tabelas::Base;

const COMUNS: [&str; 6] = ["valorBem", "ajusteAcrescimos", "juros", "multas", "encargos", "outrosTributos"];

struct Valores(Vec<(&'static str, Decimal)>);

impl Valores {
    fn de(&self, nome: &str) -> Decimal {
        self.0.iter().find(|(campo, _)| *campo == nome).map(|(_, valor)| valor.clone()).unwrap_or_default()
    }

    fn somar(&self, nomes: &[&str]) -> Decimal {
        nomes.iter().fold(Decimal::default(), |total, nome| total.mais(&self.de(nome)))
    }
}

struct ValoresLidos {
    informados: Valores,
    nulos: Vec<&'static str>,
}

struct Extincao {
    ano: i64,
    campos: &'static [(&'static str, &'static str)],
}

struct Regra {
    soma: &'static [&'static str],
    subtrai: &'static [&'static str],
    ano_inicial: i64,
    mensagem_antes_do_inicio: &'static str,
    extintos: &'static [Extincao],
}

const ICMS_ISS: Extincao = Extincao { ano: ANO_SEM_ICMS_ISS, campos: &[("icms", "ICMS"), ("iss", "ISS")] };

const PIS_COFINS: Extincao = Extincao {
    ano: ANO_SEM_PIS_COFINS,
    campos: &[
        ("cofins", "COFINS"),
        ("cofinsImportacao", "COFINS Importação"),
        ("pis", "PIS"),
        ("pisImportacao", "PIS Importação"),
    ],
};

const SELETIVO: Regra = Regra {
    soma: &["freteCobrado", "demaisImportancias"],
    subtrai: &["cosip", "ipi", "descontoIncondicional", "bonificacao", "devolucaoVendas", "icms", "iss"],
    ano_inicial: 2027,
    mensagem_antes_do_inicio: "Para IS, o ano do fato gerador deve ser 2027 ou superior",
    extintos: &[ICMS_ISS],
};

const CBS_IBS: Regra = Regra {
    soma: &["frete", "impostoSeletivo", "demaisImportancias"],
    subtrai: &[
        "cosip",
        "ipi",
        "descontoIncondicional",
        "pis",
        "pisImportacao",
        "cofins",
        "cofinsImportacao",
        "icms",
        "iss",
    ],
    ano_inicial: 2026,
    mensagem_antes_do_inicio: "Para CBS/IBS, o ano do fato gerador deve ser 2026 ou superior",
    extintos: &[PIS_COFINS, ICMS_ISS],
};

fn ler_valores(leitura: &mut Leitura, objeto: &Json, regra: &Regra) -> Resultado<ValoresLidos> {
    let mut informados = Valores(Vec::new());
    let mut nulos = Vec::new();
    for &nome in COMUNS.iter().chain(regra.soma).chain(regra.subtrai) {
        match leitura.valor(objeto, nome, "", None)? {
            Some(valor) => informados.0.push((nome, valor)),
            None if matches!(objeto, Json::Obj(campos) if campos.iter().any(|(campo, _)| campo == nome)) => {
                nulos.push(nome);
            }
            None => {}
        }
    }
    Ok(ValoresLidos { informados, nulos })
}

fn recusar_extintos(base: &Base, ano: i64, lidos: &ValoresLidos, extintos: &[Extincao]) -> Resultado<()> {
    for extincao in extintos {
        if extincao.campos.iter().any(|(campo, _)| lidos.nulos.contains(campo)) {
            return Err(ErroDeCalculo::interno(""));
        }
        let informados: Vec<&str> = extincao
            .campos
            .iter()
            .filter(|(campo, _)| !lidos.informados.de(campo).eh_zero())
            .map(|(_, rotulo)| *rotulo)
            .collect();
        if ano >= extincao.ano && !informados.is_empty() {
            let mensagem = format!(
                "Os seguintes campos não podem ser informados a partir de {}: {}",
                extincao.ano,
                informados.join(", ")
            );
            return Err(base.campo_invalido(&mensagem));
        }
    }
    Ok(())
}

fn calcular(base: &Base, objeto: &Json, regra: &Regra) -> Resultado<Json> {
    let mut leitura = Leitura::default();
    let ano = inteiro(objeto, "anoFatoGerador")?;
    leitura.obrigatorio(&ano, "anoFatoGerador");
    if ano.is_some_and(|informado| informado <= 0) {
        leitura.falha("anoFatoGerador", "deve ser maior que 0");
    }
    let lidos = ler_valores(&mut leitura, objeto, regra)?;
    leitura.concluir()?;
    let ano = ano.unwrap_or_default();
    if ano < regra.ano_inicial {
        return Err(base.campo_invalido(regra.mensagem_antes_do_inicio));
    }
    recusar_extintos(base, ano, &lidos, regra.extintos)?;
    if !lidos.nulos.is_empty() {
        return Err(ErroDeCalculo::interno(""));
    }
    let valores = &lidos.informados;
    let resultado = valores.somar(&COMUNS).mais(&valores.somar(regra.soma)).menos(&valores.somar(regra.subtrai));
    if resultado.eh_negativo() {
        return Err(base.campo_invalido(
            "Base de cálculo não pode ser negativa. A soma dos valores que não integram a base é maior que a soma \
             dos valores que integram a base.",
        ));
    }
    Ok(Json::Obj(vec![("baseCalculo".into(), numero(&resultado))]))
}

pub(super) const SERVICO_CBS_IBS: Servico = Servico {
    ler: |corpo| corpo_de(corpo, "BaseCalculoCibsInput", "BaseCalculoCibsModel", "calcularCibs"),
    calcular: |base, objeto| calcular(base, objeto, &CBS_IBS),
};

pub(super) const SERVICO_SELETIVO: Servico = Servico {
    ler: |corpo| {
        let entrada = "BaseCalculoISMercadoriasInput";
        corpo_de(corpo, entrada, "BaseCalculoISMercadoriasModel", "calcularISMercadorias")
    },
    calcular: |base, objeto| calcular(base, objeto, &SELETIVO),
};
