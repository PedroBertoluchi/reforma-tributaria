use super::sessao::Contexto;
use crate::decimal::Decimal;
use crate::erro::Resultado;
use crate::nomenclatura::Nomenclatura;
use crate::tabelas::{
    AliquotaAdRem, AliquotaAdValorem, Base, ClassificacaoTributaria, CodigoComAliquota, NomenclaturaExcetuada, Nucleo,
    Tabela, Vigente,
};
use crate::tributo::Tributo;

pub(super) trait AliquotaDaBase {
    fn tributo(&self) -> &str;
    fn valor(&self) -> Option<&Decimal>;
}

macro_rules! aliquota_da_base {
    ($($linha:ty),+) => {
        $(
            impl AliquotaDaBase for $linha {
                fn tributo(&self) -> &str {
                    &self.tributo
                }

                fn valor(&self) -> Option<&Decimal> {
                    self.valor.as_ref()
                }
            }
        )+
    };
}

aliquota_da_base!(AliquotaAdRem, AliquotaAdValorem);

pub(super) struct VinculoDeAliquota<A> {
    codigos: fn(&Nucleo) -> &Tabela<CodigoComAliquota>,
    aliquotas: fn(&Nucleo) -> &Tabela<A>,
    excecoes: fn(&Nucleo) -> &Tabela<NomenclaturaExcetuada>,
    nomenclatura: Nomenclatura,
}

pub(super) const AD_VALOREM: VinculoDeAliquota<AliquotaAdValorem> = VinculoDeAliquota {
    codigos: |tabelas| &tabelas.aliquotas_ad_valorem_produto,
    aliquotas: |tabelas| &tabelas.aliquotas_ad_valorem,
    excecoes: |tabelas| &tabelas.excecoes_ad_valorem_produto,
    nomenclatura: Nomenclatura::Ncm,
};

pub(super) const AD_REM: VinculoDeAliquota<AliquotaAdRem> = VinculoDeAliquota {
    codigos: |tabelas| &tabelas.aliquotas_ad_rem_produto,
    aliquotas: |tabelas| &tabelas.aliquotas_ad_rem,
    excecoes: |tabelas| &tabelas.excecoes_ad_rem_produto,
    nomenclatura: Nomenclatura::Ncm,
};

pub(super) const SERVICO: VinculoDeAliquota<AliquotaAdValorem> = VinculoDeAliquota {
    codigos: |tabelas| &tabelas.aliquotas_ad_valorem_servico,
    aliquotas: |tabelas| &tabelas.aliquotas_ad_valorem,
    excecoes: |tabelas| &tabelas.excecoes_ad_valorem_servico,
    nomenclatura: Nomenclatura::Nbs,
};

impl<A> VinculoDeAliquota<A> {
    fn excetua(&self, contexto: &Contexto, id_do_vinculo: &str, codigo: &str) -> bool {
        (self.excecoes)(&contexto.base.tabelas)
            .por(id_do_vinculo)
            .any(|excecao| codigo.starts_with(&excecao.codigo) && excecao.vigente(contexto.data))
    }
}

fn prefixos(codigo: &str) -> impl Iterator<Item = &str> {
    (1..=codigo.len()).rev().filter_map(move |tamanho| codigo.get(..tamanho))
}

fn vinculadas<'a, A: AliquotaDaBase + 'a>(
    contexto: &Contexto<'a>,
    vinculo: &VinculoDeAliquota<A>,
    codigo: &str,
    tributo: Tributo,
) -> impl Iterator<Item = &'a A> {
    let base = contexto.base;
    let existe = vinculo.nomenclatura.cadastro(base).por(codigo).next().is_some();
    prefixos(codigo).filter(move |_| existe).flat_map(move |prefixo| {
        let vigentes = (vinculo.codigos)(&base.tabelas).por(prefixo).filter(|linha| linha.vigente(contexto.data));
        vigentes.filter_map(move |linha| {
            let aliquota = (vinculo.aliquotas)(&base.tabelas).por(&linha.aliquota).next()?;
            (aliquota.tributo() == tributo.id()
                && !vinculo.excetua(contexto, &linha.id, codigo)
                && !vinculo.excetua(contexto, &linha.id, prefixo))
            .then_some(aliquota)
        })
    })
}

fn unica<'a, T>(base: &Base, mut achadas: impl Iterator<Item = &'a T>) -> Resultado<Option<&'a T>> {
    let primeira = achadas.next();
    if achadas.next().is_some() {
        let mensagem = "Consulta retornou múltiplos valores quando apenas um era esperado.";
        return Err(base.recusa_generica(mensagem));
    }
    Ok(primeira)
}

pub(super) fn aliquota_de_produto<'a, A: AliquotaDaBase + 'a>(
    contexto: &Contexto<'a>,
    vinculo: &VinculoDeAliquota<A>,
    codigo: &str,
    tributo: Tributo,
) -> Option<&'a A> {
    vinculadas(contexto, vinculo, codigo, tributo).next()
}

pub(super) fn aliquota_de_servico<'a>(
    contexto: &Contexto<'a>,
    nbs: &str,
    tributo: Tributo,
    classificacao: Option<&str>,
) -> Resultado<Option<&'a AliquotaAdValorem>> {
    let achadas = vinculadas(contexto, &SERVICO, nbs, tributo)
        .filter(|aliquota| classificacao.is_none_or(|id| aliquota.classificacao.as_deref() == Some(id)));
    unica(contexto.base, achadas)
}

pub(super) fn aliquota_por_classificacao(
    contexto: &Contexto,
    tributo: Tributo,
    classificacao: &ClassificacaoTributaria,
) -> Resultado<Option<Decimal>> {
    let achadas = contexto.base.tabelas.aliquotas_ad_valorem.todas().filter(|aliquota| {
        aliquota.tributo == tributo.id()
            && aliquota.classificacao.as_deref() == Some(classificacao.id.as_str())
            && aliquota.vigente(contexto.data)
    });
    Ok(unica(contexto.base, achadas)?.and_then(|aliquota| aliquota.valor.clone()))
}
