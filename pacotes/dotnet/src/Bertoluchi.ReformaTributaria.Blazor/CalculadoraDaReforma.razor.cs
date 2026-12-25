using System.Globalization;
using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;

namespace Bertoluchi.ReformaTributaria.Blazor;

/// <summary>Calculadora da CBS, do IBS e do Imposto Seletivo; o cálculo roda no navegador de quem usa.</summary>
public sealed partial class CalculadoraDaReforma
{
    private const string Modulo = "./_content/Bertoluchi.ReformaTributaria.Blazor/calculadora-reforma-tributaria.js";

    private readonly CancellationTokenSource _encerramento = new();
    private ElementReference _elemento;
    private IJSObjectReference? _modulo;
    private IJSObjectReference? _ligacao;
    private DotNetObjectReference<CalculadoraDaReforma>? _referencia;
    private bool _descartado;

    /// <summary>Tema; o padrão é Auto.</summary>
    [Parameter]
    public TemaDaCalculadora Tema { get; set; }

    /// <summary>Modo de uso; nulo vale Simples.</summary>
    [Parameter]
    public ModoDaCalculadora? Modo { get; set; }

    /// <summary>NCM ou NBS inicial.</summary>
    [Parameter]
    public string? Codigo { get; set; }

    /// <summary>Valor inicial, em reais.</summary>
    [Parameter]
    public decimal? Valor { get; set; }

    /// <summary>Data inicial do cálculo.</summary>
    [Parameter]
    public DateOnly? Data { get; set; }

    /// <summary>Cor de destaque, em hexadecimal.</summary>
    [Parameter]
    public string? CorDestaque { get; set; }

    /// <summary>Mostra os exemplos prontos.</summary>
    [Parameter]
    public bool Exemplos { get; set; }

    /// <summary>Chamado quando o resultado muda; não é chamado em renderização estática.</summary>
    [Parameter]
    public EventCallback<CalculoRealizado> AoCalcular { get; set; }

    /// <summary>Demais atributos HTML, repassados ao elemento.</summary>
    [Parameter(CaptureUnmatchedValues = true)]
    public IReadOnlyDictionary<string, object>? Outros { get; set; }

    /// <inheritdoc />
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (!firstRender)
        {
            return;
        }

        try
        {
            _modulo = await JS.InvokeAsync<IJSObjectReference>("import", _encerramento.Token, Modulo);
            if (_descartado)
            {
                await Liberar(_modulo);
                return;
            }

            _referencia = DotNetObjectReference.Create(this);
            _ligacao = await _modulo.InvokeAsync<IJSObjectReference>(
                "ligar", _encerramento.Token, _elemento, _referencia, CalculoRealizado.TamanhoMaximo);
            if (_descartado)
            {
                await Desligar(_ligacao);
            }
        }
        catch (Exception falha) when (falha is JSDisconnectedException or OperationCanceledException)
        {
        }
    }

    /// <summary>Recebe o cálculo do JavaScript do componente; não é para uso direto.</summary>
    /// <param name="detalhe">Detalhe do cálculo, em JSON.</param>
    [JSInvokable]
    public Task ReceberCalculo(string detalhe)
    {
        var calculo = _descartado ? null : CalculoRealizado.Ler(detalhe);
        return calculo is null ? Task.CompletedTask : InvokeAsync(() => Avisar(calculo));
    }

    private async Task Avisar(CalculoRealizado calculo)
    {
        try
        {
            await AoCalcular.InvokeAsync(calculo);
        }
        catch (Exception falha)
        {
            await DispatchExceptionAsync(falha);
        }
    }

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        if (_descartado)
        {
            return;
        }

        _descartado = true;
        await _encerramento.CancelAsync();
        if (_ligacao is not null)
        {
            await Desligar(_ligacao);
        }

        if (_modulo is not null)
        {
            await Liberar(_modulo);
        }

        _referencia?.Dispose();
        _encerramento.Dispose();
    }

    private static async Task Desligar(IJSObjectReference ligacao)
    {
        try
        {
            await ligacao.InvokeVoidAsync("desligar");
        }
        catch (Exception falha) when (NavegadorDesconectado(falha))
        {
        }

        await Liberar(ligacao);
    }

    private static async Task Liberar(IJSObjectReference objeto)
    {
        try
        {
            await objeto.DisposeAsync();
        }
        catch (Exception falha) when (NavegadorDesconectado(falha))
        {
        }
    }

    private static bool NavegadorDesconectado(Exception falha) =>
        falha is JSDisconnectedException or OperationCanceledException or ObjectDisposedException;
}
