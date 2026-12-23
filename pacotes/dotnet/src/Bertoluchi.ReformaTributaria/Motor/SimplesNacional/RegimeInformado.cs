using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record RegimeInformado
{
    public int? Crt { get; init; }

    public int? TpRegime { get; init; }

    public int? OpSimpNac { get; init; }

    public int? RegApIbsCbs { get; init; }

    public int? RegApTrib { get; init; }

    public string Descrever(string vocabulario)
    {
        if (vocabulario == SiglaDeDocumento.Nfse)
        {
            return $"opSimpNac={Texto.OuNulo(OpSimpNac)}, regApIBSCBSSN={Texto.OuNulo(RegApIbsCbs)}";
        }

        return TpRegime is null
            ? $"CRT={Texto.OuNulo(Crt)}"
            : $"CRT={Texto.OuNulo(Crt)}, tpRegimeIBSCBS={Texto.OuNulo(TpRegime)}";
    }
}
