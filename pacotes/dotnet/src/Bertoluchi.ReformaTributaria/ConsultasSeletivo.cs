using System.Diagnostics.CodeAnalysis;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Documento que fundamenta um complemento à base oficial.</summary>
/// <param name="Titulo">Título.</param>
/// <param name="Data">Data.</param>
/// <param name="Url">Endereço.</param>
/// <param name="Trecho">Trecho citado.</param>
public sealed record FonteDoComplemento(string Titulo, string Data, string Url, string? Trecho);

/// <summary>Data em que a cobrança começa.</summary>
/// <param name="Inicio">Início da cobrança.</param>
/// <param name="Situacao">provisoria ou confirmada.</param>
/// <param name="Texto">Explicação da data.</param>
/// <param name="Antes">O que vale antes dela.</param>
/// <param name="Fonte">Documento que a fixa.</param>
public sealed record Cobranca(DateOnly Inicio, string Situacao, string Texto, string Antes, FonteDoComplemento Fonte);

/// <summary>Alíquota do Imposto Seletivo em uma condição específica.</summary>
/// <param name="Condicao">Quando vale.</param>
/// <param name="AdValorem">Percentual em texto.</param>
/// <param name="AdRem">Valor em reais por unidade.</param>
/// <param name="Unidade">Unidade do valor em reais, quando a variante a informa.</param>
/// <param name="Conta">Como o número foi obtido.</param>
/// <param name="Fim">Último dia em que vale.</param>
public sealed record VarianteDoSeletivo(string Condicao, string AdValorem, string? AdRem, string? Unidade, string Conta, DateOnly? Fim);

/// <summary>O que se sabe do Imposto Seletivo de um código.</summary>
/// <param name="Fonte">Documento que o fundamenta.</param>
public abstract record SeletivoDoItem(FonteDoComplemento Fonte);

/// <summary>Alíquota do Imposto Seletivo de um NCM ou NBS.</summary>
/// <param name="AdValorem">Percentual em texto.</param>
/// <param name="AdRem">Valor em reais por unidade.</param>
/// <param name="Unidade">Unidade do valor em reais.</param>
/// <param name="Variantes">Variantes ainda vigentes na data.</param>
/// <param name="Condicao">Ressalva sobre a alíquota.</param>
/// <param name="Fonte">Documento que a fixa.</param>
public sealed record AliquotaDoSeletivo(
    string AdValorem,
    string? AdRem,
    string? Unidade,
    IReadOnlyList<VarianteDoSeletivo> Variantes,
    string? Condicao,
    FonteDoComplemento Fonte) : SeletivoDoItem(Fonte);

/// <summary>Item alcançado pelo Imposto Seletivo sem um percentual fixo.</summary>
/// <param name="Texto">Motivo.</param>
/// <param name="Fonte">Documento que o fundamenta.</param>
public sealed record SemPercentualFixo(string Texto, FonteDoComplemento Fonte) : SeletivoDoItem(Fonte);

public sealed partial class Calculadora
{
    /// <summary>Data em que a cobrança da CBS, do novo IBS e do Imposto Seletivo começa.</summary>
    [SuppressMessage("Performance", "CA1822", Justification = "Consulta de instância, como as demais")]
    public Cobranca Cobranca()
    {
        using var documento = JsonDocument.Parse(Recurso.Ler("complementos.json"));
        var dado = documento.RootElement.GetProperty("cobranca");
        return new Cobranca(
            ConsultaData.Ler(Obrigatorio(dado, "inicio")),
            Obrigatorio(dado, "situacao"),
            Obrigatorio(dado, "texto"),
            Obrigatorio(dado, "antes"),
            Fonte(dado));
    }

    /// <summary>Imposto Seletivo de um NCM ou NBS na data, pelo prefixo mais específico; nulo quando não há.</summary>
    /// <param name="codigo">Código NCM ou NBS, com ou sem ponto.</param>
    /// <param name="data">Data da consulta.</param>
    [SuppressMessage("Performance", "CA1822", Justification = "Consulta de instância, como as demais")]
    public SeletivoDoItem? AliquotaDoSeletivo(string codigo, DateOnly data)
    {
        ArgumentNullException.ThrowIfNull(codigo);
        if (codigo.Length > 20)
        {
            return null;
        }

        var limpo = string.Concat(codigo.Where(c => c != '.' && !char.IsWhiteSpace(c)));
        if (limpo.Length is < 2 or > 9 || limpo.AsSpan().IndexOfAnyExceptInRange('0', '9') >= 0)
        {
            return null;
        }

        var nomenclatura = limpo.Length == 9 ? "nbs" : "ncm";
        var dia = ConsultaData.Texto(data);
        using var documento = JsonDocument.Parse(Recurso.Ler("complementos.json"));
        var tamanho = 0;
        SeletivoDoItem? achado = null;
        foreach (var linha in documento.RootElement.GetProperty("seletivo").EnumerateArray())
        {
            if (Opcional(linha, nomenclatura) is { } prefixo && prefixo.Length > tamanho && Casa(linha, prefixo, limpo, dia))
            {
                tamanho = prefixo.Length;
                achado = DaLinha(linha, dia);
            }
        }

        if (nomenclatura == "ncm")
        {
            foreach (var linha in documento.RootElement.GetProperty("seletivoSemPercentualFixo").EnumerateArray())
            {
                foreach (var item in linha.GetProperty("ncm").EnumerateArray())
                {
                    var prefixo = item.GetString()!;
                    if (prefixo.Length > tamanho && Casa(linha, prefixo, limpo, dia))
                    {
                        tamanho = prefixo.Length;
                        achado = new SemPercentualFixo(Obrigatorio(linha, "texto"), Fonte(linha));
                    }
                }
            }
        }

        return achado;
    }

    private static string? Opcional(JsonElement objeto, string nome) =>
        objeto.TryGetProperty(nome, out var valor) && valor.ValueKind == JsonValueKind.String ? valor.GetString() : null;

    private static string Obrigatorio(JsonElement objeto, string nome) => objeto.GetProperty(nome).GetString()!;

    private static FonteDoComplemento Fonte(JsonElement objeto)
    {
        var fonte = objeto.GetProperty("fonte");
        return new FonteDoComplemento(
            Obrigatorio(fonte, "titulo"), Obrigatorio(fonte, "data"), Obrigatorio(fonte, "url"), Opcional(fonte, "trecho"));
    }

    private static bool Casa(JsonElement linha, string prefixo, string codigo, string dia) =>
        codigo.StartsWith(prefixo, StringComparison.Ordinal)
        && string.CompareOrdinal(Obrigatorio(linha, "inicio"), dia) <= 0
        && (Opcional(linha, "fim") is not { } fim || string.CompareOrdinal(dia, fim) <= 0)
        && !(linha.TryGetProperty("excecoes", out var excecoes)
            && excecoes.EnumerateArray().Any(e => codigo.StartsWith(e.GetString()!, StringComparison.Ordinal)));

    private static AliquotaDoSeletivo DaLinha(JsonElement linha, string dia)
    {
        var variantes = new List<VarianteDoSeletivo>();
        if (linha.TryGetProperty("variantes", out var lista))
        {
            foreach (var v in lista.EnumerateArray())
            {
                var fim = Opcional(v, "fim");
                if (fim is null || string.CompareOrdinal(dia, fim) <= 0)
                {
                    variantes.Add(new VarianteDoSeletivo(
                        Obrigatorio(v, "condicao"),
                        Obrigatorio(v, "adValorem"),
                        Opcional(v, "adRem"),
                        Opcional(v, "unidade"),
                        Obrigatorio(v, "conta"),
                        fim is null ? null : ConsultaData.Ler(fim)));
                }
            }
        }

        return new AliquotaDoSeletivo(
            Obrigatorio(linha, "adValorem"),
            Opcional(linha, "adRem"),
            Opcional(linha, "unidade"),
            variantes,
            Opcional(linha, "condicao"),
            Fonte(linha));
    }
}
