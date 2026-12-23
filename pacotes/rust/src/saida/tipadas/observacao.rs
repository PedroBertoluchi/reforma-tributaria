use super::{OperacaoRoc, TotalRoc, Tributos};
use crate::serializacao::estrutura_de_saida;

estrutura_de_saida! {
    /// Saída da observabilidade do regime geral.
    Observacao {
        /// Dados que valem para a operação inteira.
        oper "oper": Option<OperacaoRoc>,
        /// Resultado de cada item, em ordem de número.
        objetos "objetos": Vec<ObjetoObservado>,
        /// Soma dos itens calculados; `None` quando nenhum foi calculado.
        total "total": Option<TotalRoc>,
    }
}

estrutura_de_saida! {
    /// Item observado, com o estado e os erros.
    ObjetoObservado {
        /// Número do item no documento fiscal.
        n_obj "nObj": i64,
        /// `CALCULADO`, `CALCULO_SIMULADO` ou o tipo de problema, como `INCONSISTENCIA_ENTRADA`.
        estado_item "estadoItem": String,
        /// Tributos apurados; `None` quando o item não foi calculado.
        trib_calc "tribCalc": Option<Tributos>,
        /// Problemas que impediram o cálculo do item.
        erros "erros": Option<Vec<Violacao>>,
    }
}

estrutura_de_saida! {
    /// Violação apontada pelo motor.
    Violacao {
        /// URI que identifica a classe do erro.
        r#type "type": String,
        /// Resumo do erro.
        title "title": String,
        /// Código do erro no catálogo da calculadora.
        code "code": String,
        /// Caminho do dado de entrada que causou o erro, como `#/itens/0/cst`.
        pointer "pointer": String,
        /// Explicação do que aconteceu neste caso.
        detail "detail": String,
    }
}
