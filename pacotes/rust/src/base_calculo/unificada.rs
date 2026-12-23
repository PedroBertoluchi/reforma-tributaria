use super::*;

const RG: u8 = 1;
const IS: u8 = 2;
const SN: u8 = 4;
const TOTAL: usize = 15;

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
            .map(|c| match c {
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
    anos: (i64, i64),
    documentos: &'static [u64],
}

const fn soma(nome: &'static str, bases: u8, natureza: Option<Natureza>, inicio: i64, documentos: &'static [u64]) -> Elemento {
    Elemento { nome, soma: true, bases, natureza, anos: (inicio, 2033), documentos }
}

const fn subtrai(nome: &'static str, bases: u8, natureza: Option<Natureza>, fim: i64, documentos: &'static [u64]) -> Elemento {
    Elemento { nome, soma: false, bases, natureza, anos: (2026, fim), documentos }
}

const AMBOS: &[u64] = &[55, 65];
const NFE: &[u64] = &[55];
const BEM: Option<Natureza> = Some(Natureza::Bem);

const ELEMENTOS: [Elemento; TOTAL] = [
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
pub struct Componentes([Option<Decimal>; TOTAL]);

pub(crate) struct Bases {
    pub(crate) rg: Decimal,
    pub(crate) is: Decimal,
    pub(crate) sn: Decimal,
    pub(crate) avisos: Vec<String>,
}

impl Componentes {
    pub(crate) fn ler(l: &mut Leitura, o: &Json, prefixo: &str) -> R<Self> {
        let mut componentes = Self::default();
        for (e, destino) in ELEMENTOS.iter().zip(&mut componentes.0) {
            *destino = l.valor(o, e.nome, prefixo, None)?;
        }
        Ok(componentes)
    }

    pub(crate) fn informados(self) -> Option<Self> {
        self.0.iter().any(Option::is_some).then_some(self)
    }

    pub(crate) fn calcular(&self, base: &Base, ano: i64, natureza: Option<Natureza>, documento: Option<u64>) -> R<Bases> {
        let Some(documento) = documento.filter(|d| AMBOS.contains(d)) else {
            return Err(campo_invalido(base, "Tipo de documento deve ser 55 (NF-e) ou 65 (NFC-e)"));
        };
        let mut r = Bases { rg: Decimal::default(), is: Decimal::default(), sn: Decimal::default(), avisos: Vec::new() };
        for (e, valor) in ELEMENTOS.iter().zip(&self.0) {
            let Some(valor) = valor.as_ref().filter(|v| !v.eh_zero()) else { continue };
            let (inicio, fim) = e.anos;
            let campo = e.nome;
            if !(inicio..=fim).contains(&ano) {
                r.avisos.push(format!(
                    "Campo {campo} não compõe as bases para o ano {ano} (vigência {inicio}–{fim}) e foi ignorado no cálculo"
                ));
            } else if let Some(exigida) = e.natureza.filter(|n| natureza != Some(*n)) {
                let informada = natureza.map_or("null", Natureza::nome);
                r.avisos.push(format!(
                    "Campo {campo} não compõe as bases para a natureza {informada} (aplicável apenas a {}) e foi ignorado no cálculo",
                    exigida.nome()
                ));
            } else if !e.documentos.contains(&documento) {
                r.avisos.push(format!("Campo {campo} não compõe as bases para o documento modelo {documento} e foi ignorado no cálculo"));
            } else {
                for (bit, total) in [(RG, &mut r.rg), (IS, &mut r.is), (SN, &mut r.sn)] {
                    if e.bases & bit != 0 {
                        *total = if e.soma { total.mais(valor) } else { total.menos(valor) };
                    }
                }
            }
        }
        Ok(r)
    }
}

pub(super) fn rota(base: &Base, corpo: &str) -> R<Json> {
    let o = corpo_de(corpo, "BaseCalculoUnificadaInput", "BaseCalculoUnificadaOutput", "calcularBaseUnificada")?;
    let mut l = Leitura::default();
    let ano = inteiro(&o, "anoFatoGerador")?;
    l.obrigatorio(&ano, "anoFatoGerador");
    let documento = inteiro(&o, "tipoDocumento")?;
    l.obrigatorio(&documento, "tipoDocumento");
    let natureza = l.texto(&o, "natureza")?.as_deref().and_then(Natureza::ler);
    l.obrigatorio(&natureza, "natureza");
    let componentes = Componentes::ler(&mut l, &o, "componentes.")?;
    l.concluir()?;
    let documento = documento.and_then(|d| u64::try_from(d).ok());
    let mut bases = componentes.calcular(base, ano.unwrap_or_default(), natureza, documento)?;
    bases.avisos.sort();
    Ok(Json::Obj(vec![
        ("avisos".into(), Json::Lista(bases.avisos.into_iter().map(Json::Texto).collect())),
        ("baseIS".into(), numero(&bases.is.com_escala(2))),
        ("baseRG".into(), numero(&bases.rg.com_escala(2))),
        ("baseSN".into(), numero(&bases.sn.com_escala(2))),
    ]))
}
