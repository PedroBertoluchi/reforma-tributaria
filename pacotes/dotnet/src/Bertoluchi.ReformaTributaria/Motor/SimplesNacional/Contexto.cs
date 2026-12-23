namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record Contexto
{
    public required BaseDeDados Tabelas { get; init; }

    public required Catalogo Catalogo { get; init; }

    public required string Data { get; init; }

    public required int TpDoc { get; init; }

    public required RegimeDeApuracao Regime { get; init; }

    public required CompraDoEnte? Compra { get; init; }

    public required TipoDeDocumento? TipoDoDocumento { get; init; }

    public string? Vocabulario { get; init; }

    public bool AdmiteSeletivo { get; init; }

    public int? Casas { get; init; }

    public bool Informadas { get; init; }

    public LinhaDeAliquotas? Linha { get; init; }

    public IReadOnlyDictionary<string, int> Fatos { get; init; } = new Dictionary<string, int>();

    public IReadOnlyList<string> Avisos { get; init; } = [];

    public string Sigla => TipoDoDocumento?.Sigla ?? "";

    public bool NcmZero => TipoDoDocumento?.PermiteNcmZero == true;

    public List<TipoDeDocumento> CadastrosDoDocumento() =>
        Tabelas.TiposDfe.Por(Texto.DoNumero(TpDoc)).Vigentes(Data).ToList();
}
