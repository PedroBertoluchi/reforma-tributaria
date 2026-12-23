namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal static class TipoDeAliquota
{
    public const string Padrao = "Padrão";
    public const string UniformeNacional = "Uniforme nacional (referência)";
    public const string UniformeSetorial = "Uniforme setorial";
    public const string Fixa = "Fixa";
    public const string SemAliquota = "Sem alíquota";
    public const string Combinada = "Alíquotas Combinadas (Ad Valorem e Ad Rem)";
}

internal sealed record ParametrosDaAliquota
{
    public DecimalExato? Valor { get; init; }

    public bool NominalAplicada { get; init; }

    public bool PorCem { get; init; } = true;

    public DecimalExato Principal { get; init; }

    public DecimalExato Secundaria { get; init; }

    public DecimalExato Bio { get; init; }

    public DecimalExato Diferido { get; init; }

    public DecimalExato Variacao { get; init; }

    public DecimalExato Arredondar(DecimalExato aliquota) => PorCem ? aliquota.Publicar() : aliquota;

    public DecimalExato EmPercentual(DecimalExato aliquota) => PorCem ? aliquota.Percentual() : aliquota;
}
