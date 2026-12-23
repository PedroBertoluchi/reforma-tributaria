using System.Globalization;

namespace Bertoluchi.ReformaTributaria.Motor.BaseDeCalculo;

internal static class BaseDeMercadorias
{
    public const string RotaCbsIbs = "/api/calculadora/base-calculo/cbs-ibs-mercadorias";
    public const string RotaSeletivo = "/api/calculadora/base-calculo/is-mercadorias";

    private sealed record CampoExtinto(string Campo, string Nome);

    private sealed record Extincao(int Ano, CampoExtinto[] Campos);

    private sealed record RegraDaBase(
        string[] Somam, string[] Subtraem, int AnoInicial, string MensagemDoAno, Extincao[] Extintos);

    private sealed record ValoresInformados(Dictionary<string, DecimalExato> Valores, HashSet<string> Nulos);

    private static readonly Extincao PisECofins = new(
        Vigencia.AnoDoFimDoPisCofins,
        [
            new(CamposDaEntrada.Pis, "PIS"), new(CamposDaEntrada.PisDeImportacao, "PIS Importação"),
            new(CamposDaEntrada.Cofins, "COFINS"), new(CamposDaEntrada.CofinsDeImportacao, "COFINS Importação"),
        ]);

    private static readonly Extincao IcmsEIss = new(
        Vigencia.AnoDoFimDoIcmsIss, [new(CamposDaEntrada.Icms, "ICMS"), new(CamposDaEntrada.Iss, "ISS")]);

    private static readonly RegraDaBase CbsIbs = new(
        [
            CamposDaEntrada.ValorDoBem, CamposDaEntrada.AjusteDeAcrescimos, CamposDaEntrada.Juros,
            CamposDaEntrada.Multas, CamposDaEntrada.Encargos, CamposDaEntrada.Frete, CamposDaEntrada.ImpostoSeletivo,
            CamposDaEntrada.OutrosTributos, CamposDaEntrada.DemaisImportancias,
        ],
        [
            CamposDaEntrada.Cosip, CamposDaEntrada.Ipi, CamposDaEntrada.DescontoIncondicional, CamposDaEntrada.Pis,
            CamposDaEntrada.PisDeImportacao, CamposDaEntrada.Cofins, CamposDaEntrada.CofinsDeImportacao,
            CamposDaEntrada.Icms, CamposDaEntrada.Iss,
        ],
        2026,
        "Para CBS/IBS, o ano do fato gerador deve ser 2026 ou superior",
        [PisECofins, IcmsEIss]);

    private static readonly RegraDaBase Seletivo = new(
        [
            CamposDaEntrada.ValorDoBem, CamposDaEntrada.AjusteDeAcrescimos, CamposDaEntrada.Juros,
            CamposDaEntrada.Multas, CamposDaEntrada.Encargos, CamposDaEntrada.FreteCobrado,
            CamposDaEntrada.OutrosTributos, CamposDaEntrada.DemaisImportancias,
        ],
        [
            CamposDaEntrada.Cosip, CamposDaEntrada.Ipi, CamposDaEntrada.DescontoIncondicional,
            CamposDaEntrada.Bonificacao, CamposDaEntrada.DevolucaoDeVendas, CamposDaEntrada.Icms, CamposDaEntrada.Iss,
        ],
        2027,
        "Para IS, o ano do fato gerador deve ser 2027 ou superior",
        [IcmsEIss]);

    public static BaseMercadoriaCalculada CalcularCbsIbs(Nucleo nucleo, ObjetoDeEntrada entrada) =>
        Calcular(nucleo, entrada, CbsIbs);

    public static BaseMercadoriaCalculada CalcularSeletivo(Nucleo nucleo, ObjetoDeEntrada entrada) =>
        Calcular(nucleo, entrada, Seletivo);

    private static BaseMercadoriaCalculada Calcular(Nucleo nucleo, ObjetoDeEntrada entrada, RegraDaBase regra)
    {
        var ano = entrada.Inteiro(CamposDaEntrada.AnoFatoGerador);
        entrada.Obrigatorio(CamposDaEntrada.AnoFatoGerador, ano);
        if (ano <= 0)
        {
            entrada.Recusar(CamposDaEntrada.AnoFatoGerador, "deve ser maior que 0");
        }

        var informados = LerValores(entrada, [.. regra.Somam, .. regra.Subtraem]);
        entrada.Validacao.Concluir();
        if (ano < regra.AnoInicial)
        {
            throw nucleo.CampoInvalido(regra.MensagemDoAno);
        }

        foreach (var extincao in regra.Extintos)
        {
            RecusarExtintos(nucleo, extincao, ano!.Value, informados);
        }

        if (informados.Nulos.Count > 0)
        {
            throw ErroDeCalculo.Interno("");
        }

        return new BaseMercadoriaCalculada { BaseCalculo = Compor(nucleo, regra, informados.Valores) };
    }

    private static ValoresInformados LerValores(ObjetoDeEntrada entrada, string[] campos)
    {
        var valores = new Dictionary<string, DecimalExato>(StringComparer.Ordinal);
        var nulos = new HashSet<string>(StringComparer.Ordinal);
        foreach (var campo in campos)
        {
            var valor = entrada.NaoNegativo(campo);
            if (valor is null && entrada.Elemento.TryGetProperty(campo, out _))
            {
                nulos.Add(campo);
            }

            valores[campo] = valor ?? DecimalExato.Zero;
        }

        return new ValoresInformados(valores, nulos);
    }

    private static void RecusarExtintos(Nucleo nucleo, Extincao extincao, long ano, ValoresInformados informados)
    {
        if (extincao.Campos.Any(extinto => informados.Nulos.Contains(extinto.Campo)))
        {
            throw ErroDeCalculo.Interno("");
        }

        var recusados = extincao.Campos
            .Where(extinto => ano >= extincao.Ano && informados.Valores[extinto.Campo].Sinal != 0)
            .Select(extinto => extinto.Nome)
            .Order(StringComparer.Ordinal)
            .ToList();
        if (recusados.Count > 0)
        {
            var aPartirDe = extincao.Ano.ToString(CultureInfo.InvariantCulture);
            throw nucleo.CampoInvalido(
                $"Os seguintes campos não podem ser informados a partir de {aPartirDe}: "
                + string.Join(", ", recusados));
        }
    }

    private static DecimalExato Compor(Nucleo nucleo, RegraDaBase regra, Dictionary<string, DecimalExato> valores)
    {
        var somados = regra.Somam.Aggregate(DecimalExato.Zero, (soma, campo) => soma + valores[campo]);
        var baseDeCalculo = regra.Subtraem.Aggregate(somados, (saldo, campo) => saldo - valores[campo]);
        return baseDeCalculo.Sinal >= 0
            ? baseDeCalculo
            : throw nucleo.CampoInvalido(
                "Base de cálculo não pode ser negativa. A soma dos valores que não integram a base é maior que a "
                + "soma dos valores que integram a base.");
    }
}
