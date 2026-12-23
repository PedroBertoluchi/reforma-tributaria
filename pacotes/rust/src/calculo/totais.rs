use super::parcela::Parcela;
use crate::decimal::Decimal;
use crate::json::Json;
use crate::saida::{moeda, objeto};
use crate::tributo::PorTributo;

#[derive(Default, Clone)]
pub(super) struct ValoresMonofasicos {
    pub(super) ibs: Decimal,
    pub(super) cbs: Decimal,
}

impl ValoresMonofasicos {
    pub(super) fn mais(&self, outros: &Self) -> Self {
        Self { ibs: self.ibs.mais(&outros.ibs), cbs: self.cbs.mais(&outros.cbs) }
    }

    pub(super) fn menos(&self, outros: &Self) -> Self {
        Self { ibs: self.ibs.menos(&outros.ibs), cbs: self.cbs.menos(&outros.cbs) }
    }
}

#[derive(Default, Clone)]
pub(super) struct TotaisMonofasia {
    pub(super) padrao: ValoresMonofasicos,
    pub(super) retencao: ValoresMonofasicos,
    pub(super) retido: ValoresMonofasicos,
}

#[derive(Default, Clone)]
pub(super) struct Totais {
    base: Decimal,
    seletivo: Option<Decimal>,
    valor_ibs: Decimal,
    diferido: PorTributo<Decimal>,
    devido: PorTributo<Decimal>,
    pub(super) monofasia: TotaisMonofasia,
}

impl Totais {
    pub(super) fn somar_seletivo(&mut self, valor: &Decimal) {
        self.seletivo = Some(self.seletivo.clone().unwrap_or_default().mais(valor));
    }

    pub(super) fn somar_parcelas(&mut self, base: &Decimal, valor_ibs: &Decimal, parcelas: &PorTributo<Parcela>) {
        self.base = self.base.mais(base);
        self.valor_ibs = self.valor_ibs.mais(valor_ibs);
        let diferidos = [&mut self.diferido.cbs, &mut self.diferido.ibs_uf, &mut self.diferido.ibs_mun];
        let devidos = [&mut self.devido.cbs, &mut self.devido.ibs_uf, &mut self.devido.ibs_mun];
        for ((diferido, devido), parcela) in diferidos.into_iter().zip(devidos).zip(parcelas.todos()) {
            let diferimento = parcela.diferimento.as_ref().map(|diferimento| diferimento.valor.clone());
            *diferido = diferido.mais(&diferimento.unwrap_or_default());
            *devido = devido.mais(&parcela.devido);
        }
    }

    pub(super) fn json(&self) -> Json {
        let seletivo = self.seletivo.as_ref().map(|valor| objeto(vec![("vIS", Some(moeda(valor)))]));
        let ibscbs = objeto(vec![
            ("vBCIBSCBS", Some(moeda(&self.base))),
            ("gIBS", Some(self.ibs_json())),
            ("gCBS", Some(self.cbs_json())),
            ("gMono", Some(self.monofasia_json())),
        ]);
        objeto(vec![("ISTot", seletivo), ("IBSCBSTot", Some(ibscbs))])
    }

    fn ibs_json(&self) -> Json {
        let do_ente = |diferido: &Decimal, nome_valor: &str, devido: &Decimal| {
            objeto(vec![("vDif", Some(moeda(diferido))), ("vDevTrib", zerado()), (nome_valor, Some(moeda(devido)))])
        };
        objeto(vec![
            ("gIBSUF", Some(do_ente(&self.diferido.ibs_uf, "vIBSUF", &self.devido.ibs_uf))),
            ("gIBSMun", Some(do_ente(&self.diferido.ibs_mun, "vIBSMun", &self.devido.ibs_mun))),
            ("vIBS", Some(moeda(&self.valor_ibs))),
            ("vCredPres", zerado()),
            ("vCredPresCondSus", zerado()),
        ])
    }

    fn cbs_json(&self) -> Json {
        objeto(vec![
            ("vDif", Some(moeda(&self.diferido.cbs))),
            ("vDevTrib", zerado()),
            ("vCBS", Some(moeda(&self.devido.cbs))),
            ("vCredPres", zerado()),
            ("vCredPresCondSus", zerado()),
        ])
    }

    fn monofasia_json(&self) -> Json {
        let TotaisMonofasia { padrao, retencao, retido } = &self.monofasia;
        objeto(vec![
            ("vIBSMono", Some(moeda(&padrao.ibs))),
            ("vCBSMono", Some(moeda(&padrao.cbs))),
            ("vIBSMonoReten", Some(moeda(&retencao.ibs))),
            ("vCBSMonoReten", Some(moeda(&retencao.cbs))),
            ("vIBSMonoRet", Some(moeda(&retido.ibs))),
            ("vCBSMonoRet", Some(moeda(&retido.cbs))),
        ])
    }
}

fn zerado() -> Option<Json> {
    Some(moeda(&Decimal::default()))
}
