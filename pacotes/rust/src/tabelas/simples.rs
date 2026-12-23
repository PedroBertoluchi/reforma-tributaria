use super::Vigente;
use super::leitura::{Cabecalho, Definicoes, LinhaDeTabela, Tabela};
use crate::decimal::Decimal;
use crate::erro::Resultado;
use crate::json::Json;

tabelas! {
    struct TabelasDoSimples;

    AtividadeDoSimples: vigente {
        id: String = "id",
        cativsn: String = "cativsn",
        anexo_sem_fator_r: Option<String> = "anexoSemFatorR",
        anexo_com_fator_r: Option<String> = "anexoComFatorR",
        in_nao_tributavel: bool = "inNaoTributavel",
        in_iss_no_simples: bool = "inIssNoSimples",
        in_admite_beneficio_municipal: bool = "inAdmiteBeneficioMunicipal",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em atividades = "atividades";

    EnquadramentoDeRegime: vigente {
        vocabulario_regime: String = "vocabularioRegime",
        crt: Option<i32> = "crt",
        tp_regime: Option<i32> = "tpregimeibscbs",
        op_simp_nac: Option<i32> = "opsimpnac",
        reg_ap_ibs_cbs: Option<i32> = "regapibscbssn",
        rasn_id: String = "rasnId",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em enquadramentos_regime = "enquadramentosRegime";

    RegimeDeApuracao: vigente {
        id: String = "id",
        cd: String = "cd",
        in_calcula_tributos: bool = "inCalculaTributos",
        in_gera_ibs: Option<bool> = "inGeraIbs",
        destino_devido: Option<String> = "destinoDevido",
        destino_pendente_suspenso: Option<String> = "destinoPendenteSuspenso",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em regimes_apuracao = "regimesApuracao";

    SituacaoDoIss: vigente {
        id: i64 = "id",
        campo: String = "campo",
        valor: i32 = "valor",
        regra: String = "regra",
        tipo_aliquota: String = "tipoAliquota",
        ordem: i64 = "ordem",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em situacoes_iss_par_aliquota = "situacoesIssParAliquota";

    AtividadeDoDocumento: vigente {
        atsn_id: String = "atsnId",
        tpdf_id: String = "tpdfId",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em tipos_dfe_atividades = "tiposDfeAtividades";

    DocumentoDoCalculo: vigente {
        tpdf_id: String = "tpdfId",
        vocabulario_regime: String = "vocabularioRegime",
        casas_aliquota_calculo: Option<i64> = "casasAliquotaCalculo",
        maximo_itens: Option<usize> = "maximoItens",
        in_admite_is: bool = "inAdmiteIs",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em tipos_dfe_calculo = "tiposDfeCalculo";

    TipoDeReceita: vigente {
        cd: String = "cd",
        descricao: String = "descricao",
        in_compoe_receita: bool = "inCompoeReceita",
        in_is_compoe_receita: bool = "inIsCompoeReceita",
        fator_receita: Decimal = "fatorReceita",
        in_pendente_suspenso: bool = "inPendenteSuspenso",
        in_exige_aliquota: bool = "inExigeAliquota",
        in_vedado_nao_tributavel: bool = "inVedadoNaoTributavel",
        vocabulario_regime: Option<String> = "vocabularioRegime",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em tipos_receita_bruta = "tiposReceitaBruta";

    TransicaoDaCompra: vigente {
        fator: Decimal = "fator",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em transicoes_aliquota_compra_gov = "transicoesAliquotaCompraGov";
}

impl RegimeDeApuracao {
    pub(crate) fn gera_ibs(&self) -> bool {
        self.in_gera_ibs == Some(true)
    }
}
