using System.Globalization;
using Bertoluchi.ReformaTributaria.Blazor;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.JSInterop;

namespace Bertoluchi.ReformaTributaria.Blazor.Testes;

public class CalculadoraTestes
{
    [Fact]
    public async Task Renderiza_estatico_sem_chamar_javascript_e_com_formato_invariante()
    {
        var anterior = CultureInfo.CurrentCulture;
        CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("pt-BR");
        try
        {
            var html = await Renderizar(new Dictionary<string, object?>
            {
                [nameof(Calculadora.Modo)] = "completo",
                [nameof(Calculadora.Codigo)] = "10063021",
                [nameof(Calculadora.Valor)] = 1234.50m,
                [nameof(Calculadora.Data)] = new DateOnly(2027, 1, 5),
                [nameof(Calculadora.CorDestaque)] = "#0a6655",
                [nameof(Calculadora.Exemplos)] = true,
                ["class"] = "caixa",
            });

            Assert.StartsWith("<calculadora-reforma-tributaria", html, StringComparison.Ordinal);
            foreach (var trecho in new[] { "class=\"caixa\"", "tema=\"auto\"", "modo=\"completo\"", "codigo=\"10063021\"", "valor=\"1234.50\"", "data=\"2027-01-05\"", "exemplos" })
            {
                Assert.Contains(trecho, html, StringComparison.Ordinal);
            }
        }
        finally
        {
            CultureInfo.CurrentCulture = anterior;
        }
    }

    [Fact]
    public async Task Omite_o_que_nao_foi_informado()
    {
        var html = await Renderizar([]);

        foreach (var atributo in new[] { "modo", "codigo", "valor", "data", "cor-destaque", "exemplos" })
        {
            Assert.DoesNotContain(atributo + "=", html, StringComparison.Ordinal);
        }

        Assert.DoesNotContain("exemplos", html, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Descarta_sem_ter_criado_nada()
    {
        var calculadora = new Calculadora();

        await calculadora.DisposeAsync();
        await calculadora.DisposeAsync();
        await calculadora.ReceberCalculo("{}");
    }

    private static async Task<string> Renderizar(Dictionary<string, object?> parametros)
    {
        await using var servicos = new ServiceCollection().AddSingleton<IJSRuntime, SemJavaScript>().BuildServiceProvider();
        await using var renderizador = new HtmlRenderer(servicos, NullLoggerFactory.Instance);
        return await renderizador.Dispatcher.InvokeAsync(async () =>
            (await renderizador.RenderComponentAsync<Calculadora>(ParameterView.FromDictionary(parametros))).ToHtmlString());
    }

    private sealed class SemJavaScript : IJSRuntime
    {
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, object?[]? args) => throw new InvalidOperationException(identifier);

        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, CancellationToken cancellationToken, object?[]? args) => throw new InvalidOperationException(identifier);
    }
}
