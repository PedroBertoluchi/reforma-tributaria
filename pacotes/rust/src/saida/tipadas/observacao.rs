use super::{OperacaoRoc, TotalRoc, Tributos};
use crate::modelo::estrutura;

estrutura! {
    /// Saída da observabilidade do regime geral.
    Observacao {
        oper "oper": Option<OperacaoRoc>,
        objetos "objetos": Vec<ObjetoObservado>,
        total "total": Option<TotalRoc>,
    }
}

estrutura! {
    /// Item observado, com o estado e os erros.
    ObjetoObservado {
        n_obj "nObj": i64,
        estado_item "estadoItem": String,
        trib_calc "tribCalc": Option<Tributos>,
        erros "erros": Option<Vec<Violacao>>,
    }
}

estrutura! {
    /// Violação apontada pelo motor.
    Violacao {
        r#type "type": String,
        title "title": String,
        code "code": String,
        pointer "pointer": String,
        detail "detail": String,
    }
}
