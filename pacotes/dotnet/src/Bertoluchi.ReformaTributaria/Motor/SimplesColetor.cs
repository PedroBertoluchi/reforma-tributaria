using System.Globalization;
using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed partial class SimplesProcessamento
{
    private const string DescricaoValor = "até 13 dígitos inteiros e até 2 casas decimais, sem notação científica (ex.: 1000.00)";

    private string _estado = "CALCULADO";
    private readonly JsonArray _erros = [];

    private string Ponteiro(string? campo)
    {
        var item = "#/itens/" + _indice.ToString(CultureInfo.InvariantCulture);
        return campo is null ? item : item + "/" + campo;
    }

    private void NoPonteiro(string codigo, string ponteiro, string detalhe)
    {
        if (_estado == "CALCULADO")
        {
            _estado = "INCONSISTENCIA_ENTRADA";
        }

        _erros.Add((JsonNode)_contexto.Catalogo.Erro(codigo, ponteiro, detalhe));
    }

    private void Erro(string codigo, string campo, string detalhe) => NoPonteiro(codigo, Ponteiro(campo), detalhe);

    private bool Nomenclatura(SimplesFalha? falha)
    {
        if (falha is null)
        {
            return true;
        }

        NoPonteiro(falha.Codigo, Ponteiro(falha.Campo), falha.Mensagem);
        return false;
    }

    private DecimalExato? Converter(string valor, string campo, string codigo, int inteiros, int casas, string descricao)
    {
        var lido = SimplesLinhas.Converter(valor, inteiros, casas, descricao, out var detalhe);
        if (lido is null)
        {
            Erro(codigo, campo, detalhe);
        }

        return lido;
    }

    private DecimalExato? Valor(string? texto, string campo, string ausente, string invalido)
    {
        if (SimplesTexto.Informado(texto) is { } v)
        {
            return Converter(v, campo, invalido, 13, 2, DescricaoValor);
        }

        Erro(ausente, campo, "O campo é obrigatório e não foi informado.");
        return null;
    }

    private void SeletivoNaoAdmitido(string? texto)
    {
        if (SimplesTexto.Informado(texto) is { } v
            && Converter(v, "valorImpostoSeletivo", "VSN-003", 13, 2, DescricaoValor) is { Sinal: not 0 })
        {
            Erro("VSN-035", "valorImpostoSeletivo",
                $"O documento não tem Imposto Seletivo: o valor deve ser zero ou não ser informado, recebido: '{v}'.");
        }
    }

    private DecimalExato? Aliquota(string? texto, bool exigida, string campo, string ausente, string invalido)
    {
        if (SimplesTexto.Informado(texto) is { } v)
        {
            return Converter(v, campo, invalido, 3, 34, SimplesLinhas.Descricao);
        }

        if (exigida)
        {
            Erro(ausente, campo, "A alíquota é exigida para o cálculo do item e não foi informada.");
        }

        return null;
    }
}
