using System.Globalization;
using Bertoluchi.ReformaTributaria.Blazor;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.JSInterop;

namespace Bertoluchi.ReformaTributaria.Blazor.Testes;

public class CalculadoraDaReformaTestes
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
                [nameof(CalculadoraDaReforma.Modo)] = ModoDaCalculadora.Completo,
                [nameof(CalculadoraDaReforma.Codigo)] = "10063021",
                [nameof(CalculadoraDaReforma.Valor)] = 1234.50m,
                [nameof(CalculadoraDaReforma.Data)] = new DateOnly(2027, 1, 5),
                [nameof(CalculadoraDaReforma.CorDestaque)] = "#0a6655",
                [nameof(CalculadoraDaReforma.Exemplos)] = true,
                ["class"] = "caixa",
            });

            Assert.StartsWith("<calculadora-reforma-tributaria", html, StringComparison.Ordinal);
            string[] esperados =
            [
                "class=\"caixa\"",
                "tema=\"auto\"",
                "modo=\"completo\"",
                "codigo=\"10063021\"",
                "valor=\"1234.50\"",
                "data=\"2027-01-05\"",
                "exemplos",
            ];
            foreach (var trecho in esperados)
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

    [Theory]
    [InlineData(TemaDaCalculadora.Claro, ModoDaCalculadora.Simples, "tema=\"claro\"", "modo=\"simples\"")]
    [InlineData(TemaDaCalculadora.Escuro, ModoDaCalculadora.Completo, "tema=\"escuro\"", "modo=\"completo\"")]
    public async Task Escreve_tema_e_modo_como_o_elemento_espera(
        TemaDaCalculadora tema, ModoDaCalculadora modo, string temaEscrito, string modoEscrito)
    {
        var html = await Renderizar(new Dictionary<string, object?>
        {
            [nameof(CalculadoraDaReforma.Tema)] = tema,
            [nameof(CalculadoraDaReforma.Modo)] = modo,
        });

        Assert.Contains(temaEscrito, html, StringComparison.Ordinal);
        Assert.Contains(modoEscrito, html, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Descarta_sem_ter_criado_nada()
    {
        var calculadora = new CalculadoraDaReforma();

        await calculadora.DisposeAsync();
        await calculadora.DisposeAsync();
        await calculadora.ReceberCalculo("{}");
    }

    [Fact]
    public async Task Entrega_ao_Blazor_a_excecao_de_AoCalcular()
    {
        var registro = new RegistroDeFalhas();
        await using var servicos = new ServiceCollection()
            .AddSingleton<IJSRuntime, SemJavaScript>()
            .AddSingleton<IErrorBoundaryLogger>(registro)
            .BuildServiceProvider();
        await using var renderizador = new HtmlRenderer(servicos, NullLoggerFactory.Instance);
        var falha = new InvalidOperationException("gravação recusada");
        Action<CalculoRealizado> registrar = _ => throw falha;
        CalculadoraDaReforma? calculadora = null;
        RenderFragment conteudo = montagem =>
        {
            montagem.OpenComponent<CalculadoraDaReforma>(0);
            montagem.AddComponentParameter(
                1, nameof(CalculadoraDaReforma.AoCalcular), new EventCallback<CalculoRealizado>(null, registrar));
            montagem.AddComponentReferenceCapture(2, criada => calculadora = (CalculadoraDaReforma)criada);
            montagem.CloseComponent();
        };

        await renderizador.Dispatcher.InvokeAsync(async () =>
        {
            var vista = ParameterView.FromDictionary(
                new Dictionary<string, object?> { [nameof(ErrorBoundary.ChildContent)] = conteudo });
            await renderizador.RenderComponentAsync<ErrorBoundary>(vista);
            await calculadora!.ReceberCalculo("{\"resumo\":{}}");
        });

        Assert.Same(falha, registro.Falha);
    }

    private static async Task<string> Renderizar(Dictionary<string, object?> parametros)
    {
        await using var servicos = new ServiceCollection()
            .AddSingleton<IJSRuntime, SemJavaScript>()
            .BuildServiceProvider();
        await using var renderizador = new HtmlRenderer(servicos, NullLoggerFactory.Instance);
        return await renderizador.Dispatcher.InvokeAsync(async () =>
        {
            var vista = ParameterView.FromDictionary(parametros);
            return (await renderizador.RenderComponentAsync<CalculadoraDaReforma>(vista)).ToHtmlString();
        });
    }

    private sealed class RegistroDeFalhas : IErrorBoundaryLogger
    {
        public Exception? Falha { get; private set; }

        public ValueTask LogErrorAsync(Exception exception)
        {
            Falha = exception;
            return ValueTask.CompletedTask;
        }
    }

    private sealed class SemJavaScript : IJSRuntime
    {
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, object?[]? args) =>
            throw new InvalidOperationException(identifier);

        public ValueTask<TValue> InvokeAsync<TValue>(
            string identifier, CancellationToken cancellationToken, object?[]? args) =>
            throw new InvalidOperationException(identifier);
    }
}
