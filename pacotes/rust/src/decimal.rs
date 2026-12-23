use std::cmp::Ordering;

const DIGITOS_MAXIMOS: usize = 200;
const ESCALA_MAXIMA: i64 = 200;
const PRECISAO: usize = 34;

/// Número decimal exato, sem ponto flutuante; arredonda por `HALF_EVEN`.
#[derive(Debug, Clone, Default)]
pub struct Decimal {
    negativo: bool,
    digitos: Vec<u8>,
    escala: i64,
}

fn aparar(mut d: Vec<u8>) -> Vec<u8> {
    while d.last() == Some(&0) {
        d.pop();
    }
    d
}

fn comparar(a: &[u8], b: &[u8]) -> Ordering {
    a.len().cmp(&b.len()).then_with(|| a.iter().rev().cmp(b.iter().rev()))
}

fn somar(a: &[u8], b: &[u8]) -> Vec<u8> {
    let mut r = Vec::with_capacity(a.len().max(b.len()).saturating_add(1));
    let mut vai = 0_u8;
    for i in 0..a.len().max(b.len()) {
        let s = a.get(i).copied().unwrap_or(0).saturating_add(b.get(i).copied().unwrap_or(0)).saturating_add(vai);
        r.push(s % 10);
        vai = s / 10;
    }
    r.push(vai);
    aparar(r)
}

fn tirar(a: &[u8], b: &[u8]) -> Vec<u8> {
    let mut r = Vec::with_capacity(a.len());
    let mut emprestimo = 0_u8;
    for (i, &x) in a.iter().enumerate() {
        let y = b.get(i).copied().unwrap_or(0).saturating_add(emprestimo);
        emprestimo = u8::from(x < y);
        r.push(x.saturating_add(emprestimo.saturating_mul(10)).saturating_sub(y));
    }
    aparar(r)
}

fn deslocar(d: &[u8], casas: i64) -> Vec<u8> {
    if d.is_empty() {
        return Vec::new();
    }
    let mut r = vec![0; usize::try_from(casas).unwrap_or(0).min(2000)];
    r.extend_from_slice(d);
    r
}

impl Decimal {
    /// Cria um inteiro.
    pub fn inteiro(n: u64) -> Self {
        let mut d = Vec::new();
        let mut resto = n;
        while resto > 0 {
            d.push(u8::try_from(resto % 10).unwrap_or(0));
            resto /= 10;
        }
        Self { negativo: false, digitos: d, escala: 0 }
    }

    /// O número 1.
    pub fn um() -> Self {
        Self::inteiro(1)
    }

    /// Lê um texto como `-12.50` ou `1E+3`; devolve `None` se for inválido ou grande demais.
    pub fn ler(texto: &str) -> Option<Self> {
        let (negativo, resto) = match texto.strip_prefix('-') {
            Some(r) => (true, r),
            None => (false, texto.strip_prefix('+').unwrap_or(texto)),
        };
        let (mantissa, expoente) = match resto.split_once(['e', 'E']) {
            Some((m, e)) => (m, e.parse::<i64>().ok().filter(|e| e.unsigned_abs() <= ESCALA_MAXIMA.unsigned_abs())?),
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

    /// Quantidade de casas decimais.
    pub fn escala(&self) -> i64 {
        self.escala
    }

    /// Quantidade de algarismos antes da vírgula.
    pub fn casas_inteiras(&self) -> i64 {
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

    fn alinhar(&self, outro: &Self) -> (Vec<u8>, Vec<u8>, i64) {
        let escala = self.escala.max(outro.escala);
        (deslocar(&self.digitos, escala.saturating_sub(self.escala)), deslocar(&outro.digitos, escala.saturating_sub(outro.escala)), escala)
    }

    /// Soma exata.
    pub fn mais(&self, outro: &Self) -> Self {
        let (a, b, escala) = self.alinhar(outro);
        let (negativo, digitos) = if self.negativo == outro.negativo {
            (self.negativo, somar(&a, &b))
        } else if comparar(&a, &b) == Ordering::Less {
            (outro.negativo, tirar(&b, &a))
        } else {
            (self.negativo, tirar(&a, &b))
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
        for (i, &a) in self.digitos.iter().enumerate() {
            for (casa, &b) in acumulado.iter_mut().skip(i).zip(outro.digitos.iter()) {
                *casa = casa.saturating_add(u32::from(a).saturating_mul(u32::from(b)));
            }
        }
        let mut vai = 0_u32;
        let digitos = aparar(
            acumulado
                .into_iter()
                .map(|v| {
                    let s = v.saturating_add(vai);
                    vai = s / 10;
                    u8::try_from(s % 10).unwrap_or(0)
                })
                .collect(),
        );
        Self { negativo: self.negativo != outro.negativo && !digitos.is_empty(), digitos, escala: self.escala.saturating_add(outro.escala) }
    }

    /// Multiplica por 10 elevado a `casas`.
    pub fn mover(&self, casas: i64) -> Self {
        let mut r = self.clone();
        r.escala = r.escala.saturating_add(casas);
        r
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
        let dividendo = deslocar(&self.digitos, extra);
        let mut resto: Vec<u8> = Vec::new();
        let mut quociente = Vec::with_capacity(dividendo.len());
        for &d in dividendo.iter().rev() {
            resto.insert(0, d);
            resto = aparar(resto);
            let mut q = 0_u8;
            while comparar(&resto, &outro.digitos) != Ordering::Less {
                resto = tirar(&resto, &outro.digitos);
                q = q.saturating_add(1);
            }
            quociente.push(q);
        }
        quociente.reverse();
        let mut q = aparar(quociente);
        let mut escala = self.escala.saturating_sub(outro.escala).saturating_add(extra);
        let sobra = q.len().saturating_sub(PRECISAO);
        if sobra > 0 {
            if !resto.is_empty() {
                q.insert(0, 1);
                escala = escala.saturating_add(1);
            }
            let casas = sobra.saturating_add(usize::from(!resto.is_empty()));
            escala = escala.saturating_sub(i64::try_from(casas).ok()?);
            q = arredondar(&q, casas);
        }
        let negativo = self.negativo != outro.negativo && !q.is_empty();
        Some(Self { negativo, digitos: q, escala }.enxuto())
    }

    /// Remove os zeros à direita.
    pub fn enxuto(&self) -> Self {
        let zeros = self.digitos.iter().take_while(|&&d| d == 0).count();
        let digitos: Vec<u8> = self.digitos.iter().skip(zeros).copied().collect();
        let escala = if digitos.is_empty() { 0 } else { self.escala.saturating_sub(i64::try_from(zeros).unwrap_or(0)) };
        Self { negativo: self.negativo, digitos, escala }
    }

    /// Ajusta a quantidade de casas decimais.
    pub fn com_escala(&self, escala: i64) -> Self {
        let digitos = if escala >= self.escala {
            deslocar(&self.digitos, escala.saturating_sub(self.escala))
        } else {
            arredondar(&self.digitos, usize::try_from(self.escala.saturating_sub(escala)).unwrap_or(0))
        };
        Self { negativo: self.negativo && !digitos.is_empty(), digitos, escala }
    }

    /// Texto sem notação científica, com ponto decimal.
    pub fn texto(&self) -> String {
        let escala = usize::try_from(self.escala).unwrap_or(0).min(2000);
        let cheio = if self.escala < 0 { deslocar(&self.digitos, self.escala.saturating_neg()) } else { self.digitos.clone() };
        let total = cheio.len().max(escala.saturating_add(1));
        let mut s = String::from(if self.negativo { "-" } else { "" });
        for i in (0..total).rev() {
            s.push(char::from(b'0'.saturating_add(cheio.get(i).copied().unwrap_or(0))));
            if i == escala && i > 0 {
                s.push('.');
            }
        }
        s
    }

    /// Texto no formato brasileiro, como `1.234,50`.
    pub fn brasileiro(&self, minimo: i64, maximo: i64) -> String {
        let mut v = self.com_escala(maximo).enxuto();
        if v.escala < minimo {
            v = v.com_escala(minimo);
        }
        let texto = v.texto();
        let (sinal, sem_sinal) = match texto.strip_prefix('-') {
            Some(r) => ("-", r),
            None => ("", texto.as_str()),
        };
        let (inteiro, fracao) = sem_sinal.split_once('.').unwrap_or((sem_sinal, ""));
        let mut agrupado = String::new();
        for (i, c) in inteiro.chars().enumerate() {
            if i > 0 && inteiro.len().saturating_sub(i) % 3 == 0 {
                agrupado.push('.');
            }
            agrupado.push(c);
        }
        let virgula = if fracao.is_empty() { "" } else { "," };
        format!("{sinal}{agrupado}{virgula}{fracao}")
    }
}

fn arredondar(d: &[u8], casas: usize) -> Vec<u8> {
    let mantidos: Vec<u8> = d.iter().skip(casas).copied().collect();
    let Some(posicao) = casas.checked_sub(1) else {
        return mantidos;
    };
    let primeiro = d.get(posicao).copied().unwrap_or(0);
    let resto = d.iter().take(posicao).any(|&x| x != 0);
    let impar = mantidos.first().is_some_and(|x| x % 2 == 1);
    if primeiro > 5 || (primeiro == 5 && (resto || impar)) { somar(&mantidos, &[1]) } else { mantidos }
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
        let d = self.menos(outro);
        if d.eh_zero() {
            Ordering::Equal
        } else if d.negativo {
            Ordering::Less
        } else {
            Ordering::Greater
        }
    }
}
