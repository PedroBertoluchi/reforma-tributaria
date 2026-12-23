use crate::Calculadora;
use crate::aliquota_propria::aliquota_aplicavel;
use crate::decimal::Decimal;
use crate::erro::ErroDeCalculo;
use crate::json::Json;
use crate::saida::aliquota;
use crate::tabelas::{Base, Linha};

type R<T> = Result<T, ErroDeCalculo>;

const COMPLEMENTOS: &str = include_str!("../dados/complementos.json");

/// Classificação tributária (`cClassTrib`) vigente.
#[derive(Debug, Clone, PartialEq)]
pub struct Classificacao {
    /// Código `cClassTrib`.
    pub codigo: String,
    /// Situação tributária vinculada.
    pub cst: String,
    /// Tipo de alíquota.
    pub tipo_aliquota: String,
    /// Nomenclatura aceita, quando restrita.
    pub nomenclatura: Option<String>,
    /// Início da vigência.
    pub inicio: String,
    /// Fim da vigência.
    pub fim: Option<String>,
}

/// Situação tributária (CST) vigente e os grupos que ela admite.
#[derive(Debug, Clone, PartialEq)]
pub struct Situacao {
    /// Código da situação tributária.
    pub cst: String,
    /// Admite o grupo `gIBSCBS`.
    pub g_ibs_cbs: bool,
    /// Admite a monofasia.
    pub g_ibs_cbs_mono: bool,
    /// Admite redução.
    pub g_red: bool,
    /// Admite diferimento.
    pub g_dif: bool,
    /// Admite transferência de crédito.
    pub g_transf_cred: bool,
    /// Admite crédito presumido da Zona Franca de Manaus.
    pub g_cred_pres_ibs_zfm: bool,
    /// Admite ajuste de competência.
    pub g_ajuste_compet: bool,
    /// Início da vigência.
    pub inicio: String,
    /// Fim da vigência.
    pub fim: Option<String>,
}

/// Fonte de uma alíquota que não está na base oficial.
#[derive(Debug, Clone, PartialEq)]
pub struct Fonte {
    /// Título do documento.
    pub titulo: String,
    /// Data do documento.
    pub data: String,
    /// Endereço do documento.
    pub url: String,
}

/// De onde vem a alíquota de referência.
#[derive(Debug, Clone, PartialEq)]
pub enum Origem {
    /// Base do motor oficial.
    Oficial {
        /// Alíquota em percentual.
        valor: String,
    },
    /// Complemento publicado fora da base oficial.
    Complemento {
        /// Alíquota em percentual.
        valor: String,
        /// Documento que a fixa.
        fonte: Fonte,
    },
    /// Ainda não fixada.
    Indefinida,
}

/// Alíquota de referência de um tributo em uma data.
#[derive(Debug, Clone, PartialEq)]
pub struct AliquotaVigente {
    /// `CBS`, `IBSUF` ou `IBSMun`.
    pub tributo: &'static str,
    /// Origem e valor.
    pub origem: Origem,
}

/// Classificação que a base vincula a um código NCM ou NBS.
#[derive(Debug, Clone, PartialEq)]
pub struct TratamentoDoItem {
    /// Código `cClassTrib`.
    pub c_class_trib: String,
    /// Situação tributária.
    pub cst: String,
    /// `ncm` ou `nbs`.
    pub nomenclatura: &'static str,
    /// Trecho do código em que o vínculo foi encontrado.
    pub prefixo: String,
}

/// Documento que fundamenta um complemento à base oficial.
#[derive(Debug, Clone, PartialEq)]
pub struct FonteDoComplemento {
    /// Título do documento.
    pub titulo: String,
    /// Data do documento.
    pub data: String,
    /// Endereço do documento.
    pub url: String,
    /// Trecho citado.
    pub trecho: Option<String>,
}

/// Data em que a cobrança começa e o documento que a fixa.
#[derive(Debug, Clone, PartialEq)]
pub struct Cobranca {
    /// Início da cobrança (`AAAA-MM-DD`).
    pub inicio: String,
    /// `provisoria` ou `confirmada`.
    pub situacao: String,
    /// Explicação da data.
    pub texto: String,
    /// O que vale antes dela.
    pub antes: String,
    /// Documento que a fixa.
    pub fonte: FonteDoComplemento,
}

/// Alíquota do Imposto Seletivo em uma condição específica.
#[derive(Debug, Clone, PartialEq)]
pub struct VarianteDoSeletivo {
    /// Quando vale.
    pub condicao: String,
    /// Alíquota em percentual.
    pub ad_valorem: String,
    /// Valor em reais por unidade.
    pub ad_rem: Option<String>,
    /// Unidade do valor em reais, quando a variante a informa.
    pub unidade: Option<String>,
    /// Como o número foi obtido.
    pub conta: String,
    /// Último dia em que vale.
    pub fim: Option<String>,
}

/// Alíquota do Imposto Seletivo de um NCM ou NBS.
#[derive(Debug, Clone, PartialEq)]
pub struct AliquotaDoSeletivo {
    /// Alíquota em percentual.
    pub ad_valorem: String,
    /// Valor em reais por unidade.
    pub ad_rem: Option<String>,
    /// Unidade do valor em reais.
    pub unidade: Option<String>,
    /// Variantes ainda vigentes na data.
    pub variantes: Vec<VarianteDoSeletivo>,
    /// Ressalva sobre a alíquota.
    pub condicao: Option<String>,
    /// Documento que a fixa.
    pub fonte: FonteDoComplemento,
}

/// Item alcançado pelo Imposto Seletivo sem um percentual fixo.
#[derive(Debug, Clone, PartialEq)]
pub struct SemPercentualFixo {
    /// Motivo.
    pub texto: String,
    /// Documento que o fundamenta.
    pub fonte: FonteDoComplemento,
}

/// O que se sabe do Imposto Seletivo de um código.
#[derive(Debug, Clone, PartialEq)]
pub enum SeletivoDoItem {
    /// Tem alíquota.
    Aliquota(AliquotaDoSeletivo),
    /// A lei não fixa um percentual único.
    SemPercentualFixo(SemPercentualFixo),
}

pub(crate) fn exigir_data(data: &str) -> R<()> {
    if data.len() == 10 && crate::entrada::data_hora(&format!("{data}T00:00:00Z")) {
        return Ok(());
    }
    Err(invalido(format!("Data inválida: {}", data.chars().take(40).collect::<String>())))
}

fn invalido(mensagem: String) -> ErroDeCalculo {
    ErroDeCalculo {
        status: 400,
        codigo: "CampoInvalido".into(),
        mensagem,
        titulo: "Campos inválidos.".into(),
        caminho: "erro-de-sistema-nao-previsto".into(),
        erros: Box::default(),
    }
}

fn codigo_uf<'a>(base: &'a Base, uf: &str) -> R<&'a str> {
    let sigla = uf.to_uppercase();
    base.por("ufs", &sigla).next().map(|u| u.s("codigo")).ok_or_else(|| base.erro("UfNaoEncontrada", "MESSAGE", &[uf]))
}

fn opcional(linha: &Linha, coluna: &str) -> Option<String> {
    Some(linha.s(coluna)).filter(|v| !v.is_empty()).map(str::to_string)
}

fn formatada(valor: &Decimal) -> String {
    match aliquota(valor) {
        Json::Texto(t) => t,
        _ => String::new(),
    }
}

fn texto(o: &Json, nome: &str) -> String {
    match o.campo(nome) {
        Some(Json::Texto(t)) => t.clone(),
        _ => String::new(),
    }
}

fn base_invalida() -> ErroDeCalculo {
    ErroDeCalculo::interno("Base de dados invalida")
}

fn complementos() -> R<Json> {
    Json::ler(COMPLEMENTOS).map_err(|_| base_invalida())
}

fn lista<'a>(o: &'a Json, nome: &str) -> &'a [Json] {
    match o.campo(nome) {
        Some(Json::Lista(itens)) => itens,
        _ => &[],
    }
}

fn texto_opcional(o: &Json, nome: &str) -> Option<String> {
    match o.campo(nome) {
        Some(Json::Texto(t)) => Some(t.clone()),
        _ => None,
    }
}

fn fonte_do_complemento(o: &Json) -> R<FonteDoComplemento> {
    let fonte = o.campo("fonte").ok_or_else(base_invalida)?;
    Ok(FonteDoComplemento {
        titulo: texto(fonte, "titulo"),
        data: texto(fonte, "data"),
        url: texto(fonte, "url"),
        trecho: texto_opcional(fonte, "trecho"),
    })
}

fn casa(linha: &Json, prefixo: &str, codigo: &str, data: &str) -> bool {
    let fim = texto(linha, "fim");
    codigo.starts_with(prefixo)
        && texto(linha, "inicio").as_str() <= data
        && (fim.is_empty() || data <= fim.as_str())
        && !lista(linha, "excecoes").iter().any(|e| matches!(e, Json::Texto(e) if codigo.starts_with(e.as_str())))
}

fn aliquota_da_linha(linha: &Json, data: &str) -> R<AliquotaDoSeletivo> {
    let variantes = lista(linha, "variantes")
        .iter()
        .map(|v| VarianteDoSeletivo {
            condicao: texto(v, "condicao"),
            ad_valorem: texto(v, "adValorem"),
            ad_rem: texto_opcional(v, "adRem"),
            unidade: texto_opcional(v, "unidade"),
            conta: texto(v, "conta"),
            fim: texto_opcional(v, "fim"),
        })
        .filter(|v| v.fim.as_deref().is_none_or(|fim| data <= fim))
        .collect();
    Ok(AliquotaDoSeletivo {
        ad_valorem: texto(linha, "adValorem"),
        ad_rem: texto_opcional(linha, "adRem"),
        unidade: texto_opcional(linha, "unidade"),
        variantes,
        condicao: texto_opcional(linha, "condicao"),
        fonte: fonte_do_complemento(linha)?,
    })
}

fn complemento(tributo: &str, data: &str) -> R<Option<Origem>> {
    let raiz = complementos()?;
    let Some(Json::Lista(itens)) = raiz.campo("aliquotas") else { return Err(base_invalida()) };
    let achado = itens.iter().find(|c| {
        let fim = texto(c, "fim");
        texto(c, "tributo") == tributo && texto(c, "inicio").as_str() <= data && (fim.is_empty() || fim.as_str() >= data)
    });
    let Some(c) = achado else { return Ok(None) };
    let valor = Decimal::ler(&texto(c, "valor")).ok_or_else(base_invalida)?;
    let fonte = c.campo("fonte").ok_or_else(base_invalida)?;
    Ok(Some(Origem::Complemento {
        valor: formatada(&valor),
        fonte: Fonte { titulo: texto(fonte, "titulo"), data: texto(fonte, "data"), url: texto(fonte, "url") },
    }))
}

impl Calculadora {
    /// Códigos dos municípios de uma UF, em ordem crescente.
    pub fn municipios(&self, uf: &str) -> R<Vec<u32>> {
        let base = self.base()?;
        let codigo = codigo_uf(&base, uf)?;
        let mut lista: Vec<u32> =
            base.todas("municipios").filter(|m| m.s("uf") == codigo).filter_map(|m| m.s("codigo").parse().ok()).collect();
        lista.sort_unstable();
        Ok(lista)
    }

    /// Classificações tributárias vigentes na data (`AAAA-MM-DD`).
    pub fn classificacoes(&self, data: &str) -> R<Vec<Classificacao>> {
        exigir_data(data)?;
        let base = self.base()?;
        let mut lista: Vec<Classificacao> = base
            .todas("classificacoes")
            .filter(|c| c.vigente(data))
            .map(|c| Classificacao {
                codigo: c.s("codigo").to_string(),
                cst: base.por("situacoesTributarias", c.s("situacao")).next().map_or("", |s| s.s("cst")).to_string(),
                tipo_aliquota: c.s("tipoAliquota").to_string(),
                nomenclatura: opcional(&c, "nomenclatura"),
                inicio: c.s("inicio").to_string(),
                fim: opcional(&c, "fim"),
            })
            .collect();
        lista.sort_by(|a, b| a.codigo.cmp(&b.codigo));
        Ok(lista)
    }

    /// Situações tributárias vigentes na data (`AAAA-MM-DD`).
    pub fn situacoes(&self, data: &str) -> R<Vec<Situacao>> {
        exigir_data(data)?;
        let base = self.base()?;
        let mut lista: Vec<Situacao> = base
            .todas("situacoesTributarias")
            .filter(|s| s.vigente(data))
            .map(|s| Situacao {
                cst: s.s("cst").to_string(),
                g_ibs_cbs: s.b("gIBSCBS"),
                g_ibs_cbs_mono: s.b("gIBSCBSMono"),
                g_red: s.b("gRed"),
                g_dif: s.b("gDif"),
                g_transf_cred: s.b("gTransfCred"),
                g_cred_pres_ibs_zfm: s.b("gCredPresIBSZFM"),
                g_ajuste_compet: s.b("gAjusteCompet"),
                inicio: s.s("inicio").to_string(),
                fim: opcional(&s, "fim"),
            })
            .collect();
        lista.sort_by(|a, b| a.cst.cmp(&b.cst));
        Ok(lista)
    }

    /// Alíquotas de CBS, IBS estadual e municipal na data; UF e município são opcionais e,
    /// quando informados, são conferidos e aplicam a alíquota própria do ente.
    pub fn aliquotas_vigentes<'a>(
        &self,
        data: &str,
        uf: impl Into<Option<&'a str>>,
        municipio: impl Into<Option<u32>>,
    ) -> R<Vec<AliquotaVigente>> {
        exigir_data(data)?;
        let base = self.base()?;
        let uf = uf.into();
        let estado = uf.map(|u| codigo_uf(&base, u)).transpose()?;
        let codigo = municipio.into().map(|m| m.to_string());
        if let Some(codigo) = &codigo {
            let Some(m) = base.por("municipios", codigo).next() else {
                return Err(base.erro("MunicipioNaoEncontrado", "MESSAGE", &[codigo]));
            };
            if estado.is_some_and(|e| m.s("uf") != e) {
                return Err(base.erro("MunicipioNaoPertencente", "MESSAGE", &[codigo, uf.unwrap_or_default()]));
            }
        }
        [("CBS", "2"), ("IBSUF", "3"), ("IBSMun", "4")]
            .into_iter()
            .map(|(tributo, id)| {
                let ente = match tributo {
                    "IBSUF" => estado.map(|e| (e, "")),
                    "IBSMun" => codigo.as_deref().map(|m| ("", m)),
                    _ => Some(("", "")),
                };
                let oficial = match ente {
                    Some((uf, municipio)) => aliquota_aplicavel(&base, id, data, uf, municipio)?,
                    None => base.por("aliquotasReferencia", id).find(|a| a.vigente(data)).and_then(|a| a.d("valor")),
                };
                let origem = match oficial {
                    Some(v) => Origem::Oficial { valor: formatada(&v) },
                    None => complemento(tributo, data)?.unwrap_or(Origem::Indefinida),
                };
                Ok(AliquotaVigente { tributo, origem })
            })
            .collect()
    }

    /// Indica se o local muda o valor calculado na data.
    pub fn local_muda_valor(&self, data: &str) -> R<bool> {
        exigir_data(data)?;
        let base = self.base()?;
        Ok(base.todas("aliquotasPadrao").any(|l| l.vigente(data) && (!l.s("uf").is_empty() || !l.s("municipio").is_empty())))
    }

    /// Data em que a cobrança da CBS, do novo IBS e do Imposto Seletivo começa.
    pub fn cobranca(&self) -> R<Cobranca> {
        let raiz = complementos()?;
        let dado = raiz.campo("cobranca").ok_or_else(base_invalida)?;
        Ok(Cobranca {
            inicio: texto(dado, "inicio"),
            situacao: texto(dado, "situacao"),
            texto: texto(dado, "texto"),
            antes: texto(dado, "antes"),
            fonte: fonte_do_complemento(dado)?,
        })
    }

    /// Imposto Seletivo de um NCM ou NBS na data, pelo prefixo mais específico; `None` quando não há.
    pub fn aliquota_do_seletivo(&self, codigo: &str, data: &str) -> R<Option<SeletivoDoItem>> {
        exigir_data(data)?;
        let limpo: String = codigo.chars().take(20).filter(|c| *c != '.' && !c.is_whitespace()).collect();
        if codigo.chars().nth(20).is_some() || !(2..=9).contains(&limpo.len()) || !limpo.bytes().all(|b| b.is_ascii_digit()) {
            return Ok(None);
        }
        let nomenclatura = if limpo.len() == 9 { "nbs" } else { "ncm" };
        let raiz = complementos()?;
        let mut tamanho = 0;
        let mut achado = None;
        for linha in lista(&raiz, "seletivo") {
            let Some(prefixo) = texto_opcional(linha, nomenclatura) else { continue };
            if prefixo.len() <= tamanho || !casa(linha, &prefixo, &limpo, data) {
                continue;
            }
            tamanho = prefixo.len();
            achado = Some(SeletivoDoItem::Aliquota(aliquota_da_linha(linha, data)?));
        }
        if nomenclatura == "ncm" {
            for linha in lista(&raiz, "seletivoSemPercentualFixo") {
                for prefixo in lista(linha, "ncm") {
                    let Json::Texto(prefixo) = prefixo else { continue };
                    if prefixo.len() <= tamanho || !casa(linha, prefixo, &limpo, data) {
                        continue;
                    }
                    tamanho = prefixo.len();
                    let sem = SemPercentualFixo { texto: texto(linha, "texto"), fonte: fonte_do_complemento(linha)? };
                    achado = Some(SeletivoDoItem::SemPercentualFixo(sem));
                }
            }
        }
        Ok(achado)
    }

    /// Classificações que a base vincula a um NCM ou NBS na data, do prefixo mais longo ao mais curto.
    pub fn tratamentos_do_item(&self, codigo: &str, data: &str) -> R<Vec<TratamentoDoItem>> {
        exigir_data(data)?;
        let limpo: String = codigo.chars().take(20).filter(|c| *c != '.' && !c.is_whitespace()).collect();
        if !(2..=9).contains(&limpo.len()) || !limpo.bytes().all(|b| b.is_ascii_digit()) {
            return Err(invalido(format!("Código NCM ou NBS inválido: {}", codigo.chars().take(40).collect::<String>())));
        }
        let base = self.base()?;
        let tipos: Vec<_> = [("ncm", "ncmAplicavel"), ("nbs", "nbsAplicavel")]
            .into_iter()
            .filter(|(tipo, _)| base.por(tipo, &limpo).any(|l| l.vigente(data)))
            .collect();
        if tipos.is_empty() {
            let erro = if limpo.len() == 9 { "NbsNaoEncontrada" } else { "NcmNaoEncontrada" };
            return Err(base.erro(erro, "MESSAGE", &[&limpo, data]));
        }
        let mut lista: Vec<TratamentoDoItem> = Vec::new();
        for (tipo, tabela) in tipos {
            let mut vinculos: Vec<Linha> =
                base.todas(tabela).filter(|l| !l.s(tipo).is_empty() && limpo.starts_with(l.s(tipo)) && l.vigente(data)).collect();
            vinculos.sort_by_key(|l| std::cmp::Reverse(l.s(tipo).len()));
            for vinculo in vinculos {
                let id = vinculo.s("classificacao");
                let Some(c) = base.todas("classificacoes").find(|c| c.s("id") == id && c.vigente(data)) else { continue };
                let repetida = lista.iter().any(|t| t.nomenclatura == tipo && t.c_class_trib == c.s("codigo"));
                if repetida || !crate::calculo::anexo_aceita(&base, tipo, &limpo, &c, data) {
                    continue;
                }
                lista.push(TratamentoDoItem {
                    c_class_trib: c.s("codigo").to_string(),
                    cst: base.por("situacoesTributarias", c.s("situacao")).next().map_or("", |s| s.s("cst")).to_string(),
                    nomenclatura: tipo,
                    prefixo: vinculo.s(tipo).to_string(),
                });
            }
        }
        lista.sort_by(|a, b| b.prefixo.len().cmp(&a.prefixo.len()).then_with(|| a.c_class_trib.cmp(&b.c_class_trib)));
        Ok(lista)
    }
}
