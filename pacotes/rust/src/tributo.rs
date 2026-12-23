use crate::erro::{NULO_DO_JAVA, Resultado};
use crate::tabelas::Base;

/// Tributo calculado pelo motor; `Display` devolve a sigla.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Tributo {
    /// Imposto Seletivo (`IS`).
    Seletivo,
    /// Contribuição sobre Bens e Serviços (`CBS`).
    Cbs,
    /// Parcela estadual do IBS (`IBSUF`).
    IbsUf,
    /// Parcela municipal do IBS (`IBSMun`).
    IbsMun,
}

impl std::fmt::Display for Tributo {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.pad(self.sigla())
    }
}

impl Tributo {
    pub(crate) const fn id(self) -> &'static str {
        match self {
            Self::Seletivo => "1",
            Self::Cbs => "2",
            Self::IbsUf => "3",
            Self::IbsMun => "4",
        }
    }

    pub(crate) const fn sigla(self) -> &'static str {
        match self {
            Self::Seletivo => "IS",
            Self::Cbs => "CBS",
            Self::IbsUf => "IBSUF",
            Self::IbsMun => "IBSMun",
        }
    }

    pub(crate) const fn descricao(self) -> &'static str {
        match self {
            Self::Seletivo => "Imposto Seletivo",
            Self::Cbs | Self::IbsUf | Self::IbsMun => "CBS e IBS",
        }
    }
}

/// Tipo de alíquota de uma classificação; `Display` devolve o texto da base.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TipoAliquota {
    /// `Padrão`.
    Padrao,
    /// `Uniforme nacional (referência)`.
    ReferenciaNacional,
    /// `Uniforme setorial`.
    Setorial,
    /// `Fixa`.
    Fixa,
    /// `Sem alíquota`.
    SemAliquota,
    /// `Alíquotas Combinadas (Ad Valorem e Ad Rem)`.
    Combinadas,
}

impl std::fmt::Display for TipoAliquota {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.pad(self.texto())
    }
}

impl TipoAliquota {
    const fn texto(self) -> &'static str {
        match self {
            Self::Padrao => "Padrão",
            Self::ReferenciaNacional => "Uniforme nacional (referência)",
            Self::Setorial => "Uniforme setorial",
            Self::Fixa => "Fixa",
            Self::SemAliquota => "Sem alíquota",
            Self::Combinadas => "Alíquotas Combinadas (Ad Valorem e Ad Rem)",
        }
    }

    pub(crate) fn da_base(base: &Base, texto: &str) -> Resultado<Self> {
        [Self::Padrao, Self::ReferenciaNacional, Self::Setorial, Self::Fixa, Self::SemAliquota, Self::Combinadas]
            .into_iter()
            .find(|tipo| tipo.texto() == texto)
            .ok_or_else(|| base.recusa("TipoAliquotaDesconhecido", &[texto, NULO_DO_JAVA, NULO_DO_JAVA]))
    }
}

#[derive(Clone, Default)]
pub(crate) struct PorTributo<T> {
    pub(crate) cbs: T,
    pub(crate) ibs_uf: T,
    pub(crate) ibs_mun: T,
}

impl<T> PorTributo<T> {
    pub(crate) fn tentar_de<E>(mut calcular: impl FnMut(Tributo) -> Result<T, E>) -> Result<Self, E> {
        Ok(Self {
            cbs: calcular(Tributo::Cbs)?,
            ibs_uf: calcular(Tributo::IbsUf)?,
            ibs_mun: calcular(Tributo::IbsMun)?,
        })
    }

    pub(crate) fn todos(&self) -> [&T; 3] {
        [&self.cbs, &self.ibs_uf, &self.ibs_mun]
    }
}
