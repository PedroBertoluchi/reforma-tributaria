namespace Bertoluchi.ReformaTributaria;

internal sealed record Periodo(string Inicio, string? Fim);

internal abstract record LinhaVigente
{
    public required Periodo Periodo { get; init; }

    public bool Vigente(string data) => Vigencia.Contem(Periodo.Inicio, Periodo.Fim, data);
}
