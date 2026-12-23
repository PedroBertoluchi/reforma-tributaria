namespace Bertoluchi.ReformaTributaria;

internal readonly record struct ViolacaoDeCampo(string Campo, string Mensagem);

internal sealed class Validacao
{
    private const int LimiteDeViolacoes = 500;
    private readonly List<ViolacaoDeCampo> _violacoes = [];

    public IReadOnlyList<ViolacaoDeCampo> Violacoes => _violacoes;

    public void Adicionar(string campo, string mensagem)
    {
        if (_violacoes.Count < LimiteDeViolacoes)
        {
            _violacoes.Add(new ViolacaoDeCampo(campo, mensagem));
        }
    }

    public void Concluir()
    {
        if (_violacoes.Count == 0)
        {
            return;
        }

        var partes = _violacoes
            .OrderBy(v => v.Campo, StringComparer.Ordinal)
            .ThenBy(v => v.Mensagem, StringComparer.Ordinal)
            .Select(v => $"[{v.Campo}: {v.Mensagem}] ");
        throw ErroDeCalculo.NaoPrevisto(
            "Um ou mais campos são inválidos - " + string.Concat(partes), 400, "Campos inválidos.");
    }
}
