using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Documento que fundamenta um complemento à base oficial.</summary>
/// <param name="Titulo">Nome do documento.</param>
/// <param name="Data">Data da publicação.</param>
/// <param name="Url">Endereço da publicação.</param>
/// <param name="Trecho">Passagem citada do documento; nulo quando não há citação.</param>
public sealed record FonteDoComplemento(string Titulo, string Data, string Url, string? Trecho);

/// <summary>Grau de certeza da data de início da cobrança.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<SituacaoDaCobranca>))]
public enum SituacaoDaCobranca
{
    /// <summary>A data ainda pode mudar.</summary>
    [JsonStringEnumMemberName("provisoria")]
    Provisoria,

    /// <summary>A data está fixada.</summary>
    [JsonStringEnumMemberName("confirmada")]
    Confirmada,
}

/// <summary>Data em que a cobrança começa.</summary>
/// <param name="Inicio">Primeiro dia cobrado.</param>
/// <param name="Situacao">Se a data é provisória ou confirmada.</param>
/// <param name="Texto">Explicação da data.</param>
/// <param name="Antes">O que vale antes dela.</param>
/// <param name="Fonte">Documento que a fixa.</param>
public sealed record Cobranca(
    DateOnly Inicio, SituacaoDaCobranca Situacao, string Texto, string Antes, FonteDoComplemento Fonte);

/// <summary>Alíquota do Imposto Seletivo em uma condição específica.</summary>
/// <param name="Condicao">Hipótese em que a alíquota se aplica.</param>
/// <param name="AdValorem">Percentual sobre o valor.</param>
/// <param name="AdRem">Valor em reais por unidade.</param>
/// <param name="Unidade">Unidade do valor em reais, quando a variante a informa.</param>
/// <param name="Conta">Como o número foi obtido.</param>
/// <param name="Fim">Último dia em que vale.</param>
public sealed record VarianteDoSeletivo(
    string Condicao, DecimalExato AdValorem, DecimalExato? AdRem, string? Unidade, string Conta, DateOnly? Fim);

/// <summary>Resposta sobre o Imposto Seletivo de um NCM ou NBS.</summary>
/// <param name="Fonte">Documento que o fundamenta.</param>
[JsonDerivedType(typeof(AliquotaDoSeletivo), "aliquota")]
[JsonDerivedType(typeof(SemPercentualFixo), "semPercentualFixo")]
public abstract record SeletivoDoItem(FonteDoComplemento Fonte);

/// <summary>Alíquota do Imposto Seletivo de um NCM ou NBS.</summary>
/// <param name="AdValorem">Percentual sobre o valor.</param>
/// <param name="AdRem">Valor em reais por unidade.</param>
/// <param name="Unidade">Unidade do valor em reais.</param>
/// <param name="Variantes">Alíquotas de hipóteses específicas que ainda valem na data.</param>
/// <param name="Condicao">Ressalva sobre a alíquota.</param>
/// <param name="Fonte">Documento que a fixa.</param>
public sealed record AliquotaDoSeletivo(
    DecimalExato AdValorem,
    DecimalExato? AdRem,
    string? Unidade,
    IReadOnlyList<VarianteDoSeletivo> Variantes,
    string? Condicao,
    FonteDoComplemento Fonte) : SeletivoDoItem(Fonte);

/// <summary>Item alcançado pelo Imposto Seletivo sem um percentual fixo.</summary>
/// <param name="Texto">Por que não há percentual fixo.</param>
/// <param name="Fonte">Documento que o fundamenta.</param>
public sealed record SemPercentualFixo(string Texto, FonteDoComplemento Fonte) : SeletivoDoItem(Fonte);

public sealed partial class Calculadora
{
    private readonly Complementos _complementos = Complementos.Embutidos;

    /// <summary>Data em que a cobrança da CBS, do novo IBS e do Imposto Seletivo começa.</summary>
    public Cobranca Cobranca => _complementos.Cobranca;

    /// <summary>
    /// Imposto Seletivo de um NCM ou NBS na data, pelo prefixo mais específico; nulo quando não há.
    /// </summary>
    /// <param name="codigo">Código NCM ou NBS, com ou sem ponto.</param>
    /// <param name="data">Data da consulta.</param>
    public SeletivoDoItem? Seletivo(string codigo, DateOnly data)
    {
        ArgumentNullException.ThrowIfNull(codigo);
        if (NcmOuNbs(codigo) is not { } limpo)
        {
            return null;
        }

        var consulta = new ConsultaDoSeletivo(limpo, DataIso.Texto(data));
        var comAliquota = MaisEspecifica(_complementos.Seletivo, linha => linha.Alcance(consulta));
        var semFixo = MaisEspecifica(_complementos.SeletivoSemPercentualFixo, linha => linha.Alcance(consulta));
        return semFixo is not null && semFixo.Alcance(consulta) > (comAliquota?.Alcance(consulta) ?? 0)
            ? new SemPercentualFixo(semFixo.Texto, semFixo.Fonte)
            : comAliquota?.NaData(data);
    }

    private static T? MaisEspecifica<T>(IEnumerable<T> linhas, Func<T, int> alcance)
        where T : class => linhas.Where(linha => alcance(linha) > 0).MaxBy(alcance);
}
