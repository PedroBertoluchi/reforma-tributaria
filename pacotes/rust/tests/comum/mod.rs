#![allow(dead_code)]

use reforma_tributaria::json::Json;
use std::path::{Path, PathBuf};

pub(crate) fn do_pacote(relativo: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join(relativo)
}

pub(crate) fn ler(arquivo: &Path) -> Result<Json, String> {
    Json::ler(&std::fs::read_to_string(arquivo).map_err(|erro| erro.to_string())?).map_err(|erro| erro.to_string())
}

pub(crate) fn casos(arquivo: &Path) -> Result<Vec<Json>, String> {
    match ler(arquivo)? {
        Json::Lista(casos) => Ok(casos),
        _ => Err(format!("vetor invalido: {}", arquivo.display())),
    }
}

pub(crate) fn listar(pasta: &Path) -> Result<Vec<PathBuf>, String> {
    let entradas = std::fs::read_dir(pasta).map_err(|erro| erro.to_string())?;
    let mut caminhos: Vec<PathBuf> = entradas.flatten().map(|entrada| entrada.path()).collect();
    caminhos.sort();
    Ok(caminhos)
}

pub(crate) fn familias_do_motor_oficial() -> Result<Vec<PathBuf>, String> {
    let mut familias = listar(&do_pacote("../../vetores"))?;
    familias.retain(|familia| !familia.ends_with("base-alterada") && !familia.ends_with("regressao"));
    Ok(familias)
}

pub(crate) fn texto(caso: &Json, nome: &str) -> String {
    match caso.campo(nome) {
        Some(Json::Texto(texto)) => texto.clone(),
        Some(valor) => valor.para_texto(),
        None => String::new(),
    }
}

pub(crate) fn corpo_da_entrada(caso: &Json) -> String {
    match caso.campo("entrada") {
        Some(Json::Texto(texto)) if texto.starts_with(['{', '[']) => texto.clone(),
        Some(valor) => valor.para_texto(),
        None => "null".into(),
    }
}

pub(crate) fn divergencia(nome: &str, status: u16, obtido: &str, esperado: &str) -> String {
    let ponto = obtido.chars().zip(esperado.chars()).take_while(|(a, b)| a == b).count();
    let trecho = |corpo: &str| corpo.chars().skip(ponto.saturating_sub(60)).take(160).collect::<String>();
    format!("{nome} status {status}\n  obtido   {}\n  esperado {}", trecho(obtido), trecho(esperado))
}
