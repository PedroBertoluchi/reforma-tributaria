using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record EnquadramentoDeRegime : LinhaVigente
{
    public required string Vocabulario { get; init; }

    public required int? Crt { get; init; }

    public required int? TpRegime { get; init; }

    public required int? OpSimpNac { get; init; }

    public required int? RegApIbsCbs { get; init; }

    public required string RegimeDeApuracaoId { get; init; }

    public static Func<JsonElement[], EnquadramentoDeRegime> Leitor(Cabecalho cabecalho)
    {
        var vocabulario = cabecalho.Texto("vocabularioRegime");
        var crt = cabecalho.InteiroOpcional("crt");
        var tpRegime = cabecalho.InteiroOpcional("tpregimeibscbs");
        var opSimpNac = cabecalho.InteiroOpcional("opsimpnac");
        var regApIbsCbs = cabecalho.InteiroOpcional("regapibscbssn");
        var regimeDeApuracaoId = cabecalho.Texto("rasnId");
        var periodo = cabecalho.Periodo();
        return celulas => new EnquadramentoDeRegime
        {
            Vocabulario = vocabulario(celulas),
            Crt = crt(celulas),
            TpRegime = tpRegime(celulas),
            OpSimpNac = opSimpNac(celulas),
            RegApIbsCbs = regApIbsCbs(celulas),
            RegimeDeApuracaoId = regimeDeApuracaoId(celulas),
            Periodo = periodo(celulas),
        };
    }
}
