use crate::tabelas::{
    Base, ClassificacaoTributaria, CodigoDeNomenclatura, NomenclaturaAplicavel, NomenclaturaExcetuada, Tabela, Vigente,
};

const SIGLAS: [&str; 18] = [
    "NFe ABI",
    "NFe",
    "NFCe",
    "CTe",
    "CTe OS",
    "CT-e Simplificado",
    "BPe",
    "BPe TA",
    "BPe TM",
    "NF3e",
    "NFSe",
    "NFSe Via",
    "NFCom",
    "DERE",
    "DIR",
    "Duimp",
    "NFAg",
    "NFGas",
];

/// Nomenclatura de um código; `Display` devolve `ncm` ou `nbs`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Nomenclatura {
    /// Nomenclatura Comum do Mercosul, de mercadorias.
    Ncm,
    /// Nomenclatura Brasileira de Serviços.
    Nbs,
}

impl std::fmt::Display for Nomenclatura {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.pad(self.campo())
    }
}

impl Nomenclatura {
    pub(crate) const fn campo(self) -> &'static str {
        match self {
            Self::Ncm => "ncm",
            Self::Nbs => "nbs",
        }
    }

    pub(crate) const fn nome(self) -> &'static str {
        match self {
            Self::Ncm => "NCM",
            Self::Nbs => "NBS",
        }
    }

    pub(crate) fn aceitas(texto_da_base: &str) -> Option<&'static [Self]> {
        match texto_da_base {
            "NCM" => Some(&[Self::Ncm]),
            "NBS" => Some(&[Self::Nbs]),
            "NBS ou NCM" => Some(&[Self::Ncm, Self::Nbs]),
            "Não possui" => Some(&[]),
            _ => None,
        }
    }

    pub(crate) const fn tamanho(self) -> usize {
        match self {
            Self::Ncm => 8,
            Self::Nbs => 9,
        }
    }

    pub(crate) fn cadastro(self, base: &Base) -> &Tabela<CodigoDeNomenclatura> {
        match self {
            Self::Ncm => &base.tabelas.ncm,
            Self::Nbs => &base.tabelas.nbs,
        }
    }

    pub(crate) fn anexos(self, base: &Base) -> &Tabela<NomenclaturaAplicavel> {
        match self {
            Self::Ncm => &base.tabelas.ncm_aplicavel,
            Self::Nbs => &base.tabelas.nbs_aplicavel,
        }
    }

    pub(crate) fn excecoes(self, base: &Base) -> &Tabela<NomenclaturaExcetuada> {
        match self {
            Self::Ncm => &base.tabelas.excecoes_ncm,
            Self::Nbs => &base.tabelas.excecoes_nbs,
        }
    }
}

#[derive(Clone, Copy)]
pub(crate) struct Informada<'a> {
    pub(crate) ncm: Option<&'a str>,
    pub(crate) nbs: Option<&'a str>,
}

pub(crate) struct RegraDoDocumento<'a> {
    pub(crate) sigla: &'a str,
    pub(crate) exigem_nfe_ou_nfse: &'static [&'static str],
}

pub(crate) enum FalhaDeNomenclatura<'a> {
    Incompleta(Nomenclatura),
    NaoVinculada { nomenclatura: Nomenclatura, codigo: &'a str },
    Incompativel { nomenclatura: Nomenclatura, sigla: &'a str },
    Obrigatoria { sigla: &'a str },
}

type Veredito<'a> = Result<(), FalhaDeNomenclatura<'a>>;

#[derive(Clone, Copy, PartialEq)]
pub(crate) enum FamiliaDeDfe {
    Mercadoria,
    Servico,
    Outra,
}

impl FamiliaDeDfe {
    pub(crate) fn de(sigla_normalizada: &str) -> Self {
        match sigla_normalizada {
            "NFE" | "NFCE" => Self::Mercadoria,
            "NFSE" => Self::Servico,
            _ => Self::Outra,
        }
    }
}

#[derive(Default)]
struct Exigencia {
    ncm: bool,
    nbs: bool,
}

pub(crate) struct Vinculo<'a> {
    pub(crate) base: &'a Base,
    pub(crate) classificacao: &'a ClassificacaoTributaria,
    pub(crate) data: &'a str,
}

impl<'a> Vinculo<'a> {
    pub(crate) fn criticar<'c>(&self, nomenclatura: Nomenclatura, codigo: &'c str) -> Veredito<'c> {
        if !self.tem_anexo(nomenclatura) {
            return Ok(());
        }
        let vinculado = self.aplicavel(nomenclatura, codigo)
            && (!self.excetuado(nomenclatura, codigo) || self.livre_de_excecao(nomenclatura, codigo));
        if vinculado { Ok(()) } else { Err(FalhaDeNomenclatura::NaoVinculada { nomenclatura, codigo }) }
    }

    pub(crate) fn validar_aplicavel<'c>(&self, nomenclatura: Nomenclatura, codigo: &'c str) -> Veredito<'c> {
        if codigo.len() == nomenclatura.tamanho() {
            return self.criticar(nomenclatura, codigo);
        }
        if self.tem_anexo(nomenclatura) {
            return Err(FalhaDeNomenclatura::Incompleta(nomenclatura));
        }
        Ok(())
    }

    pub(crate) fn exigir<'c>(&self, nomenclatura: Nomenclatura, codigo: &'c str) -> Veredito<'c> {
        if codigo.len() != nomenclatura.tamanho() {
            return Err(FalhaDeNomenclatura::Incompleta(nomenclatura));
        }
        self.criticar(nomenclatura, codigo)
    }

    pub(crate) fn validar_no_documento<'i>(
        &self,
        documento: &RegraDoDocumento<'i>,
        informada: Informada<'i>,
    ) -> Veredito<'i> {
        let normalizada = normalizar_sigla(documento.sigla);
        let sigla = sigla_oficial(&normalizada).unwrap_or(documento.sigla);
        let familia = FamiliaDeDfe::de(&normalizada);
        let exigencia = self.exigencia(&normalizada, documento.exigem_nfe_ou_nfse);
        match (exigencia.ncm, exigencia.nbs) {
            (true, false) if informada.nbs.is_some() => incompativel(Nomenclatura::Nbs, sigla),
            (true, false) => self.exigir(Nomenclatura::Ncm, informada.ncm.unwrap_or("")),
            (false, true) if informada.ncm.is_some() => incompativel(Nomenclatura::Ncm, sigla),
            (false, true) => self.exigir(Nomenclatura::Nbs, informada.nbs.unwrap_or("")),
            (true, true) => self.exigir_uma_delas(informada, sigla),
            (false, false) => self.validar_dispensada(familia, informada, sigla),
        }
    }

    fn exigencia(&self, sigla_normalizada: &str, exigem_nfe_ou_nfse: &[&str]) -> Exigencia {
        if !self.admite_documento(sigla_normalizada) {
            return Exigencia::default();
        }
        let familia = FamiliaDeDfe::de(sigla_normalizada);
        if exigem_nfe_ou_nfse.contains(&self.classificacao.codigo.as_str()) {
            return Exigencia { ncm: familia == FamiliaDeDfe::Mercadoria, nbs: familia == FamiliaDeDfe::Servico };
        }
        match familia {
            FamiliaDeDfe::Servico => {
                Exigencia { ncm: self.tem_anexo(Nomenclatura::Ncm), nbs: self.tem_anexo(Nomenclatura::Nbs) }
            }
            FamiliaDeDfe::Mercadoria => Exigencia { ncm: self.tem_anexo(Nomenclatura::Ncm), nbs: false },
            FamiliaDeDfe::Outra => Exigencia::default(),
        }
    }

    fn exigir_uma_delas<'i>(&self, informada: Informada<'i>, sigla: &'i str) -> Veredito<'i> {
        match (informada.ncm, informada.nbs) {
            (Some(ncm), _) => self.exigir(Nomenclatura::Ncm, ncm),
            (None, Some(nbs)) => self.exigir(Nomenclatura::Nbs, nbs),
            (None, None) => Err(FalhaDeNomenclatura::Obrigatoria { sigla }),
        }
    }

    fn validar_dispensada<'i>(&self, familia: FamiliaDeDfe, informada: Informada<'i>, sigla: &'i str) -> Veredito<'i> {
        match (informada.ncm, informada.nbs) {
            (None, None) => Ok(()),
            (Some(_), _) if familia == FamiliaDeDfe::Servico => incompativel(Nomenclatura::Ncm, sigla),
            (_, Some(_)) if familia == FamiliaDeDfe::Mercadoria => incompativel(Nomenclatura::Nbs, sigla),
            _ if familia != FamiliaDeDfe::Outra => Ok(()),
            (Some(ncm), _) => self.validar_aplicavel(Nomenclatura::Ncm, ncm),
            (None, Some(nbs)) => self.validar_aplicavel(Nomenclatura::Nbs, nbs),
        }
    }

    fn admite_documento(&self, sigla_normalizada: &str) -> bool {
        self.base
            .tabelas
            .tipos_dfe_classificacoes
            .por(&self.classificacao.id)
            .filter(|vinculo| vinculo.vigente(self.data))
            .any(|vinculo| {
                self.base
                    .tabelas
                    .tipos_dfe
                    .todas()
                    .any(|tipo| tipo.id == vinculo.tipo_dfe && normalizar_sigla(&tipo.sigla) == sigla_normalizada)
            })
    }

    fn anexos(&self, nomenclatura: Nomenclatura) -> impl Iterator<Item = &'a NomenclaturaAplicavel> + use<'a> {
        nomenclatura.anexos(self.base).por(&self.classificacao.id)
    }

    fn tem_anexo(&self, nomenclatura: Nomenclatura) -> bool {
        self.anexos(nomenclatura).any(|anexo| anexo.vigente(self.data))
    }

    fn anexos_do_codigo(
        &self,
        nomenclatura: Nomenclatura,
        codigo: &str,
    ) -> impl Iterator<Item = &'a NomenclaturaAplicavel> {
        self.anexos(nomenclatura).filter(move |anexo| codigo.starts_with(&anexo.codigo))
    }

    fn aplicavel(&self, nomenclatura: Nomenclatura, codigo: &str) -> bool {
        self.anexos_do_codigo(nomenclatura, codigo).any(|anexo| anexo.vigente(self.data))
    }

    fn excetuado(&self, nomenclatura: Nomenclatura, codigo: &str) -> bool {
        self.anexos_do_codigo(nomenclatura, codigo).any(|anexo| {
            nomenclatura
                .excecoes(self.base)
                .por(&anexo.id)
                .any(|excecao| codigo.starts_with(&excecao.codigo) && excecao.vigente(self.data))
        })
    }

    fn livre_de_excecao(&self, nomenclatura: Nomenclatura, codigo: &str) -> bool {
        self.anexos_do_codigo(nomenclatura, codigo).filter(|anexo| anexo.vigente(self.data)).any(|anexo| {
            let mut excecoes = nomenclatura.excecoes(self.base).por(&anexo.id).peekable();
            excecoes.peek().is_none() || excecoes.any(|excecao| !excecao.vigente(self.data))
        })
    }
}

fn incompativel(nomenclatura: Nomenclatura, sigla: &str) -> Veredito<'_> {
    Err(FalhaDeNomenclatura::Incompativel { nomenclatura, sigla })
}

pub(crate) fn normalizar_sigla(sigla: &str) -> String {
    sigla
        .chars()
        .filter(|caractere| !caractere.is_whitespace() && *caractere != '-' && *caractere != '_')
        .collect::<String>()
        .to_uppercase()
}

fn sigla_oficial(normalizada: &str) -> Option<&'static str> {
    SIGLAS.into_iter().find(|sigla| normalizar_sigla(sigla) == normalizada)
}
