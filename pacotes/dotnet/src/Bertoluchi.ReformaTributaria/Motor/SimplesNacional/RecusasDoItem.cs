using System.Globalization;

namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed class RecusasDoItem(Catalogo catalogo, int indice)
{
    private readonly List<Violacao> _erros = [];

    public EstadoDoItem Estado { get; private set; } = EstadoDoItem.Calculado;

    public IReadOnlyList<Violacao> Erros => _erros;

    public void Recusar(string codigo, string campo, string detalhe) =>
        RecusarNoPonteiro(codigo, Ponteiro(campo), detalhe);

    public void RecusarNoPonteiro(string codigo, string ponteiro, string detalhe)
    {
        if (Estado == EstadoDoItem.Calculado)
        {
            Estado = EstadoDoItem.InconsistenciaDeEntrada;
        }

        _erros.Add(catalogo.Erro(codigo, ponteiro, detalhe));
    }

    public void Interromper(EstadoDoItem estado, string codigo, string? campo, string detalhe)
    {
        Estado = estado;
        _erros.Add(catalogo.Erro(codigo, Ponteiro(campo), detalhe));
    }

    public bool Aceitar(FalhaDeNomenclatura? falha)
    {
        if (falha is null)
        {
            return true;
        }

        RecusarNoPonteiro(falha.Codigo, Ponteiro(falha.Campo), falha.Mensagem);
        return false;
    }

    private string Ponteiro(string? campo)
    {
        var item = $"#/{CamposDoSimples.Itens}/" + indice.ToString(CultureInfo.InvariantCulture);
        return campo is null ? item : item + "/" + campo;
    }
}
