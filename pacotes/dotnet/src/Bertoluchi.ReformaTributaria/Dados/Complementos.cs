using System.Text.Json;
using System.Text.Json.Serialization;
using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

namespace Bertoluchi.ReformaTributaria;

internal sealed record Complementos(
    Cobranca Cobranca,
    AliquotaComplementar[] Aliquotas,
    LinhaDoSeletivo[] Seletivo,
    SeletivoSemFixo[] SeletivoSemPercentualFixo)
{
    private static readonly Lazy<Complementos> Lidos = new(() => JsonSerializer.Deserialize(
        Recurso.Ler("complementos.json"), ContextoDosComplementos.Default.Complementos)
        ?? throw BaseInvalida.SemEstrutura());

    public static Complementos Embutidos => Lidos.Value;
}

internal sealed record AliquotaComplementar(
    Tributo Tributo, DecimalExato Valor, string Inicio, string? Fim, FonteDoComplemento Fonte);

internal readonly record struct ConsultaDoSeletivo(string Codigo, string Dia)
{
    public bool DeNbs => Codigo.Length == TipoDeNomenclatura.DigitosDaNbs;

    public bool Admite(string inicio, string? fim, string[] excecoes) =>
        Vigencia.Contem(inicio, fim, Dia) && !excecoes.Any(Comeca);

    public int Alcance(string? prefixo) => prefixo is not null && Comeca(prefixo) ? prefixo.Length : 0;

    private bool Comeca(string prefixo) => Codigo.StartsWith(prefixo, StringComparison.Ordinal);
}

internal sealed record LinhaDoSeletivo(
    string? Ncm,
    string? Nbs,
    string[] Excecoes,
    DecimalExato AdValorem,
    DecimalExato? AdRem,
    string? Unidade,
    string Inicio,
    string? Fim,
    string? Condicao,
    VarianteDoSeletivo[]? Variantes,
    FonteDoComplemento Fonte)
{
    public int Alcance(ConsultaDoSeletivo consulta) =>
        consulta.Admite(Inicio, Fim, Excecoes) ? consulta.Alcance(consulta.DeNbs ? Nbs : Ncm) : 0;

    public AliquotaDoSeletivo NaData(DateOnly data) => new(
        AdValorem,
        AdRem,
        Unidade,
        (Variantes ?? []).Where(variante => variante.Fim is null || data <= variante.Fim).ToList(),
        Condicao,
        Fonte);
}

internal sealed record SeletivoSemFixo(
    string[] Ncm, string[] Excecoes, string Texto, string Inicio, string? Fim, FonteDoComplemento Fonte)
{
    public int Alcance(ConsultaDoSeletivo consulta) => !consulta.DeNbs && consulta.Admite(Inicio, Fim, Excecoes)
        ? Ncm.Select(consulta.Alcance).DefaultIfEmpty().Max()
        : 0;
}

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(Complementos))]
internal sealed partial class ContextoDosComplementos : JsonSerializerContext;
