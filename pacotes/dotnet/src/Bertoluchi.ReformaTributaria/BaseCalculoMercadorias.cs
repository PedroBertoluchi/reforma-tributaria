using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal static class BaseCalculoMercadorias
{
    private static readonly string[] CamposCibs =
    [
        "valorBem", "ajusteAcrescimos", "juros", "multas", "encargos", "frete", "impostoSeletivo", "outrosTributos",
        "demaisImportancias", "cosip", "ipi", "descontoIncondicional", "pis", "pisImportacao", "cofins",
        "cofinsImportacao", "icms", "iss",
    ];

    private static readonly string[] CamposIs =
    [
        "valorBem", "ajusteAcrescimos", "juros", "multas", "encargos", "freteCobrado", "outrosTributos",
        "demaisImportancias", "cosip", "ipi", "descontoIncondicional", "bonificacao", "devolucaoVendas", "icms", "iss",
    ];

    public static void Cibs(Nucleo nucleo, Objeto e, Utf8JsonWriter s) =>
        Calcular(nucleo, e, s, CamposCibs, 9, 2026, "Para CBS/IBS, o ano do fato gerador deve ser 2026 ou superior",
            [(2027, [("pis", "PIS"), ("pisImportacao", "PIS Importação"), ("cofins", "COFINS"), ("cofinsImportacao", "COFINS Importação")]),
             (2033, [("icms", "ICMS"), ("iss", "ISS")])]);

    public static void Is(Nucleo nucleo, Objeto e, Utf8JsonWriter s) =>
        Calcular(nucleo, e, s, CamposIs, 8, 2027, "Para IS, o ano do fato gerador deve ser 2027 ou superior",
            [(2033, [("icms", "ICMS"), ("iss", "ISS")])]);

    private static void Calcular(
        Nucleo nucleo, Objeto e, Utf8JsonWriter s, string[] campos, int quantosSomam, int anoInicial, string mensagemAno,
        (int Ano, (string Campo, string Nome)[] Campos)[] extintos)
    {
        var ano = e.Inteiro("anoFatoGerador");
        e.Obrigatorio("anoFatoGerador", ano);
        if (ano <= 0)
        {
            e.Violar("anoFatoGerador", "deve ser maior que 0");
        }

        var nulos = new HashSet<string>(StringComparer.Ordinal);
        var valores = campos.ToDictionary(
            c => c,
            c =>
            {
                var lido = e.NaoNegativo(c);
                if (lido is null && e.Elemento.TryGetProperty(c, out _))
                {
                    nulos.Add(c);
                }

                return lido ?? DecimalExato.Zero;
            },
            StringComparer.Ordinal);
        e.Validacao.Concluir();
        if (ano < anoInicial)
        {
            throw nucleo.CampoInvalido(mensagemAno);
        }

        foreach (var (extincao, lista) in extintos)
        {
            if (lista.Any(c => nulos.Contains(c.Campo)))
            {
                throw ErroDeCalculo.NaoPrevisto("", 500);
            }

            var informados = lista.Where(c => ano >= extincao && valores[c.Campo].Sinal != 0)
                .Select(c => c.Nome).Order(StringComparer.Ordinal).ToList();
            if (informados.Count > 0)
            {
                throw nucleo.CampoInvalido(string.Create(
                    CultureInfo.InvariantCulture,
                    $"Os seguintes campos não podem ser informados a partir de {extincao}: {string.Join(", ", informados)}"));
            }
        }

        if (nulos.Count > 0)
        {
            throw ErroDeCalculo.NaoPrevisto("", 500);
        }

        var baseCalculo = DecimalExato.Zero;
        for (var i = 0; i < campos.Length; i++)
        {
            baseCalculo = i < quantosSomam ? baseCalculo + valores[campos[i]] : baseCalculo - valores[campos[i]];
        }

        if (baseCalculo.Sinal < 0)
        {
            throw nucleo.CampoInvalido(
                "Base de cálculo não pode ser negativa. A soma dos valores que não integram a base é maior que a soma dos valores que integram a base.");
        }

        s.WriteStartObject();
        s.Numero("baseCalculo", baseCalculo);
        s.WriteEndObject();
    }
}
