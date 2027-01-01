use super::INICIO_DA_REDISTRIBUICAO_DA_COMPRA;
use super::arredondamento::{de_percentual, em_centavos, sem_negativo};
use super::parcela::{AliquotaValor, Parcela, Reducao};
use super::sessao::Contexto;
use crate::decimal::Decimal;
use crate::erro::{ErroDeCalculo, Resultado};
use crate::localidade::UNIAO;
use crate::tabelas::Vigente;
use crate::tributo::PorTributo;

const ESTADO: u8 = 2;
const DISTRITO_FEDERAL: u8 = 3;

pub(super) fn compra_efetiva(
    contexto: &Contexto,
    parcelas: &PorTributo<Parcela>,
    base: &Decimal,
) -> Resultado<Option<PorTributo<AliquotaValor>>> {
    let [Some(cbs), Some(ibs_uf), Some(ibs_mun)] = parcelas.todos().map(|parcela| parcela.compra.as_ref()) else {
        return Ok(None);
    };
    let Some(ente) = contexto.ente else { return Ok(None) };
    if contexto.data < INICIO_DA_REDISTRIBUICAO_DA_COMPRA {
        return Ok(Some(PorTributo { cbs: cbs.clone(), ibs_uf: ibs_uf.clone(), ibs_mun: ibs_mun.clone() }));
    }
    let transferencia = transferencia_de_cbs(contexto)?;
    let soma = cbs.aliquota.mais(&ibs_uf.aliquota).mais(&ibs_mun.aliquota);
    let sobre_a_base =
        |aliquota: Decimal| AliquotaValor { valor: em_centavos(&base.vezes(&de_percentual(&aliquota))), aliquota };
    let zero = Decimal::default;
    if ente == UNIAO {
        let efetiva =
            PorTributo { cbs: sobre_a_base(soma), ibs_uf: sobre_a_base(zero()), ibs_mun: sobre_a_base(zero()) };
        return Ok(Some(efetiva));
    }
    let transferida = cbs.aliquota.vezes(&de_percentual(&transferencia));
    let da_uniao = cbs.aliquota.menos(&transferida).com_escala(4);
    let recebida = soma.menos(&da_uniao);
    let (do_estado, do_municipio) = match ente {
        ESTADO | DISTRITO_FEDERAL => (recebida, zero()),
        _ => (zero(), recebida),
    };
    Ok(Some(PorTributo {
        cbs: sobre_a_base(da_uniao),
        ibs_uf: sobre_a_base(do_estado),
        ibs_mun: sobre_a_base(do_municipio),
    }))
}

fn transferencia_de_cbs(contexto: &Contexto) -> Resultado<Decimal> {
    contexto
        .base
        .tabelas
        .transferencias_cbs
        .todas()
        .find(|transferencia| transferencia.vigente(contexto.data))
        .map(|transferencia| transferencia.valor.clone())
        .ok_or_else(|| {
            ErroDeCalculo::interno("Percentual de transferência de CBS para ente federativo não encontrada.")
        })
}

pub(super) fn aplicar_compra(parcelas: &mut PorTributo<Parcela>, efetiva: &PorTributo<AliquotaValor>, base: &Decimal) {
    aplicar_na_parcela(&mut parcelas.cbs, &efetiva.cbs, base);
    aplicar_na_parcela(&mut parcelas.ibs_uf, &efetiva.ibs_uf, base);
    aplicar_na_parcela(&mut parcelas.ibs_mun, &efetiva.ibs_mun, base);
}

fn aplicar_na_parcela(parcela: &mut Parcela, efetiva: &AliquotaValor, base: &Decimal) {
    let reducao =
        parcela.reducao.get_or_insert_with(|| Reducao { percentual: Decimal::default(), efetiva: Decimal::default() });
    if let Some(regular) = &mut parcela.regular {
        *reducao = Reducao { percentual: Decimal::default(), efetiva: Decimal::default() };
        parcela.devido = Decimal::default();
        *regular = efetiva.clone();
        return;
    }
    reducao.efetiva = efetiva.aliquota.clone();
    let Some(diferimento) = &mut parcela.diferimento else {
        parcela.devido = efetiva.valor.clone();
        return;
    };
    let cheio = base.vezes(&de_percentual(&efetiva.aliquota));
    diferimento.valor = em_centavos(&cheio.vezes(&de_percentual(&diferimento.percentual)));
    parcela.devido = sem_negativo(em_centavos(&cheio).menos(&diferimento.valor));
}
