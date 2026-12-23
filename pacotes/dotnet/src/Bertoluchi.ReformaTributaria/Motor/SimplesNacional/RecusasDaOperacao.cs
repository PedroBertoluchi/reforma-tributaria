namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed class RecusasDaOperacao(Catalogo catalogo)
{
    private readonly List<Violacao> _erros = [];

    public IReadOnlyList<Violacao> Erros => _erros;

    public void Recusar(string codigo, string campo, string detalhe) =>
        RecusarNoPonteiro(codigo, "#/" + campo, detalhe);

    public void RecusarNoPonteiro(string codigo, string ponteiro, string detalhe) =>
        _erros.Add(catalogo.Erro(codigo, ponteiro, detalhe));
}
