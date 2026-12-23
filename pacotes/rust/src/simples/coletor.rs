use super::aliquotas::{Formato, converter};
use super::campos::informado;
use super::nomenclatura::Falha;
use super::operacao::Contexto;
use crate::Violacao;
use crate::decimal::Decimal;

pub(super) struct CampoNumerico {
    pub(super) campo: &'static str,
    pub(super) ausente: &'static str,
    pub(super) invalido: &'static str,
}

pub(super) const BASE_DE_CALCULO: CampoNumerico =
    CampoNumerico { campo: "baseCalculo", ausente: "VSN-001", invalido: "VSN-002" };
pub(super) const IMPOSTO_SELETIVO: CampoNumerico =
    CampoNumerico { campo: "valorImpostoSeletivo", ausente: "VSN-003", invalido: "VSN-003" };
pub(super) const ALIQUOTA_CBS: CampoNumerico =
    CampoNumerico { campo: "pCBSSN", ausente: "VSN-004", invalido: "VSN-005" };
pub(super) const ALIQUOTA_IBS: CampoNumerico =
    CampoNumerico { campo: "pIBSSN", ausente: "VSN-006", invalido: "VSN-007" };

#[derive(Clone, Copy, PartialEq)]
pub(super) enum EstadoDoItem {
    Calculado,
    NaoCalculado,
    InconsistenciaEntrada,
    NaoImplementado,
    FalhaTecnica,
}

impl EstadoDoItem {
    pub(super) const fn codigo(self) -> &'static str {
        match self {
            Self::Calculado => "CALCULADO",
            Self::NaoCalculado => "NAO_CALCULADO",
            Self::InconsistenciaEntrada => "INCONSISTENCIA_ENTRADA",
            Self::NaoImplementado => "NAO_IMPLEMENTADO",
            Self::FalhaTecnica => "FALHA_TECNICA",
        }
    }
}

pub(super) struct Coletor<'a> {
    pub(super) contexto: &'a Contexto<'a>,
    indice: usize,
    pub(super) estado: EstadoDoItem,
    pub(super) erros: Vec<Violacao>,
}

impl<'a> Coletor<'a> {
    pub(super) fn novo(contexto: &'a Contexto<'a>, indice: usize) -> Self {
        Self { contexto, indice, estado: EstadoDoItem::Calculado, erros: Vec::new() }
    }

    fn ponteiro(&self, campo: Option<&str>) -> String {
        match campo {
            Some(campo) => format!("#/itens/{}/{campo}", self.indice),
            None => format!("#/itens/{}", self.indice),
        }
    }

    fn incluir(&mut self, codigo: &str, ponteiro: &str, detalhe: &str) {
        self.erros.push(self.contexto.catalogo.erro(codigo, ponteiro, detalhe));
    }

    pub(super) fn no_ponteiro(&mut self, codigo: &str, ponteiro: &str, detalhe: &str) {
        if self.estado == EstadoDoItem::Calculado {
            self.estado = EstadoDoItem::InconsistenciaEntrada;
        }
        self.incluir(codigo, ponteiro, detalhe);
    }

    pub(super) fn erro(&mut self, codigo: &str, campo: &str, detalhe: &str) {
        let ponteiro = self.ponteiro(Some(campo));
        self.no_ponteiro(codigo, &ponteiro, detalhe);
    }

    pub(super) fn nao_implementado(&mut self, classificacao: &str) {
        self.estado = EstadoDoItem::NaoImplementado;
        let detalhe = format!(
            "A classificação tributária '{classificacao}' ainda não possui tratamento implementado no cálculo do \
             Simples Nacional na data '{}'. Essa funcionalidade está prevista no roadmap e será disponibilizada em \
             versão futura.",
            self.contexto.data
        );
        let ponteiro = self.ponteiro(Some("cClassTrib"));
        self.incluir("VSN-027", &ponteiro, &detalhe);
    }

    pub(super) fn falha_tecnica(&mut self) {
        self.estado = EstadoDoItem::FalhaTecnica;
        let ponteiro = self.ponteiro(None);
        self.incluir("VSN-999", &ponteiro, "Falha no cálculo do item");
    }

    pub(super) fn nomenclatura(&mut self, resultado: Result<(), Falha>) -> bool {
        let Err(falha) = resultado else { return true };
        let ponteiro = self.ponteiro(falha.campo);
        self.no_ponteiro(falha.codigo, &ponteiro, &falha.mensagem);
        false
    }

    fn converter(&mut self, texto: &str, campo: &CampoNumerico, formato: &Formato) -> Option<Decimal> {
        converter(texto, formato).map_err(|detalhe| self.erro(campo.invalido, campo.campo, &detalhe)).ok()
    }

    pub(super) fn valor(&mut self, texto: &Option<String>, campo: &CampoNumerico) -> Option<Decimal> {
        let Some(texto) = informado(texto) else {
            self.erro(campo.ausente, campo.campo, "O campo é obrigatório e não foi informado.");
            return None;
        };
        self.converter(texto, campo, &Formato::VALOR)
    }

    pub(super) fn seletivo_nao_admitido(&mut self, texto: &Option<String>) {
        let Some(texto) = informado(texto) else { return };
        let valor = self.converter(texto, &IMPOSTO_SELETIVO, &Formato::VALOR);
        if valor.is_some_and(|valor| !valor.eh_zero()) {
            let detalhe = format!(
                "O documento não tem Imposto Seletivo: o valor deve ser zero ou não ser informado, \
                 recebido: '{texto}'."
            );
            self.erro("VSN-035", IMPOSTO_SELETIVO.campo, &detalhe);
        }
    }

    pub(super) fn aliquota(&mut self, texto: &Option<String>, exigida: bool, campo: &CampoNumerico) -> Option<Decimal> {
        let Some(texto) = informado(texto) else {
            if exigida {
                let detalhe = "A alíquota é exigida para o cálculo do item e não foi informada.";
                self.erro(campo.ausente, campo.campo, detalhe);
            }
            return None;
        };
        self.converter(texto, campo, &Formato::ALIQUOTA)
    }
}
