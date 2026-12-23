use std::sync::Barrier;
use std::sync::atomic::{AtomicUsize, Ordering};

use comum::{casos, corpo_da_entrada, do_pacote, listar};
use reforma_tributaria::Calculadora;
use reforma_tributaria::json::Json;

mod comum;

const THREADS: usize = 16;
const CALCULOS: usize = 5000;

type Trabalho = Box<dyn Fn(&Calculadora) -> String + Send + Sync>;

fn compartilhavel<T: Send + Sync + 'static>() {}

fn vetores(trabalhos: &mut Vec<Trabalho>) -> Result<(), String> {
    let raiz = do_pacote("../../vetores");
    for familia in ["base-calculo", "observabilidade", "pedagio", "regime-geral", "regressao", "simples-nacional"] {
        for arquivo in listar(&raiz.join(familia))? {
            for caso in &casos(&arquivo)? {
                let rota = match caso.campo("caminho").or_else(|| caso.campo("rota")) {
                    Some(Json::Texto(t)) => t.clone(),
                    _ => format!("/api/calculadora/{familia}"),
                };
                let entrada = corpo_da_entrada(caso);
                trabalhos.push(Box::new(move |c| {
                    let resposta = c.executar(&rota, &entrada);
                    format!("{} {}", resposta.status, resposta.corpo)
                }));
            }
        }
    }
    Ok(())
}

fn consultas(trabalhos: &mut Vec<Trabalho>) {
    for uf in ["AC", "AM", "BA", "CE", "DF", "GO", "MG", "PR", "RJ", "RS", "SC", "SP", "XX"] {
        trabalhos.push(Box::new(move |c| format!("{:?}", c.municipios(uf))));
        trabalhos.push(Box::new(move |c| format!("{:?}", c.aliquotas_vigentes("2027-03-01", uf, None))));
    }
    for data in ["2000-01-01", "2026-03-01", "2027-01-01", "2029-06-30", "2033-01-01"] {
        trabalhos.push(Box::new(move |c| format!("{:?}", c.classificacoes(data))));
        trabalhos.push(Box::new(move |c| format!("{:?}", c.situacoes(data))));
        trabalhos.push(Box::new(move |c| format!("{:?}", c.local_muda_valor(data))));
        trabalhos.push(Box::new(move |c| format!("{:?}", c.aliquotas_vigentes(data, "RS", 4314902))));
        for codigo in ["24021000", "22030000", "87032100", "115021000", "00000000"] {
            trabalhos.push(Box::new(move |c| format!("{:?}", c.tratamentos_do_item(codigo, data))));
            trabalhos.push(Box::new(move |c| format!("{:?}", c.aliquota_do_seletivo(codigo, data))));
        }
    }
    trabalhos.push(Box::new(|c| format!("{:?} {:?}", Calculadora::versao_embutida(), c.cobranca())));
}

#[cfg(feature = "catalogo")]
fn catalogo(trabalhos: &mut Vec<Trabalho>) {
    for uf in ["AC", "RS", "SP", "XX"] {
        trabalhos.push(Box::new(move |c| format!("{:?}", c.municipios_com_nome(uf))));
    }
    for busca in ["cerveja", "CAFÉ", "iogurte", "2203", "serviço de transporte", "1.0101", "inexistente"] {
        trabalhos.push(Box::new(move |c| format!("{:?}", c.buscar_ncm(busca, None))));
        trabalhos.push(Box::new(move |c| format!("{:?}", c.buscar_nbs(busca, None))));
        trabalhos.push(Box::new(move |c| format!("{:?}", c.buscar_ncm(busca, Some("2027-01-01")))));
    }
    trabalhos.push(Box::new(|c| format!("{:?}", c.nome_municipio(4314902))));
    trabalhos.push(Box::new(|c| format!("{:?} {:?}", c.descricao_ncm("22030000"), c.descricao_nbs("115021000"))));
}

#[test]
fn uma_calculadora_compartilhada_responde_como_em_sequencia() -> Result<(), String> {
    compartilhavel::<Calculadora>();
    let mut trabalhos = Vec::new();
    vetores(&mut trabalhos)?;
    consultas(&mut trabalhos);
    #[cfg(feature = "catalogo")]
    catalogo(&mut trabalhos);
    let total = CALCULOS.max(trabalhos.len());
    let calculadora = Calculadora::new();
    let proximo = AtomicUsize::new(0);
    let largada = Barrier::new(THREADS);
    let obtidas: Vec<(usize, String)> = std::thread::scope(|escopo| {
        let threads: Vec<_> = (0..THREADS)
            .map(|_| {
                escopo.spawn(|| {
                    largada.wait();
                    let mut saidas = Vec::new();
                    loop {
                        let i = proximo.fetch_add(1, Ordering::Relaxed);
                        let qual = i * 7919 % trabalhos.len();
                        match trabalhos.get(qual) {
                            Some(trabalho) if i < total => saidas.push((qual, trabalho(&calculadora))),
                            _ => return saidas,
                        }
                    }
                })
            })
            .collect();
        threads
            .into_iter()
            .map(|thread| thread.join().map_err(|_| "thread interrompida".to_string()))
            .collect::<Result<Vec<_>, _>>()
    })?
    .into_iter()
    .flatten()
    .collect();

    let sozinha = Calculadora::new();
    let esperadas: Vec<_> = trabalhos.iter().map(|t| t(&sozinha)).collect();
    assert_eq!(obtidas.len(), total);
    let diferentes = obtidas.iter().filter(|(qual, saida)| esperadas.get(*qual) != Some(saida)).count();
    assert_eq!(diferentes, 0);
    Ok(())
}
