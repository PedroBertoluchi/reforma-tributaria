use super::Violacao;
use crate::serializacao::estrutura_de_saida;

estrutura_de_saida! {
    /// Saída do Simples Nacional.
    SimplesNacional {
        /// Dados da operação considerados no cálculo.
        oper "oper": OperacaoSimplesCalculada,
        /// Anexos e alíquotas escolhidos pelo motor; `None` no modo assistido e quando o regime não calcula
        /// tributos.
        resolucao_aliquotas "resolucaoAliquotas": Option<ResolucaoAliquotas>,
        /// Resultado de cada item, em ordem de número.
        objetos "objetos": Vec<ObjetoSimples>,
        /// Soma dos itens; `None` quando nenhum item tem receita apurada.
        total "total": Option<TotalSimples>,
    }
}

estrutura_de_saida! {
    /// Dados da operação do Simples Nacional.
    OperacaoSimplesCalculada {
        /// Data do fato gerador.
        data "data": Option<String>,
        /// Código do tipo de documento fiscal.
        tp_doc "tpDoc": Option<String>,
        /// Código de Regime Tributário do emitente.
        crt "CRT": Option<String>,
        /// Forma de apuração do IBS e da CBS informada.
        tp_regime_ibs_cbs "tpRegimeIBSCBS": Option<String>,
        /// Situação do emitente perante o Simples Nacional na NFS-e.
        op_simp_nac "opSimpNac": Option<String>,
        /// Regime de apuração do IBS e da CBS no Simples Nacional informado na NFS-e.
        reg_ap_ibs_cbs_sn "regApIBSCBSSN": Option<String>,
        /// Regime de apuração dos tributos informado na NFS-e.
        reg_ap_trib_sn "regApTribSN": Option<String>,
        /// Tipo do ente governamental comprador.
        tp_ente_gov "tpEnteGov": Option<String>,
        /// Regime que o motor deduziu dos códigos informados.
        regime_apuracao "regimeApuracao": Option<String>,
    }
}

estrutura_de_saida! {
    /// Como as alíquotas foram resolvidas no modo não assistido.
    ResolucaoAliquotas {
        /// `true` quando o fator "r" é de 28% ou mais; `None` quando não informado.
        fator_r "fatorR" nulo: Option<bool>,
        /// `true` quando há impedimento por sublimite de receita.
        ind_sublimite "indSublimite": bool,
        /// Anexo e alíquotas escolhidos para cada item.
        itens "itens": Vec<ResolucaoItem>,
        /// Ressalvas sobre a resolução como um todo.
        avisos "avisos": Vec<String>,
    }
}

estrutura_de_saida! {
    /// Resolução das alíquotas de um item.
    ResolucaoItem {
        /// Número do item no documento fiscal.
        numero "numero" nulo: Option<i64>,
        /// Código da atividade no Simples Nacional, com zero à esquerda.
        c_ativ_sn "cAtivSN" nulo: Option<String>,
        /// Anexo do Simples Nacional usado, de I a V.
        anexo_aplicado "anexoAplicado" nulo: Option<String>,
        /// `SEM_ALIQUOTA`, `PAR_UNICO`, `SEM_REDISTRIBUICAO` ou `COM_REDISTRIBUICAO`.
        tipo_aliquota "tipoAliquota" nulo: Option<String>,
        /// Regra que levou à escolha das alíquotas.
        regra_aliquota "regraAliquota" nulo: Option<String>,
        /// Alíquota de IBS com precisão integral, antes da compra governamental e do arredondamento.
        p_ibs_sn "pIBSSN" nulo: Option<String>,
        /// Alíquota de CBS com precisão integral, antes da compra governamental e do arredondamento.
        p_cbs_sn "pCBSSN" nulo: Option<String>,
        /// Desfecho da resolução.
        motivo "motivo": String,
        /// Ressalvas sobre este item.
        avisos "avisos": Vec<String>,
    }
}

estrutura_de_saida! {
    /// Item calculado do Simples Nacional.
    ObjetoSimples {
        /// Número do item no documento fiscal.
        n_obj "nObj": i64,
        /// `CALCULADO`, `NAO_CALCULADO` ou o tipo de problema, como `INCONSISTENCIA_ENTRADA`.
        estado_item "estadoItem": String,
        /// Por que o item ficou sem cálculo; presente em `NAO_CALCULADO`.
        motivo_estado "motivoEstado": Option<MotivoEstado>,
        /// Receita e tributos do item.
        trib_calc "tribCalc": Option<TributosSimples>,
        /// Problemas que impediram o cálculo do item.
        erros "erros": Option<Vec<Violacao>>,
    }
}

estrutura_de_saida! {
    /// Motivo do estado do item.
    MotivoEstado {
        /// Identificador do motivo.
        codigo "codigo": String,
        /// Explicação do motivo.
        descricao "descricao": String,
    }
}

estrutura_de_saida! {
    /// Tributos do item do Simples Nacional.
    TributosSimples {
        /// Receita bruta do item; zero quando o tipo de receita é 0.
        v_rbsn_item "vRBSNitem": String,
        /// Código do tipo de receita bruta.
        tp_rbsn "tpRBSN": i64,
        /// Significado do código do tipo de receita.
        tp_rbsn_descricao "tpRBSNDescricao": String,
        /// Parte da receita sobre a qual IBS e CBS são calculados.
        v_bc "vBC": Option<String>,
        /// Alíquota efetiva de IBS aplicada, em percentual, já com o redutor de compra governamental.
        p_ibs_sn "pIBSSN": Option<String>,
        /// IBS devido.
        v_ibs_sn "vIBSSN": Option<String>,
        /// IBS pendente ou suspenso.
        v_ibs_pend_susp "vIBSPendSusp": Option<String>,
        /// Alíquota efetiva de CBS aplicada, em percentual, já com o redutor de compra governamental.
        p_cbs_sn "pCBSSN": Option<String>,
        /// CBS devida.
        v_cbs_sn "vCBSSN": Option<String>,
        /// CBS pendente ou suspensa.
        v_cbs_pend_susp "vCBSPendSusp": Option<String>,
        /// Imposto Seletivo repassado da entrada.
        is "IS": Option<SeletivoSimples>,
        /// Soma do IBS, da CBS e do Imposto Seletivo devidos.
        total_item "totalItem": Option<String>,
        /// Demonstração, por extenso, do cálculo.
        memoria_calculo "memoriaCalculo": Option<MemoriaSimples>,
    }
}

estrutura_de_saida! {
    /// Imposto Seletivo informado no item.
    SeletivoSimples {
        /// Montante do Imposto Seletivo recebido na entrada.
        valor "valor": String,
    }
}

estrutura_de_saida! {
    /// Memória de cálculo do Simples Nacional.
    MemoriaSimples {
        /// Texto da contribuição federal.
        cbs "cbs": String,
        /// Texto do IBS; `None` quando o item não o gera.
        ibs "ibs": Option<String>,
    }
}

estrutura_de_saida! {
    /// Totais do Simples Nacional.
    TotalSimples {
        /// Soma da receita bruta de todos os itens, calculados ou não.
        v_rbsn_tot "vRBSNtot": String,
        /// Soma das bases dos itens calculados.
        v_bc "vBC": Option<String>,
        /// IBS devido; `None` quando nenhum item gera IBS.
        v_ibs_sn_tot "vIBSSNtot": Option<String>,
        /// IBS pendente ou suspenso; `None` quando nenhum item gera IBS.
        v_ibs_sn_tot_pend_susp "vIBSSNtotPendSusp": Option<String>,
        /// CBS devida; `None` quando nenhum item foi calculado.
        v_cbs_sn_tot "vCBSSNtot": Option<String>,
        /// CBS pendente ou suspensa; `None` quando nenhum item foi calculado.
        v_cbs_sn_tot_pend_susp "vCBSSNtotPendSusp": Option<String>,
        /// Imposto Seletivo; `None` quando nenhum item calculado o informa.
        total_is "totalIs": Option<String>,
        /// Soma do IBS, da CBS e do Imposto Seletivo devidos.
        total_tributos "totalTributos": Option<String>,
    }
}
