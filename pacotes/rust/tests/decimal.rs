use reforma_tributaria::decimal::Decimal;

fn d(t: &str) -> Decimal {
    Decimal::ler(t).unwrap_or_else(|| Decimal::inteiro(999_999_999))
}

fn quociente(a: &str, b: &str) -> Option<String> {
    d(a).dividir(&d(b)).map(|q| q.texto())
}

#[test]
fn negativos() {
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

#[test]
fn brasileiro_limita_as_casas() {
    let um = Decimal::um();
    assert_eq!(um.brasileiro(2, i64::MAX), "1,00");
    assert_eq!(um.brasileiro(i64::MAX, i64::MAX), format!("1,{}", "0".repeat(400)));
    assert_eq!(um.brasileiro(i64::MIN, i64::MIN), "0");
}

#[test]
fn display_e_from_str() {
    let lido = "-12.50".parse::<Decimal>();
    assert_eq!(lido.map(|valor| format!("{valor}|{valor:>8}|{valor:08}")).as_deref(), Ok("-12.50|  -12.50|-0012.50"));
    assert!("12,50".parse::<Decimal>().is_err());
}

#[test]
fn display_respeita_a_precisao() {
    for (texto, casas, saida) in
        [("1.5", 2, "1.50"), ("2.5", 0, "2"), ("-1.015", 2, "-1.02"), ("-0.004", 2, "0.00"), ("1E+3", 1, "1000.0")]
    {
        assert_eq!(Decimal::ler(texto).map(|lido| format!("{lido:.casas$}")).as_deref(), Some(saida), "{texto}");
    }
    assert_eq!(format!("{:>8.2}|{:08.2}", d("1.5"), d("-1.5")), "    1.50|-0001.50");
}
