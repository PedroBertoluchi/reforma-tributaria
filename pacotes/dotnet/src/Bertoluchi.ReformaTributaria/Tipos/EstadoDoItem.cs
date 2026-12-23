using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Resultado do processamento de um item.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<EstadoDoItem>))]
public enum EstadoDoItem
{
    /// <summary>Calculado com as alíquotas da base.</summary>
    [JsonStringEnumMemberName("CALCULADO")]
    Calculado,

    /// <summary>Calculado com alíquotas informadas na entrada.</summary>
    [JsonStringEnumMemberName("CALCULO_SIMULADO")]
    CalculoSimulado,

    /// <summary>Sem cálculo, por regra do regime ou da atividade.</summary>
    [JsonStringEnumMemberName("NAO_CALCULADO")]
    NaoCalculado,

    /// <summary>Recusado por inconsistência na entrada.</summary>
    [JsonStringEnumMemberName("INCONSISTENCIA_ENTRADA")]
    InconsistenciaDeEntrada,

    /// <summary>Recusado por falha no cálculo.</summary>
    [JsonStringEnumMemberName("FALHA_TECNICA")]
    FalhaTecnica,

    /// <summary>Tratamento ainda não implementado.</summary>
    [JsonStringEnumMemberName("NAO_IMPLEMENTADO")]
    NaoImplementado,
}
