use super::{corpo_de, inteiro};
use crate::Servico;
use crate::decimal::Decimal;
use crate::entrada::{Leitura, texto_de};
use crate::erro::{NULO_DO_JAVA, Resultado};
use crate::json::Json;
use crate::saida::numero;
use crate::tabelas::Base;
use std::ops::RangeInclusive;

const RG: u8 = 1;
const IS: u8 = 2;
const SN: u8 = 4;
const QUANTIDADE_DE_ELEMENTOS: usize = 15;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Natureza {
    Bem,
    Servico,
}

impl Natureza {
    fn ler(texto: &str) -> Option<Self> {
        let normalizado: String = texto
            .to_uppercase()
            .chars()
            .map(|caractere| match caractere {
                'Á' | 'À' | 'Ã' => 'A',
                'Ç' => 'C',
                'É' | 'Ê' => 'E',
                'Í' => 'I',
                'Ó' | 'Ô' | 'Õ' => 'O',
                'Ú' => 'U',
                ' ' => '_',
                outro => outro,
            })
            .collect();
        match normalizado.as_str() {
            "BEM" => Some(Self::Bem),
            "SERVICO" => Some(Self::Servico),
            _ => None,
        }
    }

    fn nome(self) -> &'static str {
        match self {
            Self::Bem => "BEM",
            Self::Servico => "SERVICO",
        }
    }
}

struct Elemento {
    nome: &'static str,
    soma: bool,
    bases: u8,
    natureza: Option<Natureza>,
    anos: RangeInclusive<i64>,
    documentos: &'static [u64],
}

const fn soma(
    nome: &'static str,
    bases: u8,
    natureza: Option<Natureza>,
    inicio: i64,
    documentos: &'static [u64],
) -> Elemento {
    Elemento { nome, soma: true, bases, natureza, anos: inicio..=2033, documentos }
}

const fn subtrai(
    nome: &'static str,
    bases: u8,
    natureza: Option<Natureza>,
    fim: i64,
    documentos: &'static [u64],
) -> Elemento {
    Elemento { nome, soma: false, bases, natureza, anos: 2026..=fim, documentos }
}

const AMBOS: &[u64] = &[55, 65];
const NFE: &[u64] = &[55];
const BEM: Option<Natureza> = Some(Natureza::Bem);

const ELEMENTOS: [Elemento; QUANTIDADE_DE_ELEMENTOS] = [
    soma("vProd", RG | IS | SN, None, 2026, AMBOS),
    soma("vFrete", RG | IS | SN, None, 2026, AMBOS),
    soma("vSeg", RG | IS | SN, None, 2026, AMBOS),
    soma("vOutro", RG | IS | SN, None, 2026, AMBOS),
    soma("vII", RG | IS, BEM, 2026, NFE),
    soma("vIS", RG | SN, None, 2027, AMBOS),
    subtrai("vDesc", RG | IS | SN, None, 2033, AMBOS),
    subtrai("vPIS", RG | IS, None, 2026, AMBOS),
    subtrai("vCOFINS", RG | IS, None, 2026, AMBOS),
    subtrai("vICMS", RG | IS, BEM, 2032, AMBOS),
    subtrai("vICMSUFDest", RG | IS, BEM, 2032, NFE),
    subtrai("vFCP", RG | IS, BEM, 2032, AMBOS),
    subtrai("vFCPUFDest", RG | IS, BEM, 2032, NFE),
    subtrai("vICMSMono", RG | IS, BEM, 2032, AMBOS),
    subtrai("vISSQN", RG | IS, Some(Natureza::Servico), 2032, AMBOS),
];

#[derive(Debug, Clone, Default)]
pub(crate) struct Componentes([Option<Decimal>; QUANTIDADE_DE_ELEMENTOS]);

#[derive(Default)]
pub(crate) struct Bases {
    pub(crate) rg: Decimal,
    pub(crate) is: Decimal,
    pub(crate) sn: Decimal,
    pub(crate) avisos: Vec<String>,
}

struct FatoGerador {
    ano: i64,
    natureza: Option<Natureza>,
    documento: u64,
}

fn motivo_de_descarte(elemento: &Elemento, fato_gerador: &FatoGerador) -> Option<String> {
    let campo = elemento.nome;
    let FatoGerador { ano, natureza, documento } = *fato_gerador;
    if !elemento.anos.contains(&ano) {
        let (inicio, fim) = (elemento.anos.start(), elemento.anos.end());
        return Some(format!(
            "Campo {campo} não compõe as bases para o ano {ano} (vigência {inicio}–{fim}) e foi ignorado no cálculo"
        ));
    }
    if let Some(exigida) = elemento.natureza.filter(|exigida| natureza != Some(*exigida)) {
        let informada = natureza.map_or(NULO_DO_JAVA, Natureza::nome);
        return Some(format!(
            "Campo {campo} não compõe as bases para a natureza {informada} (aplicável apenas a {}) \
             e foi ignorado no cálculo",
            exigida.nome()
        ));
    }
    (!elemento.documentos.contains(&documento)).then(|| {
        format!("Campo {campo} não compõe as bases para o documento modelo {documento} e foi ignorado no cálculo")
    })
}

impl Bases {
    fn compor(&mut self, elemento: &Elemento, valor: &Decimal) {
        for (marca, total) in [(RG, &mut self.rg), (IS, &mut self.is), (SN, &mut self.sn)] {
            if elemento.bases & marca != 0 {
                *total = if elemento.soma { total.mais(valor) } else { total.menos(valor) };
            }
        }
    }
}

impl Componentes {
    pub(crate) fn ler(leitura: &mut Leitura, objeto: &Json, prefixo: &str) -> Resultado<Self> {
        let mut componentes = Self::default();
        for (elemento, destino) in ELEMENTOS.iter().zip(&mut componentes.0) {
            *destino = leitura.valor(objeto, elemento.nome, prefixo, None)?;
        }
        Ok(componentes)
    }

    pub(crate) fn informados(self) -> Option<Self> {
        self.0.iter().any(Option::is_some).then_some(self)
    }

    pub(crate) fn calcular(
        &self,
        base: &Base,
        ano: i64,
        natureza: Option<Natureza>,
        documento: Option<u64>,
    ) -> Resultado<Bases> {
        let Some(documento) = documento.filter(|modelo| AMBOS.contains(modelo)) else {
            return Err(base.campo_invalido("Tipo de documento deve ser 55 (NF-e) ou 65 (NFC-e)"));
        };
        let fato_gerador = FatoGerador { ano, natureza, documento };
        let mut bases = Bases::default();
        for (elemento, valor) in ELEMENTOS.iter().zip(&self.0) {
            let Some(valor) = valor.as_ref().filter(|informado| !informado.eh_zero()) else { continue };
            match motivo_de_descarte(elemento, &fato_gerador) {
                Some(aviso) => bases.avisos.push(aviso),
                None => bases.compor(elemento, valor),
            }
        }
        Ok(bases)
    }
}

pub(super) const SERVICO: Servico = Servico {
    ler: |corpo| corpo_de(corpo, "BaseCalculoUnificadaInput", "BaseCalculoUnificadaOutput", "calcularBaseUnificada"),
    calcular,
};

fn calcular(base: &Base, objeto: &Json) -> Resultado<Json> {
    let mut leitura = Leitura::default();
    let ano = inteiro(objeto, "anoFatoGerador")?;
    leitura.obrigatorio(&ano, "anoFatoGerador");
    let documento = inteiro(objeto, "tipoDocumento")?;
    leitura.obrigatorio(&documento, "tipoDocumento");
    let natureza = texto_de(objeto, "natureza")?.as_deref().and_then(Natureza::ler);
    leitura.obrigatorio(&natureza, "natureza");
    let componentes = Componentes::ler(&mut leitura, objeto, "componentes.")?;
    leitura.concluir()?;
    let documento = documento.and_then(|modelo| u64::try_from(modelo).ok());
    let mut bases = componentes.calcular(base, ano.unwrap_or_default(), natureza, documento)?;
    bases.avisos.sort();
    Ok(Json::Obj(vec![
        ("avisos".into(), Json::Lista(bases.avisos.into_iter().map(Json::Texto).collect())),
        ("baseIS".into(), numero(&bases.is.com_escala(2))),
        ("baseRG".into(), numero(&bases.rg.com_escala(2))),
        ("baseSN".into(), numero(&bases.sn.com_escala(2))),
    ]))
}
