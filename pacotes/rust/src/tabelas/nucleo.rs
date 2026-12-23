use super::Vigente;
use super::leitura::{Cabecalho, Definicoes, LinhaDeTabela, Tabela};
use crate::decimal::Decimal;
use crate::erro::Resultado;
use crate::json::Json;

tabelas! {
    struct Nucleo;

    AliquotaAdRem {
        id: String = "id",
        tributo: String = "tributo",
        valor: Option<Decimal> = "valor",
    }
    em aliquotas_ad_rem = "aliquotasAdRem" por id;

    AliquotaAdValorem: vigente {
        id: String = "id",
        classificacao: Option<String> = "classificacao",
        tributo: String = "tributo",
        valor: Option<Decimal> = "valor",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em aliquotas_ad_valorem = "aliquotasAdValorem" por id;

    CodigoComAliquota: vigente {
        id: String = "id",
        codigo: String = "codigo",
        aliquota: String = "aliquota",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em aliquotas_ad_rem_produto = "aliquotasAdRemProduto" [codigo = "ncm"] por codigo,
        aliquotas_ad_valorem_produto = "aliquotasAdValoremProduto" [codigo = "ncm"] por codigo,
        aliquotas_ad_valorem_servico = "aliquotasAdValoremServico" [codigo = "nbs"] por codigo;

    AliquotaPadrao: vigente {
        referencia: String = "referencia",
        uf: Option<String> = "uf",
        municipio: Option<String> = "municipio",
        valor: Option<Decimal> = "valor",
        forma_aplicacao: Option<String> = "formaAplicacao",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em aliquotas_padrao = "aliquotasPadrao" por referencia;

    AliquotaReferencia: vigente {
        id: String = "id",
        tributo: String = "tributo",
        valor: Option<Decimal> = "valor",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em aliquotas_referencia = "aliquotasReferencia" por tributo;

    ClassificacaoTributaria: vigente {
        id: String = "id",
        codigo: String = "codigo",
        situacao: String = "situacao",
        tipo_aliquota: String = "tipoAliquota",
        nomenclatura: Option<String> = "nomenclatura",
        memoria_calculo: String = "memoriaCalculo",
        g_mono_padrao: bool = "gMonoPadrao",
        g_mono_reten: bool = "gMonoReten",
        g_mono_ret: bool = "gMonoRet",
        g_mono_dif: bool = "gMonoDif",
        tp_rbsn: String = "tpRBSN",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em classificacoes = "classificacoes" por codigo;

    NomenclaturaExcetuada: vigente {
        vinculo: String = "vinculo",
        codigo: String = "codigo",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em excecoes_ncm = "excecoesNcmAplicavel" [codigo = "ncm"] por vinculo,
        excecoes_nbs = "excecoesNbsAplicavel" [codigo = "nbs"] por vinculo,
        excecoes_ad_rem_produto = "excecoesAdRemProduto" [codigo = "ncm"] por vinculo,
        excecoes_ad_valorem_produto = "excecoesAdValoremProduto" [codigo = "ncm"] por vinculo,
        excecoes_ad_valorem_servico = "excecoesAdValoremServico" [codigo = "nbs"] por vinculo;

    Fundamentacao: vigente {
        classificacao: String = "classificacao",
        texto_curto: String = "textoCurto",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em fundamentacoes = "fundamentacoes" por classificacao;

    MunicipioIbge {
        codigo: String = "codigo",
        uf: String = "uf",
    }
    em municipios = "municipios" por codigo;

    CodigoDeNomenclatura: vigente {
        codigo: String = "codigo",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em nbs = "nbs" por codigo, ncm = "ncm" por codigo;

    NomenclaturaAplicavel: vigente {
        id: String = "id",
        classificacao: String = "classificacao",
        codigo: String = "codigo",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em nbs_aplicavel = "nbsAplicavel" [codigo = "nbs"] por classificacao,
        ncm_aplicavel = "ncmAplicavel" [codigo = "ncm"] por classificacao;

    PercentualReducao: vigente {
        classificacao: String = "classificacao",
        tributo: String = "tributo",
        valor: Decimal = "valor",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em percentuais_reducao = "percentuaisReducao" por classificacao;

    SituacaoTributaria: vigente {
        id: String = "id",
        cst: String = "cst",
        g_ibs_cbs: bool = "gIBSCBS",
        g_ibs_cbs_mono: bool = "gIBSCBSMono",
        g_red: bool = "gRed",
        g_dif: bool = "gDif",
        g_transf_cred: bool = "gTransfCred",
        g_cred_pres_ibs_zfm: bool = "gCredPresIBSZFM",
        g_ajuste_compet: bool = "gAjusteCompet",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em situacoes_tributarias = "situacoesTributarias" por id;

    TipoDfe: vigente {
        id: String = "id",
        tipo: String = "tipo",
        sigla: String = "sigla",
        permite_ncm_zero: bool = "permiteNcmZero",
        possui_tratamento: bool = "possuiTratamento",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em tipos_dfe = "tiposDfe" por tipo;

    ClassificacaoPorDfe: vigente {
        classificacao: String = "classificacao",
        tipo_dfe: String = "tipoDfe",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em tipos_dfe_classificacoes = "tiposDfeClassificacoes" por classificacao;

    Tratamento: vigente {
        id: String = "id",
        descricao: String = "descricao",
        aliquota: Option<String> = "aliquota",
        aliquota_efetiva: Option<String> = "aliquotaEfetiva",
        base_calculo: String = "baseCalculo",
        tributo_calculado: String = "tributoCalculado",
        tributo_devido: String = "tributoDevido",
        percentual_diferimento: Option<String> = "percentualDiferimento",
        valor_diferimento: Option<String> = "valorDiferimento",
        incompativel_com_suspensao: bool = "incompativelComSuspensao",
        exige_tributacao_regular: bool = "exigeTributacaoRegular",
        possui_percentual_reducao: bool = "possuiPercentualReducao",
        possui_ajuste: bool = "possuiAjuste",
        possui_monofasia: bool = "possuiMonofasia",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em tratamentos = "tratamentos" por id;

    TratamentoDaClassificacao: vigente {
        classificacao: String = "classificacao",
        tratamento: String = "tratamento",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em tratamentos_classificacoes = "tratamentosClassificacoes" por classificacao;

    TributoDaBase: vigente {
        id: String = "id",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em tributos = "tributos" por id;

    SituacaoDoTributo: vigente {
        situacao: String = "situacao",
        tributo: String = "tributo",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em tributos_situacoes = "tributosSituacoes" por tributo;

    UnidadeFederativa {
        codigo: String = "codigo",
        sigla: String = "sigla",
    }
    em ufs = "ufs" por sigla;

    RedutorDeCompra: vigente {
        valor: Decimal = "valor",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em redutores_compra_governamental = "redutoresCompraGovernamental";

    TransferenciaCbs: vigente {
        valor: Decimal = "valor",
        inicio: String = "inicio",
        fim: Option<String> = "fim",
    }
    em transferencias_cbs = "transferenciasCbs";
}
