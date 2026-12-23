use reforma_tributaria::decimal::Decimal;
use reforma_tributaria::expressao::avaliar;

fn valor(e: &str) -> Option<String> {
    avaliar(e, &|nome| (nome == "base").then(|| Decimal::inteiro(100))).map(|v| v.texto())
}

#[test]
fn contas_validas() {
    assert_eq!(valor("base * (2 + 3)").as_deref(), Some("500"));
    assert_eq!(valor("-base + 1").as_deref(), Some("-99"));
}

#[test]
fn texto_malicioso() {
    for e in ["", "1;rm", "system(1)", "1 1", "1+", "(1", "1)", "1/0", "outra*2", "__proto__", "1e999999999", "\u{0}", "é+1"] {
        assert_eq!(valor(e), None, "{e:?}");
    }
    assert_eq!(valor(&"1+".repeat(100_000)), None);
}

#[test]
fn aninhamento() {
    let parenteses = |n: usize| format!("{}1{}", "(".repeat(n), ")".repeat(n));
    assert_eq!(valor(&parenteses(31)).as_deref(), Some("1"));
    assert_eq!(valor(&parenteses(32)), None);
    assert_eq!(valor(&parenteses(100_000)), None);
    assert_eq!(valor(&format!("{}1", "-".repeat(499))), None);
}
