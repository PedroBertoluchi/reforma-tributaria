use super::{TipoInteiro, decimal_de, inteiro_de};
use crate::decimal::Decimal;
use crate::erro::{ErroDeCalculo, Resultado};
use crate::json::Json;

pub(crate) struct FalhaDeCampo {
    pub(crate) caminho: String,
    pub(crate) mensagem: String,
}

#[derive(Clone, Copy)]
pub(crate) struct Faixa {
    pub(crate) minimo: u64,
    pub(crate) maximo: Option<u64>,
}

impl Faixa {
    pub(crate) const MUNICIPIO: Self = Self { minimo: 0, maximo: Some(9_999_999) };
}

#[derive(Clone, Copy)]
pub(crate) struct Digitos {
    inteiros: i64,
    decimais: i64,
}

impl Digitos {
    pub(crate) const VALOR: Self = Self { inteiros: 13, decimais: 2 };
    pub(crate) const QUANTIDADE: Self = Self { inteiros: 11, decimais: 4 };
    pub(crate) const ALIQUOTA: Self = Self { inteiros: 3, decimais: 4 };
}

#[derive(Default)]
pub(crate) struct Leitura {
    pub(crate) falhas: Vec<FalhaDeCampo>,
}

impl Leitura {
    pub(crate) fn falha(&mut self, caminho: &str, mensagem: &str) {
        self.falhas.push(FalhaDeCampo { caminho: caminho.into(), mensagem: mensagem.into() });
    }

    pub(crate) fn concluir(self) -> Resultado<()> {
        if self.falhas.is_empty() {
            return Ok(());
        }
        let formatadas = self.falhas.iter().map(|falha| format!("[{}: {}] ", falha.caminho, falha.mensagem));
        Err(ErroDeCalculo::campos(formatadas.collect()))
    }

    pub(crate) fn obrigatorio<T>(&mut self, valor: &Option<T>, caminho: &str) {
        if valor.is_none() {
            self.falha(caminho, "não deve ser nulo");
        }
    }

    pub(crate) fn inteiro(
        &mut self,
        objeto: &Json,
        nome: &str,
        caminho: &str,
        faixa: Faixa,
        tipo: TipoInteiro,
    ) -> Resultado<Option<u64>> {
        let Some(lido) = inteiro_de(objeto, nome, tipo)? else { return Ok(None) };
        let natural = u64::try_from(lido).ok();
        if natural.is_none_or(|valor| valor < faixa.minimo) {
            self.falha(caminho, &format!("deve ser maior que ou igual à {}", faixa.minimo));
        } else if let Some(maximo) = faixa.maximo.filter(|maximo| natural.is_some_and(|valor| valor > *maximo)) {
            self.falha(caminho, &format!("deve ser menor que ou igual à {maximo}"));
        }
        Ok(Some(natural.unwrap_or(0)))
    }

    pub(crate) fn valor(
        &mut self,
        objeto: &Json,
        nome: &str,
        prefixo: &str,
        digitos: Option<Digitos>,
    ) -> Resultado<Option<Decimal>> {
        let lido = decimal_de(objeto, nome)?;
        if let Some(valor) = &lido {
            let caminho = format!("{prefixo}{nome}");
            if valor.eh_negativo() {
                self.falha(&caminho, "deve ser maior ou igual a 0");
            }
            if let Some(digitos) = digitos {
                self.conferir_digitos(&caminho, valor, digitos);
            }
        }
        Ok(lido)
    }

    pub(crate) fn conferir_digitos(&mut self, caminho: &str, valor: &Decimal, digitos: Digitos) {
        let Digitos { inteiros, decimais } = digitos;
        if valor.casas_inteiras() > inteiros || valor.escala() > decimais {
            let mensagem = format!("valor númerico fora do limite (<{inteiros} dígito>.<{decimais} dígitos> esperar)");
            self.falha(caminho, &mensagem);
        }
    }
}
