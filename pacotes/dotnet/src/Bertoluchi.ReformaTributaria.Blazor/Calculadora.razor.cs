using System.Globalization;
using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;

namespace Bertoluchi.ReformaTributaria.Blazor;

public sealed partial class Calculadora
{
    private const string Modulo = "./_content/Bertoluchi.ReformaTributaria.Blazor/calculadora-reforma-tributaria.js";

    private readonly CancellationTokenSource _encerramento = new();
    private ElementReference _elemento;
    private IJSObjectReference? _modulo;
    private IJSObjectReference? _ligacao;
    private DotNetObjectReference<Calculadora>? _referencia;
    private bool _descartado;

    [Parameter]
    public string Tema { get; set; } = "auto";

    [Parameter]
    public string? Modo { get; set; }

    [Parameter]
    public string? Codigo { get; set; }

    [Parameter]
    public decimal? Valor { get; set; }

    [Parameter]
    public DateOnly? Data { get; set; }

    [Parameter]
    public string? CorDestaque { get; set; }

    [Parameter]
    public bool Exemplos { get; set; }

    [Parameter]
    public EventCallback<CalculoRealizado> AoCalcular { get; set; }

    [Parameter(CaptureUnmatchedValues = true)]
    public IReadOnlyDictionary<string, object>? Outros { get; set; }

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
            _ligacao = await _modulo.InvokeAsync<IJSObjectReference>("ligar", _encerramento.Token, _elemento, _referencia, CalculoRealizado.TamanhoMaximo);
            if (_descartado)
            {
                await Desligar(_ligacao);
            }
        }
        catch (Exception falha) when (falha is JSDisconnectedException or OperationCanceledException)
        {
        }
    }

    [JSInvokable]
    public Task ReceberCalculo(string detalhe)
    {
        var calculo = _descartado ? null : CalculoRealizado.Ler(detalhe);
        return calculo is null ? Task.CompletedTask : InvokeAsync(() => AoCalcular.InvokeAsync(calculo));
    }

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
        catch (Exception falha) when (falha is JSDisconnectedException or OperationCanceledException or ObjectDisposedException)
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
        catch (Exception falha) when (falha is JSDisconnectedException or OperationCanceledException or ObjectDisposedException)
        {
        }
    }
}
