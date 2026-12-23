namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record ItemInformado
{
    public int? Numero { get; init; }

    public string? Atividade { get; init; }

    public string? Classificacao { get; init; }

    public string? BaseCalculo { get; init; }

    public string? Seletivo { get; init; }

    public string? Ncm { get; init; }

    public string? Nbs { get; init; }

    public string? AliquotaIbs { get; init; }

    public string? AliquotaCbs { get; init; }

    public string? TribIssqn { get; init; }

    public string? TpRetIssqn { get; init; }

    public string? TpBm { get; init; }

    public bool Nulo { get; init; }
}

internal sealed record ParInformado(string? AliquotaCbs, string? AliquotaIbs)
{
    public bool Vazio => string.IsNullOrWhiteSpace(AliquotaCbs) && string.IsNullOrWhiteSpace(AliquotaIbs);
}

internal sealed record AnexoInformado(string Numeral, ParInformado Par, ParInformado? SemRedistribuicao)
{
    public static bool RedistribuiIss(string numeral) => numeral is "III" or "IV" or "V";
}

internal sealed record EfetivasInformadas(bool? FatorR, bool Impedimento, IReadOnlyList<AnexoInformado> Anexos);

internal sealed record OperacaoInformada
{
    public string? Id { get; init; }

    public string? Versao { get; init; }

    public string? Data { get; init; }

    public string? TpDoc { get; init; }

    public string? Crt { get; init; }

    public string? TpRegime { get; init; }

    public string? OpSimpNac { get; init; }

    public string? RegApIbsCbs { get; init; }

    public string? RegApTrib { get; init; }

    public string? TpEnteGov { get; init; }

    public EfetivasInformadas? Efetivas { get; init; }

    public IReadOnlyList<ItemInformado>? Itens { get; init; }
}
