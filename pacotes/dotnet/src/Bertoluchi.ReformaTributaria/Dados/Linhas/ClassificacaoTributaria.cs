using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record ClassificacaoTributaria : LinhaVigente
{
    public required string Id { get; init; }

    public required string Codigo { get; init; }

    public required string Situacao { get; init; }

    public required string TipoDeAliquota { get; init; }

    public required string MemoriaDeCalculo { get; init; }

    public required string? Nomenclatura { get; init; }

    public required string TipoDeReceita { get; init; }

    public required bool MonofasiaPadrao { get; init; }

    public required bool MonofasiaRetida { get; init; }

    public required bool MonofasiaComRetencao { get; init; }

    public required bool DiferimentoMonofasico { get; init; }

    public static Func<JsonElement[], ClassificacaoTributaria> Leitor(Cabecalho cabecalho)
    {
        var id = cabecalho.Texto("id");
        var codigo = cabecalho.Texto("codigo");
        var situacao = cabecalho.Texto("situacao");
        var tipoDeAliquota = cabecalho.Texto("tipoAliquota");
        var memoriaDeCalculo = cabecalho.Texto("memoriaCalculo");
        var nomenclatura = cabecalho.TextoOpcional("nomenclatura");
        var tipoDeReceita = cabecalho.Texto("tpRBSN");
        var monofasiaPadrao = cabecalho.Logico("gMonoPadrao");
        var monofasiaRetida = cabecalho.Logico("gMonoRet");
        var monofasiaComRetencao = cabecalho.Logico("gMonoReten");
        var diferimentoMonofasico = cabecalho.Logico("gMonoDif");
        var periodo = cabecalho.Periodo();
        return celulas => new ClassificacaoTributaria
        {
            Id = id(celulas),
            Codigo = codigo(celulas),
            Situacao = situacao(celulas),
            TipoDeAliquota = tipoDeAliquota(celulas),
            MemoriaDeCalculo = memoriaDeCalculo(celulas),
            Nomenclatura = nomenclatura(celulas),
            TipoDeReceita = tipoDeReceita(celulas),
            MonofasiaPadrao = monofasiaPadrao(celulas),
            MonofasiaRetida = monofasiaRetida(celulas),
            MonofasiaComRetencao = monofasiaComRetencao(celulas),
            DiferimentoMonofasico = diferimentoMonofasico(celulas),
            Periodo = periodo(celulas),
        };
    }
}
