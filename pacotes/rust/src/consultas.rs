use crate::Calculadora;
use crate::aliquota_propria::{Ente, aliquota_aplicavel, referencia_vigente};
use crate::erro::{ErroDeCalculo, Resultado};
use crate::localidade::{exigir_municipio_da_uf, uf_da_sigla};
use crate::saida::texto_da_aliquota;
use crate::tabelas::{Base, ClassificacaoTributaria};

mod complementos;
mod itens;

pub use crate::nomenclatura::Nomenclatura;
pub use crate::tributo::{TipoAliquota, Tributo};

/// Grau de certeza do início da cobrança; `Display` devolve `provisoria` ou `confirmada`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SituacaoDaCobranca {
    /// Data que ainda depende de ato posterior.
    Provisoria,
    /// Data já fixada.
    Confirmada,
}

impl SituacaoDaCobranca {
    const fn texto(self) -> &'static str {
        match self {
            Self::Provisoria => "provisoria",
            Self::Confirmada => "confirmada",
        }
    }
}

impl std::fmt::Display for SituacaoDaCobranca {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.pad(self.texto())
    }
}

/// Classificação tributária (`cClassTrib`) vigente.
#[derive(Debug, Clone, PartialEq)]
pub struct Classificacao {
    /// Código `cClassTrib`.
    pub codigo: String,
    /// Situação tributária vinculada.
    pub cst: String,
    /// Tipo de alíquota.
    pub tipo_aliquota: TipoAliquota,
    /// Nomenclaturas aceitas; vazia quando a base não vincula nenhuma.
    pub nomenclaturas: Vec<Nomenclatura>,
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
        fonte: FonteDoComplemento,
    },
    /// Ainda não fixada.
    Indefinida,
}

/// Alíquota de referência de um tributo em uma data.
#[derive(Debug, Clone, PartialEq)]
pub struct AliquotaVigente {
    /// CBS, parcela estadual do IBS ou parcela municipal; nunca o Imposto Seletivo.
    pub tributo: Tributo,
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
    /// Nomenclatura do código em que o vínculo foi encontrado.
    pub nomenclatura: Nomenclatura,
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
    /// Se a data já está fixada.
    pub situacao: SituacaoDaCobranca,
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

pub(crate) fn exigir_data(data: &str) -> Resultado<()> {
    if crate::entrada::data_valida(data) {
        return Ok(());
    }
    Err(ErroDeCalculo::consulta_invalida(format!("Data inválida: {}", data.chars().take(40).collect::<String>())))
}

fn cst_da_situacao(base: &Base, id: &str) -> Resultado<String> {
    let situacoes = &base.tabelas.situacoes_tributarias;
    let situacao = situacoes.por(id).next().ok_or_else(|| {
        let motivo = format!("não tem a situação {id}");
        ErroDeCalculo::tabela_invalida(situacoes.nome(), &motivo)
    })?;
    Ok(situacao.cst.clone())
}

fn nomenclaturas_aceitas(base: &Base, linha: &ClassificacaoTributaria) -> Resultado<Vec<Nomenclatura>> {
    let Some(texto) = linha.nomenclatura.as_deref() else { return Ok(Vec::new()) };
    Nomenclatura::aceitas(texto).map(<[_]>::to_vec).ok_or_else(|| {
        let motivo = format!("tem a nomenclatura desconhecida {texto}");
        ErroDeCalculo::tabela_invalida(base.tabelas.classificacoes.nome(), &motivo)
    })
}

impl Calculadora {
    /// Códigos dos municípios de uma UF, em ordem crescente.
    pub fn municipios(&self, uf: &str) -> Resultado<Vec<u32>> {
        let base = self.base()?;
        let estado = uf_da_sigla(&base, uf)?;
        let mut lista: Vec<u32> = base
            .tabelas
            .municipios
            .todas()
            .filter(|municipio| municipio.uf == estado.codigo)
            .filter_map(|municipio| municipio.codigo.parse().ok())
            .collect();
        lista.sort_unstable();
        Ok(lista)
    }

    /// Classificações tributárias vigentes na data (`AAAA-MM-DD`).
    pub fn classificacoes(&self, data: &str) -> Resultado<Vec<Classificacao>> {
        exigir_data(data)?;
        let base = self.base()?;
        let mut lista: Vec<Classificacao> = base
            .tabelas
            .classificacoes
            .vigentes(data)
            .map(|linha| {
                Ok(Classificacao {
                    codigo: linha.codigo.clone(),
                    cst: cst_da_situacao(&base, &linha.situacao)?,
                    tipo_aliquota: TipoAliquota::da_base(&base, &linha.tipo_aliquota)?,
                    nomenclaturas: nomenclaturas_aceitas(&base, linha)?,
                    inicio: linha.inicio.clone(),
                    fim: linha.fim.clone(),
                })
            })
            .collect::<Resultado<_>>()?;
        lista.sort_by(|a, b| a.codigo.cmp(&b.codigo));
        Ok(lista)
    }

    /// Situações tributárias vigentes na data (`AAAA-MM-DD`).
    pub fn situacoes(&self, data: &str) -> Resultado<Vec<Situacao>> {
        exigir_data(data)?;
        let base = self.base()?;
        let mut lista: Vec<Situacao> = base
            .tabelas
            .situacoes_tributarias
            .vigentes(data)
            .map(|linha| Situacao {
                cst: linha.cst.clone(),
                g_ibs_cbs: linha.g_ibs_cbs,
                g_ibs_cbs_mono: linha.g_ibs_cbs_mono,
                g_red: linha.g_red,
                g_dif: linha.g_dif,
                g_transf_cred: linha.g_transf_cred,
                g_cred_pres_ibs_zfm: linha.g_cred_pres_ibs_zfm,
                g_ajuste_compet: linha.g_ajuste_compet,
                inicio: linha.inicio.clone(),
                fim: linha.fim.clone(),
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
    ) -> Resultado<Vec<AliquotaVigente>> {
        exigir_data(data)?;
        let base = self.base()?;
        let uf = uf.into();
        let estado = uf.map(|sigla| uf_da_sigla(&base, sigla)).transpose()?;
        let codigo = municipio.into().map(|numero| numero.to_string());
        if let Some(codigo) = &codigo {
            exigir_municipio_da_uf(&base, codigo, uf.unwrap_or_default(), |do_municipio| {
                estado.is_none_or(|estado| estado.codigo == do_municipio)
            })?;
        }
        [Tributo::Cbs, Tributo::IbsUf, Tributo::IbsMun]
            .into_iter()
            .map(|tributo| {
                let uf = estado.map(|estado| estado.codigo.as_str());
                let ente = Ente::do_tributo(tributo, uf, codigo.as_deref());
                let so_referencia = tributo != Tributo::Cbs && ente == Ente::default();
                let oficial = if so_referencia {
                    referencia_vigente(&base, tributo, data)
                } else {
                    aliquota_aplicavel(&base, tributo, data, ente)?
                };
                let origem = match oficial {
                    Some(valor) => Origem::Oficial { valor: texto_da_aliquota(&valor) },
                    None => complementos::aliquota_de_referencia(tributo, data)?.unwrap_or(Origem::Indefinida),
                };
                Ok(AliquotaVigente { tributo, origem })
            })
            .collect()
    }

    /// Indica se o local muda o valor calculado na data.
    pub fn local_muda_valor(&self, data: &str) -> Resultado<bool> {
        exigir_data(data)?;
        let base = self.base()?;
        let mut proprias = base.tabelas.aliquotas_padrao.vigentes(data);
        Ok(proprias.any(|linha| linha.uf.is_some() || linha.municipio.is_some()))
    }
}
