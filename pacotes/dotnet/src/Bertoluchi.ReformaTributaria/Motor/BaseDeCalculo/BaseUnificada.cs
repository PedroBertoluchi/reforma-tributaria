using System.Globalization;

namespace Bertoluchi.ReformaTributaria.Motor.BaseDeCalculo;

internal sealed record BasesUnificadas(DecimalExato Rg, DecimalExato Seletivo, DecimalExato Sn, List<string> Avisos);

internal static class BaseUnificada
{
    public const string Rota = "/api/calculadora/base-calculo/base-calculo-unificada";
    public const string Bem = "BEM";
    public const string Servico = "SERVICO";

    private const long ModeloDaNfe = 55;
    private const long ModeloDaNfce = 65;
    private const int UltimoAnoDoPisCofins = Vigencia.AnoDoFimDoPisCofins - 1;
    private const int UltimoAnoDoIcmsIss = Vigencia.AnoDoFimDoIcmsIss - 1;

    [Flags]
    private enum BasesAfetadas
    {
        Nenhuma = 0,
        Rg = 1,
        Seletivo = 2,
        Sn = 4,
        RgESeletivo = Rg | Seletivo,
        RgESn = Rg | Sn,
        Todas = Rg | Seletivo | Sn,
    }

    private sealed record RegraDoComponente(string Campo, int Sinal, BasesAfetadas Bases)
    {
        public int Inicio { get; init; } = 2026;

        public int Fim { get; init; } = 2033;

        public bool SoNaNfe { get; init; }

        public string? Natureza { get; init; }
    }

    private static readonly RegraDoComponente[] Regras =
    [
        new(CamposDaEntrada.ValorDosProdutos, 1, BasesAfetadas.Todas),
        new(CamposDaEntrada.FreteDaNota, 1, BasesAfetadas.Todas),
        new(CamposDaEntrada.SeguroDaNota, 1, BasesAfetadas.Todas),
        new(CamposDaEntrada.OutrasDespesasDaNota, 1, BasesAfetadas.Todas),
        new(CamposDaEntrada.ImpostoDeImportacaoDaNota, 1, BasesAfetadas.RgESeletivo)
            { SoNaNfe = true, Natureza = Bem },
        new(CamposDaEntrada.ImpostoSeletivoDaNota, 1, BasesAfetadas.RgESn) { Inicio = 2027 },
        new(CamposDaEntrada.DescontoDaNota, -1, BasesAfetadas.Todas),
        new(CamposDaEntrada.PisDaNota, -1, BasesAfetadas.RgESeletivo) { Fim = UltimoAnoDoPisCofins },
        new(CamposDaEntrada.CofinsDaNota, -1, BasesAfetadas.RgESeletivo) { Fim = UltimoAnoDoPisCofins },
        new(CamposDaEntrada.IcmsDaNota, -1, BasesAfetadas.RgESeletivo)
            { Fim = UltimoAnoDoIcmsIss, Natureza = Bem },
        new(CamposDaEntrada.IcmsDoDestino, -1, BasesAfetadas.RgESeletivo)
            { Fim = UltimoAnoDoIcmsIss, SoNaNfe = true, Natureza = Bem },
        new(CamposDaEntrada.FcpDaNota, -1, BasesAfetadas.RgESeletivo)
            { Fim = UltimoAnoDoIcmsIss, Natureza = Bem },
        new(CamposDaEntrada.FcpDoDestino, -1, BasesAfetadas.RgESeletivo)
            { Fim = UltimoAnoDoIcmsIss, SoNaNfe = true, Natureza = Bem },
        new(CamposDaEntrada.IcmsMonofasicoDaNota, -1, BasesAfetadas.RgESeletivo)
            { Fim = UltimoAnoDoIcmsIss, Natureza = Bem },
        new(CamposDaEntrada.IssDaNota, -1, BasesAfetadas.RgESeletivo)
            { Fim = UltimoAnoDoIcmsIss, Natureza = Servico },
    ];

    public static readonly string[] Campos = [.. Regras.Select(regra => regra.Campo)];

    public static bool ExigeNatureza(string campo) =>
        Regras.Any(regra => regra.Campo == campo && regra.Natureza is not null);

    public static BaseUnificadaCalculada Calcular(Nucleo nucleo, ObjetoDeEntrada entrada)
    {
        var ano = entrada.Inteiro(CamposDaEntrada.AnoFatoGerador);
        var natureza = LerNatureza(entrada.Texto(CamposDaEntrada.Natureza));
        var documento = entrada.Inteiro(CamposDaEntrada.TipoDoDocumentoFiscal);
        entrada.Obrigatorio(CamposDaEntrada.AnoFatoGerador, ano);
        entrada.Obrigatorio(CamposDaEntrada.Natureza, natureza);
        entrada.Obrigatorio(CamposDaEntrada.TipoDoDocumentoFiscal, documento);
        var componentes = entrada with { Prefixo = CamposDaEntrada.Componentes + "." };
        var valores = Campos.Select(campo => componentes.NaoNegativo(campo)).ToArray();
        entrada.Validacao.Concluir();
        var bases = Somar(nucleo, ano!.Value, documento, natureza, valores);
        return new BaseUnificadaCalculada
        {
            Avisos = bases.Avisos,
            BaseIS = bases.Seletivo.ComEscala(2),
            BaseRG = bases.Rg.ComEscala(2),
            BaseSN = bases.Sn.ComEscala(2),
        };
    }

    public static BasesUnificadas Somar(
        Nucleo nucleo, long ano, long? documento, string? natureza, IReadOnlyList<DecimalExato?> valores)
    {
        if (documento is not { } modelo || modelo is not (ModeloDaNfe or ModeloDaNfce))
        {
            throw nucleo.CampoInvalido("Tipo de documento deve ser 55 (NF-e) ou 65 (NFC-e)");
        }

        DecimalExato regimeGeral = default, seletivo = default, simples = default;
        var avisos = new List<string>();
        foreach (var (indice, regra) in Regras.Index())
        {
            if (valores[indice] is not { Sinal: not 0 } valor)
            {
                continue;
            }

            if (MotivoParaIgnorar(regra, ano, modelo, natureza) is { } motivo)
            {
                avisos.Add($"Campo {regra.Campo} não compõe as bases {motivo} e foi ignorado no cálculo");
                continue;
            }

            var parcela = regra.Sinal > 0 ? valor : DecimalExato.Zero - valor;
            regimeGeral += regra.Bases.HasFlag(BasesAfetadas.Rg) ? parcela : default;
            seletivo += regra.Bases.HasFlag(BasesAfetadas.Seletivo) ? parcela : default;
            simples += regra.Bases.HasFlag(BasesAfetadas.Sn) ? parcela : default;
        }

        avisos.Sort(StringComparer.Ordinal);
        return new BasesUnificadas(regimeGeral, seletivo, simples, avisos);
    }

    private static string? LerNatureza(string? texto) => texto?.ToUpperInvariant() switch
    {
        Bem => Bem,
        Servico or "SERVIÇO" => Servico,
        _ => null,
    };

    private static string? MotivoParaIgnorar(RegraDoComponente regra, long ano, long documento, string? natureza)
    {
        if (ano < regra.Inicio || ano > regra.Fim)
        {
            return string.Create(
                CultureInfo.InvariantCulture,
                $"para o ano {ano} (vigência {regra.Inicio}–{regra.Fim})");
        }

        if (regra.Natureza is not null && regra.Natureza != natureza)
        {
            return $"para a natureza {natureza} (aplicável apenas a {regra.Natureza})";
        }

        return regra.SoNaNfe && documento != ModeloDaNfe
            ? string.Create(CultureInfo.InvariantCulture, $"para o documento modelo {documento}")
            : null;
    }
}
