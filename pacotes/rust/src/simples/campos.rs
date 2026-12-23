use crate::erro::NULO_DO_JAVA;

pub(super) fn aparado(texto: &str) -> &str {
    texto.trim_matches(|caractere| caractere <= ' ')
}

pub(super) fn informado(campo: &Option<String>) -> Option<&str> {
    campo.as_deref().filter(|texto| !texto.chars().all(char::is_whitespace))
}

pub(super) fn inteiro(texto: &str) -> Option<i32> {
    aparado(texto).parse().ok()
}

pub(super) fn numero(campo: &Option<String>) -> Option<i32> {
    informado(campo).and_then(inteiro)
}

pub(super) fn cru(campo: &Option<String>) -> &str {
    campo.as_deref().unwrap_or(NULO_DO_JAVA)
}

pub(super) fn ou_nulo(numero: Option<i32>) -> String {
    numero.map_or_else(|| NULO_DO_JAVA.to_string(), |numero| numero.to_string())
}
