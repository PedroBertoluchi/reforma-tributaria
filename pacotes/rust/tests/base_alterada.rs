use comum::{casos, divergencia, do_pacote, ler, texto};
use reforma_tributaria::Calculadora;
use reforma_tributaria::consultas::Origem;
use reforma_tributaria::json::Json;

mod comum;

fn campo<'a>(objeto: &'a mut Json, nome: &str) -> Option<&'a mut Json> {
    match objeto {
        Json::Obj(campos) => campos.iter_mut().find(|(n, _)| n == nome).map(|(_, v)| v),
        _ => None,
    }
}

fn calculadora_alterada() -> Result<Calculadora, String> {
    let mut nucleo = ler(&do_pacote("dados/nucleo.json"))?;
    let Json::Obj(novas) = ler(&do_pacote("../../vetores/base-alterada/linhas.json"))? else {
        return Err("linhas invalidas".into());
    };
    for (tabela, acrescimo) in &novas {
        let linhas = campo(&mut nucleo, "tabelas").and_then(|t| campo(t, tabela)).and_then(|t| campo(t, "linhas"));
        let (Some(Json::Lista(linhas)), Some(Json::Lista(mais))) = (linhas, acrescimo.campo("linhas")) else {
            return Err(format!("tabela desconhecida: {tabela}"));
        };
        linhas.extend(mais.iter().cloned());
    }
    Calculadora::com_nucleo(&nucleo.para_texto()).map_err(|e| e.to_string())
}

#[test]
fn vetores_da_base_alterada() -> Result<(), String> {
    let calculadora = calculadora_alterada()?;
    let casos = casos(&do_pacote("../../vetores/base-alterada/casos.json"))?;
    let (mut iguais, mut mostradas) = (0, 0);
    for caso in &casos {
        let resposta = calculadora.executar(&texto(caso, "rota"), &texto(caso, "entrada"));
        let esperado = texto(caso, "saida");
        if texto(caso, "status") == resposta.status.to_string() && resposta.corpo == esperado {
            iguais += 1;
        } else if mostradas < 10 {
            mostradas += 1;
            println!("{}", divergencia(&texto(caso, "nome"), resposta.status, &resposta.corpo, &esperado));
        }
    }
    println!("base-alterada: {iguais}/{}", casos.len());
    if iguais == casos.len() && !casos.is_empty() {
        Ok(())
    } else {
        Err(format!("{} divergencias", casos.len() - iguais))
    }
}

#[test]
fn aliquota_propria_nas_consultas() -> Result<(), String> {
    let calculadora = calculadora_alterada()?;
    let valores = |data: &str, uf: Option<&str>, municipio: Option<u32>| {
        calculadora.aliquotas_vigentes(data, uf, municipio).map(|lista| {
            lista
                .into_iter()
                .map(|a| match a.origem {
                    Origem::Oficial { valor } => valor,
                    _ => String::new(),
                })
                .collect::<Vec<_>>()
        })
    };
    let esperado = |v: [&str; 3]| Ok(v.map(String::from).to_vec());
    assert_eq!(valores("2026-05-05", Some("RS"), Some(4314902)), esperado(["0.90", "1.60", "0.50"]));
    assert_eq!(valores("2026-08-01", None, None), esperado(["1.20", "0.10", "0.00"]));
    assert_eq!(valores("2026-08-01", None, Some(4314902)), esperado(["1.20", "0.10", "0.50"]));
    for (data, uf, municipio, parte) in [
        ("2026-05-05", "RJ", None, "Error instantiating class"),
        ("2026-05-05", "BA", Some(2927408), "Error instantiating class"),
        ("2026-06-01", "CE", None, "Query did not return a unique result: 2"),
    ] {
        let erro = valores(data, Some(uf), municipio).err();
        assert!(erro.is_some_and(|e| e.status == 500 && e.mensagem.starts_with(parte)), "{uf} {data}");
    }
    assert!(calculadora.local_muda_valor("2026-05-05").map_err(|e| e.to_string())?);
    assert!(!Calculadora::new().local_muda_valor("2026-05-05").map_err(|e| e.to_string())?);
    Ok(())
}
