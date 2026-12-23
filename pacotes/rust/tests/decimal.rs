use reforma_tributaria::decimal::Decimal;

fn d(t: &str) -> Decimal {
    Decimal::ler(t).unwrap_or_else(|| Decimal::inteiro(999_999_999))
}

fn escala(t: &str, casas: i64) -> String {
    d(t).com_escala(casas).texto()
}

fn quociente(a: &str, b: &str) -> Option<String> {
    d(a).dividir(&d(b)).map(|q| q.texto())
}

#[test]
fn empates_vao_para_o_par() {
    for (entrada, saida) in [("2.5", "2"), ("3.5", "4"), ("1.005", "1"), ("2.5000001", "3")] {
        assert_eq!(escala(entrada, 0), saida);
    }
    assert_eq!(escala("1.005", 2), "1.00");
    assert_eq!(escala("1.015", 2), "1.02");
    assert_eq!(escala("999.995", 2), "1000.00");
}

#[test]
fn negativos() {
    assert_eq!(escala("-2.5", 0), "-2");
    assert_eq!(escala("-1.015", 2), "-1.02");
    assert_eq!(escala("-0.004", 2), "0.00");
    assert_eq!(d("-1.5").mais(&d("1.5")).texto(), "0.0");
    assert_eq!(d("-7").vezes(&d("-3")).texto(), "21");
    assert_eq!(d("1").menos(&d("2.50")).texto(), "-1.50");
    assert_eq!(quociente("-1", "8").as_deref(), Some("-0.125"));
    assert!(d("-0.1") < Decimal::default());
    assert!(!d("-0").eh_negativo());
}

#[test]
fn divisao_com_34_digitos() {
    assert_eq!(quociente("1", "3"), Some(format!("0.{}", "3".repeat(34))));
    assert_eq!(quociente("2", "3"), Some(format!("0.{}7", "6".repeat(33))));
    assert_eq!(quociente(&format!("1.{}5", "0".repeat(33)), "1").as_deref(), Some("1"));
    assert_eq!(quociente(&format!("1.{}15", "0".repeat(32)), "1"), Some(format!("1.{}2", "0".repeat(32))));
    assert_eq!(quociente("1", "0"), None);
    assert_eq!(quociente("0", "0"), None);
}

#[test]
fn texto_hostil_e_recusado() {
    for t in ["", "-", ".", "abc", "1.2.3", "NaN", "-inf", "1e201", "1e-9223372036854775808", "0x10", " 1"] {
        assert!(Decimal::ler(t).is_none(), "{t}");
    }
    assert!(Decimal::ler(&"9".repeat(10_000)).is_none());
}
