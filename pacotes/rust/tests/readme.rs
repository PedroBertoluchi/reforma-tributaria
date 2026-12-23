#[test]
fn exemplo_do_catalogo_no_readme_e_o_que_compila() {
    let sem_cr = |t: &str| t.replace('\r', "");
    let readme = sem_cr(include_str!("../README.md"));
    let exemplo = sem_cr(include_str!("../examples/catalogo.rs"));
    assert!(readme.contains(&format!("```rust,ignore\n{exemplo}```")));
}
