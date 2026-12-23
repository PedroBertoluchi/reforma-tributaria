using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record TipoDeReceita : LinhaVigente
{
    public required string Codigo { get; init; }

    public required string Descricao { get; init; }

    public required string? Vocabulario { get; init; }

    public required DecimalExato Fator { get; init; }

    public required bool CompoeReceita { get; init; }

    public required bool SeletivoCompoeReceita { get; init; }

    public required bool PendenteSuspenso { get; init; }

    public required bool ExigeAliquota { get; init; }

    public required bool VedadoNaoTributavel { get; init; }

    public static Func<JsonElement[], TipoDeReceita> Leitor(Cabecalho cabecalho)
    {
        var codigo = cabecalho.Texto("cd");
        var descricao = cabecalho.Texto("descricao");
        var vocabulario = cabecalho.TextoOpcional("vocabularioRegime");
        var fator = cabecalho.Numero("fatorReceita");
        var compoeReceita = cabecalho.Logico("inCompoeReceita");
        var seletivoCompoeReceita = cabecalho.Logico("inIsCompoeReceita");
        var pendenteSuspenso = cabecalho.Logico("inPendenteSuspenso");
        var exigeAliquota = cabecalho.Logico("inExigeAliquota");
        var vedadoNaoTributavel = cabecalho.Logico("inVedadoNaoTributavel");
        var periodo = cabecalho.Periodo();
        return celulas => new TipoDeReceita
        {
            Codigo = codigo(celulas),
            Descricao = descricao(celulas),
            Vocabulario = vocabulario(celulas),
            Fator = fator(celulas),
            CompoeReceita = compoeReceita(celulas),
            SeletivoCompoeReceita = seletivoCompoeReceita(celulas),
            PendenteSuspenso = pendenteSuspenso(celulas),
            ExigeAliquota = exigeAliquota(celulas),
            VedadoNaoTributavel = vedadoNaoTributavel(celulas),
            Periodo = periodo(celulas),
        };
    }
}
