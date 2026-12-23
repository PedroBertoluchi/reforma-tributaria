namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed class Variaveis
{
    private static readonly HashSet<string> Conhecidas = new(StringComparer.Ordinal)
    {
        "quantidade", "baseCalculo", "aliquota", "aliquotaEfetiva", "baseCalculoInformada", "impostoSeletivoInformado",
        "impostoSeletivoCalculado", "percentualReducao", "pRedutorCompraGov", "aliquotaPadraoOuReferencia",
        "aliquotaReferencia", "aliquotaAdValorem", "aliquotaAdRem", "ajuste", "redutor", "aliquotaAdRemPrincipal",
        "aliquotaAdRemSecundaria", "variacaoPontoPercentual", "pBio", "percentualDiferimento", "tributoCalculado",
    };

    private readonly Dictionary<string, DecimalExato> _valores = new(StringComparer.Ordinal);

    public DecimalExato this[string nome]
    {
        set => _valores[nome] = value;
    }

    public DecimalExato Avaliar(string expressao) =>
        Expressao.Avaliar(expressao, Buscar) ?? throw ErroDeCalculo.NaoPrevisto("Erro ao avaliar expressão", 500);

    private DecimalExato? Buscar(string nome)
    {
        if (_valores.TryGetValue(nome, out var v))
        {
            return v;
        }

        return Conhecidas.Contains(nome) ? DecimalExato.Zero : null;
    }
}
