use std::cmp::Ordering;

const DIGITOS_MAXIMOS: usize = 200;
const ESCALA_MAXIMA: i64 = 200;
const PRECISAO: usize = 34;
const CASAS_MAXIMAS: i64 = 2 * ESCALA_MAXIMA;

/// Número decimal exato, sem ponto flutuante; arredonda por `HALF_EVEN`.
#[derive(Debug, Clone, Default)]
pub struct Decimal {
    negativo: bool,
    digitos: Vec<u8>,
    escala: i64,
}

struct Alinhados {
    deste: Vec<u8>,
    do_outro: Vec<u8>,
    escala: i64,
}

struct Quociente {
    digitos: Vec<u8>,
    resto: Vec<u8>,
}

fn aparar(mut digitos: Vec<u8>) -> Vec<u8> {
    while digitos.last() == Some(&0) {
        digitos.pop();
    }
    digitos
}

fn comparar(primeiro: &[u8], segundo: &[u8]) -> Ordering {
    primeiro.len().cmp(&segundo.len()).then_with(|| primeiro.iter().rev().cmp(segundo.iter().rev()))
}

fn somar(primeiro: &[u8], segundo: &[u8]) -> Vec<u8> {
    let tamanho = primeiro.len().max(segundo.len());
    let algarismo = |numero: &[u8], posicao: usize| numero.get(posicao).copied().unwrap_or(0);
    let mut soma = Vec::with_capacity(tamanho.saturating_add(1));
    let mut vai = 0_u8;
    for i in 0..tamanho {
        let coluna = algarismo(primeiro, i).saturating_add(algarismo(segundo, i)).saturating_add(vai);
        soma.push(coluna % 10);
        vai = coluna / 10;
    }
    soma.push(vai);
    aparar(soma)
}

fn tirar(maior: &[u8], menor: &[u8]) -> Vec<u8> {
    let mut diferenca = Vec::with_capacity(maior.len());
    let mut emprestimo = 0_u8;
    for (i, &de_cima) in maior.iter().enumerate() {
        let de_baixo = menor.get(i).copied().unwrap_or(0).saturating_add(emprestimo);
        emprestimo = u8::from(de_cima < de_baixo);
        diferenca.push(de_cima.saturating_add(emprestimo.saturating_mul(10)).saturating_sub(de_baixo));
    }
    aparar(diferenca)
}

fn quantas(casas: i64) -> usize {
    usize::try_from(casas.max(0)).unwrap_or(usize::MAX)
}

fn deslocar(digitos: &[u8], casas: i64) -> Vec<u8> {
    if digitos.is_empty() {
        return Vec::new();
    }
    let mut deslocados = vec![0; quantas(casas)];
    deslocados.extend_from_slice(digitos);
    deslocados
}

impl Decimal {
    /// Cria um inteiro.
    pub fn inteiro(valor: u64) -> Self {
        let mut digitos = Vec::new();
        let mut resto = valor;
        while resto > 0 {
            digitos.push(u8::try_from(resto % 10).unwrap_or(0));
            resto /= 10;
        }
        Self { negativo: false, digitos, escala: 0 }
    }

    /// O número 1.
    pub fn um() -> Self {
        Self::inteiro(1)
    }

    /// Lê um texto como `-12.50` ou `1E+3`; devolve `None` se for inválido ou grande demais.
    pub fn ler(texto: &str) -> Option<Self> {
        let (negativo, resto) = match texto.strip_prefix('-') {
            Some(modulo) => (true, modulo),
            None => (false, texto.strip_prefix('+').unwrap_or(texto)),
        };
        let (mantissa, expoente) = match resto.split_once(['e', 'E']) {
            Some((mantissa, expoente)) => {
                let no_limite = |lido: &i64| lido.unsigned_abs() <= ESCALA_MAXIMA.unsigned_abs();
                (mantissa, expoente.parse::<i64>().ok().filter(no_limite)?)
            }
            None => (resto, 0),
        };
        let (antes, depois) = mantissa.split_once('.').unwrap_or((mantissa, ""));
        let total = antes.len().saturating_add(depois.len());
        if total == 0 || total > DIGITOS_MAXIMOS || !antes.chars().chain(depois.chars()).all(|c| c.is_ascii_digit()) {
            return None;
        }
        let digitos = aparar(antes.bytes().chain(depois.bytes()).rev().map(|b| b.saturating_sub(b'0')).collect());
        let escala = i64::try_from(depois.len()).ok()?.saturating_sub(expoente);
        Some(Self { negativo: negativo && !digitos.is_empty(), digitos, escala })
    }

    /// Quantidade de casas decimais; negativa quando o último algarismo guardado está à esquerda da
    /// vírgula, como em `1E+3`.
    pub fn escala(&self) -> i64 {
        self.escala
    }

    pub(crate) fn casas_inteiras(&self) -> i64 {
        i64::try_from(self.digitos.len().max(1)).unwrap_or(0).saturating_sub(self.escala)
    }

    /// Indica se é zero.
    pub fn eh_zero(&self) -> bool {
        self.digitos.is_empty()
    }

    /// Indica se é negativo.
    pub fn eh_negativo(&self) -> bool {
        self.negativo
    }

    fn alinhar(&self, outro: &Self) -> Alinhados {
        let escala = self.escala.max(outro.escala);
        Alinhados {
            deste: deslocar(&self.digitos, escala.saturating_sub(self.escala)),
            do_outro: deslocar(&outro.digitos, escala.saturating_sub(outro.escala)),
            escala,
        }
    }

    /// Soma exata.
    pub fn mais(&self, outro: &Self) -> Self {
        let Alinhados { deste, do_outro, escala } = self.alinhar(outro);
        let (negativo, digitos) = if self.negativo == outro.negativo {
            (self.negativo, somar(&deste, &do_outro))
        } else if comparar(&deste, &do_outro) == Ordering::Less {
            (outro.negativo, tirar(&do_outro, &deste))
        } else {
            (self.negativo, tirar(&deste, &do_outro))
        };
        Self { negativo: negativo && !digitos.is_empty(), digitos, escala }
    }

    /// Subtração exata.
    pub fn menos(&self, outro: &Self) -> Self {
        let mut oposto = outro.clone();
        oposto.negativo = !oposto.negativo && !oposto.digitos.is_empty();
        self.mais(&oposto)
    }

    /// Multiplicação exata.
    pub fn vezes(&self, outro: &Self) -> Self {
        let mut acumulado = vec![0_u32; self.digitos.len().saturating_add(outro.digitos.len()).saturating_add(1)];
        for (i, &deste) in self.digitos.iter().enumerate() {
            for (casa, &do_outro) in acumulado.iter_mut().skip(i).zip(outro.digitos.iter()) {
                *casa = casa.saturating_add(u32::from(deste).saturating_mul(u32::from(do_outro)));
            }
        }
        let mut vai = 0_u32;
        let digitos = aparar(
            acumulado
                .into_iter()
                .map(|parcial| {
                    let coluna = parcial.saturating_add(vai);
                    vai = coluna / 10;
                    u8::try_from(coluna % 10).unwrap_or(0)
                })
                .collect(),
        );
        Self {
            negativo: self.negativo != outro.negativo && !digitos.is_empty(),
            digitos,
            escala: self.escala.saturating_add(outro.escala),
        }
    }

    /// Desloca a vírgula `casas` posições para a esquerda (divide por 10 elevado a `casas`).
    pub(crate) fn mover(&self, casas: i64) -> Self {
        let mut movido = self.clone();
        movido.escala = movido.escala.saturating_add(casas);
        movido
    }

    /// Divide com 34 algarismos de precisão; `None` na divisão por zero.
    pub fn dividir(&self, outro: &Self) -> Option<Self> {
        if outro.eh_zero() {
            return None;
        }
        if self.eh_zero() {
            return Some(Self::default());
        }
        let extra = outro.digitos.len().saturating_add(PRECISAO).saturating_add(2).saturating_sub(self.digitos.len());
        let extra = i64::try_from(extra).ok()?;
        let Quociente { digitos: mut quociente, resto } =
            divisao_longa(&deslocar(&self.digitos, extra), &outro.digitos);
        let mut escala = self.escala.saturating_sub(outro.escala).saturating_add(extra);
        let sobra = quociente.len().saturating_sub(PRECISAO);
        if sobra > 0 {
            if !resto.is_empty() {
                quociente.insert(0, 1);
                escala = escala.saturating_add(1);
            }
            let casas = sobra.saturating_add(usize::from(!resto.is_empty()));
            escala = escala.saturating_sub(i64::try_from(casas).ok()?);
            quociente = arredondar(&quociente, casas);
        }
        let negativo = self.negativo != outro.negativo && !quociente.is_empty();
        Some(Self { negativo, digitos: quociente, escala }.enxuto())
    }

    /// Remove os zeros à direita.
    pub fn enxuto(&self) -> Self {
        let zeros = self.digitos.iter().take_while(|&&digito| digito == 0).count();
        let digitos: Vec<u8> = self.digitos.iter().skip(zeros).copied().collect();
        let escala = if digitos.is_empty() { 0 } else { self.escala.saturating_sub(i64::try_from(zeros).unwrap_or(0)) };
        Self { negativo: self.negativo, digitos, escala }
    }

    /// Ajusta a quantidade de casas decimais.
    pub(crate) fn com_escala(&self, escala: i64) -> Self {
        let digitos = if escala >= self.escala {
            deslocar(&self.digitos, escala.saturating_sub(self.escala))
        } else {
            arredondar(&self.digitos, quantas(self.escala.saturating_sub(escala)))
        };
        Self { negativo: self.negativo && !digitos.is_empty(), digitos, escala }
    }

    /// Texto sem notação científica, com ponto decimal.
    pub fn texto(&self) -> String {
        let escala = quantas(self.escala);
        let cheio =
            if self.escala < 0 { deslocar(&self.digitos, self.escala.saturating_neg()) } else { self.digitos.clone() };
        let total = cheio.len().max(escala.saturating_add(1));
        let mut texto = String::from(if self.negativo { "-" } else { "" });
        for i in (0..total).rev() {
            texto.push(char::from(b'0'.saturating_add(cheio.get(i).copied().unwrap_or(0))));
            if i == escala && i > 0 {
                texto.push('.');
            }
        }
        texto
    }

    /// Texto no formato brasileiro, como `1.234,50`: arredonda para até `maximo` casas e completa até
    /// `minimo`.
    ///
    /// Acima de 400, o maior número de casas que [`Decimal::ler`] produz, os dois limites valem 400.
    pub fn brasileiro(&self, minimo: i64, maximo: i64) -> String {
        let (minimo, maximo) = (minimo.min(CASAS_MAXIMAS), maximo.min(CASAS_MAXIMAS));
        let mut ajustado = self.com_escala(maximo).enxuto();
        if ajustado.escala < minimo {
            ajustado = ajustado.com_escala(minimo);
        }
        let texto = ajustado.texto();
        let (sinal, sem_sinal) = match texto.strip_prefix('-') {
            Some(modulo) => ("-", modulo),
            None => ("", texto.as_str()),
        };
        let (inteiro, fracao) = sem_sinal.split_once('.').unwrap_or((sem_sinal, ""));
        let mut agrupado = String::new();
        for (i, algarismo) in inteiro.chars().enumerate() {
            if i > 0 && inteiro.len().saturating_sub(i) % 3 == 0 {
                agrupado.push('.');
            }
            agrupado.push(algarismo);
        }
        let virgula = if fracao.is_empty() { "" } else { "," };
        format!("{sinal}{agrupado}{virgula}{fracao}")
    }
}

fn divisao_longa(dividendo: &[u8], divisor: &[u8]) -> Quociente {
    let mut resto: Vec<u8> = Vec::new();
    let mut quociente = Vec::with_capacity(dividendo.len());
    for &digito in dividendo.iter().rev() {
        resto.insert(0, digito);
        resto = aparar(resto);
        let mut vezes = 0_u8;
        while comparar(&resto, divisor) != Ordering::Less {
            resto = tirar(&resto, divisor);
            vezes = vezes.saturating_add(1);
        }
        quociente.push(vezes);
    }
    quociente.reverse();
    Quociente { digitos: aparar(quociente), resto }
}

fn arredondar(digitos: &[u8], casas: usize) -> Vec<u8> {
    let mantidos: Vec<u8> = digitos.iter().skip(casas).copied().collect();
    let Some(posicao) = casas.checked_sub(1) else {
        return mantidos;
    };
    let primeiro = digitos.get(posicao).copied().unwrap_or(0);
    let resto = digitos.iter().take(posicao).any(|&digito| digito != 0);
    let impar = mantidos.first().is_some_and(|digito| digito % 2 == 1);
    if primeiro > 5 || (primeiro == 5 && (resto || impar)) { somar(&mantidos, &[1]) } else { mantidos }
}

/// Com precisão (`{:.2}`), arredonda por `HALF_EVEN` ou completa com zeros.
impl std::fmt::Display for Decimal {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let ajustado = f.precision().map(|casas| self.com_escala(i64::try_from(casas).unwrap_or(i64::MAX)));
        let exibido = ajustado.as_ref().unwrap_or(self);
        f.pad_integral(!exibido.negativo, "", exibido.texto().trim_start_matches('-'))
    }
}

/// Texto que [`Decimal::ler`] recusa.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DecimalInvalido;

impl std::fmt::Display for DecimalInvalido {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Número decimal inválido ou grande demais")
    }
}

impl std::error::Error for DecimalInvalido {}

impl std::str::FromStr for Decimal {
    type Err = DecimalInvalido;

    fn from_str(texto: &str) -> Result<Self, Self::Err> {
        Self::ler(texto).ok_or(DecimalInvalido)
    }
}

impl PartialEq for Decimal {
    fn eq(&self, outro: &Self) -> bool {
        self.cmp(outro) == Ordering::Equal
    }
}

impl Eq for Decimal {}

impl PartialOrd for Decimal {
    fn partial_cmp(&self, outro: &Self) -> Option<Ordering> {
        Some(self.cmp(outro))
    }
}

impl Ord for Decimal {
    fn cmp(&self, outro: &Self) -> Ordering {
        let diferenca = self.menos(outro);
        if diferenca.eh_zero() {
            Ordering::Equal
        } else if diferenca.negativo {
            Ordering::Less
        } else {
            Ordering::Greater
        }
    }
}

#[cfg(test)]
mod tests {
    use super::Decimal;

    fn escala(texto: &str, casas: i64) -> Option<String> {
        Decimal::ler(texto).map(|lido| lido.com_escala(casas).texto())
    }

    #[test]
    fn empates_vao_para_o_par() {
        for (entrada, saida) in [("2.5", "2"), ("3.5", "4"), ("1.005", "1"), ("2.5000001", "3"), ("-2.5", "-2")] {
            assert_eq!(escala(entrada, 0).as_deref(), Some(saida), "{entrada}");
        }
        for (entrada, saida) in [("1.005", "1.00"), ("1.015", "1.02"), ("999.995", "1000.00")] {
            assert_eq!(escala(entrada, 2).as_deref(), Some(saida), "{entrada}");
        }
        assert_eq!(escala("-1.015", 2).as_deref(), Some("-1.02"));
        assert_eq!(escala("-0.004", 2).as_deref(), Some("0.00"));
    }

    #[test]
    fn escala_grande_nao_e_cortada() {
        let zeros = |quantos: usize| "0".repeat(quantos);
        let um = Decimal::um();
        assert_eq!(um.mover(-2001).texto(), format!("1{}", zeros(2001)));
        assert_eq!(um.mover(2001).texto(), format!("0.{}1", zeros(2000)));
        assert_eq!(um.mover(-2001).mais(&um).texto(), format!("1{}1", zeros(2000)));
        assert_eq!(um.mover(1500).vezes(&um.mover(1500)).texto(), format!("0.{}1", zeros(2999)));
        assert_eq!(um.com_escala(2001).texto(), format!("1.{}", zeros(2001)));
    }
}
