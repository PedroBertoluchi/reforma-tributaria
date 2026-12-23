using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

namespace Bertoluchi.ReformaTributaria;

/// <summary>
/// Lê e escreve <see cref="ItemDoSimples"/> com os nomes do serviço oficial; na leitura aceita também NCM e NBS
/// em maiúsculas, e vale o último informado.
/// </summary>
public sealed class ConversorDeItemDoSimples : JsonConverter<ItemDoSimples>
{
    /// <inheritdoc />
    public override ItemDoSimples Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);
        if (reader.TokenType != JsonTokenType.StartObject)
        {
            throw new JsonException("Objeto esperado");
        }

        using var documento = JsonDocument.ParseValue(ref reader);
        var campos = new Leitura(documento.RootElement, options.PropertyNameCaseInsensitive);
        return new ItemDoSimples
        {
            Numero = campos.Inteiro(CamposDoSimples.Numero),
            CAtivSN = campos.Texto(CamposDoSimples.Atividade),
            CClassTrib = campos.Texto(CamposDoSimples.Classificacao),
            BaseCalculo = campos.Decimal(CamposDoSimples.BaseDeCalculo),
            ValorImpostoSeletivo = campos.Decimal(CamposDoSimples.Seletivo),
            Ncm = campos.Texto(CamposDoSimples.Ncm, CamposDoSimples.ApelidoDoNcm),
            Nbs = campos.Texto(CamposDoSimples.Nbs, CamposDoSimples.ApelidoDaNbs),
            PIBSSN = campos.Decimal(CamposDoSimples.AliquotaDoIbs),
            PCBSSN = campos.Decimal(CamposDoSimples.AliquotaDaCbs),
            TribISSQN = campos.Inteiro(CamposDoSimples.TributacaoDoIss),
            TpRetISSQN = campos.Inteiro(CamposDoSimples.RetencaoDoIss),
            TpBM = campos.Inteiro(CamposDoSimples.BeneficioDoIss),
        };
    }

    /// <inheritdoc />
    public override void Write(Utf8JsonWriter writer, ItemDoSimples value, JsonSerializerOptions options)
    {
        ArgumentNullException.ThrowIfNull(writer);
        ArgumentNullException.ThrowIfNull(value);
        ArgumentNullException.ThrowIfNull(options);
        var omiteNulos = options.DefaultIgnoreCondition
            is JsonIgnoreCondition.WhenWritingNull or JsonIgnoreCondition.WhenWritingDefault;
        var campos = new Escrita(writer, omiteNulos);
        writer.WriteStartObject();
        campos.Inteiro(CamposDoSimples.Numero, value.Numero);
        campos.Texto(CamposDoSimples.Atividade, value.CAtivSN);
        campos.Texto(CamposDoSimples.Classificacao, value.CClassTrib);
        campos.Decimal(CamposDoSimples.BaseDeCalculo, value.BaseCalculo);
        campos.Decimal(CamposDoSimples.Seletivo, value.ValorImpostoSeletivo);
        campos.Texto(CamposDoSimples.Ncm, value.Ncm);
        campos.Texto(CamposDoSimples.Nbs, value.Nbs);
        campos.Decimal(CamposDoSimples.AliquotaDoIbs, value.PIBSSN);
        campos.Decimal(CamposDoSimples.AliquotaDaCbs, value.PCBSSN);
        campos.Inteiro(CamposDoSimples.TributacaoDoIss, value.TribISSQN);
        campos.Inteiro(CamposDoSimples.RetencaoDoIss, value.TpRetISSQN);
        campos.Inteiro(CamposDoSimples.BeneficioDoIss, value.TpBM);
        writer.WriteEndObject();
    }

    private readonly struct Leitura(JsonElement item, bool ignoraCaixa)
    {
        private readonly StringComparison _comparacao =
            ignoraCaixa ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;

        public string? Texto(string nome, string? apelido = null) => Ultimo(nome, apelido) switch
        {
            null => null,
            { ValueKind: JsonValueKind.String } texto => texto.GetString(),
            _ => throw Invalido(nome),
        };

        public long? Inteiro(string nome) => Ultimo(nome) switch
        {
            null => null,
            { ValueKind: JsonValueKind.Number } numero when numero.TryGetInt64(out var lido) => lido,
            { ValueKind: JsonValueKind.String } texto when long.TryParse(
                texto.GetString(), NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var lido) => lido,
            _ => throw Invalido(nome),
        };

        public DecimalExato? Decimal(string nome) => Ultimo(nome) switch
        {
            null => null,
            { ValueKind: JsonValueKind.Number } numero
                when DecimalExato.TentarLer(numero.GetRawText(), out var lido) => lido,
            { ValueKind: JsonValueKind.String } texto
                when DecimalExato.TentarLer(texto.GetString(), out var lido) => lido,
            _ => throw Invalido(nome),
        };

        private static JsonException Invalido(string nome) => new($"Valor inválido em {nome}");

        private JsonElement? Ultimo(string nome, string? apelido = null)
        {
            JsonElement? ultimo = null;
            foreach (var campo in item.EnumerateObject())
            {
                if (campo.Name.Equals(nome, _comparacao) || campo.Name.Equals(apelido, _comparacao))
                {
                    ultimo = campo.Value;
                }
            }

            return ultimo is { ValueKind: JsonValueKind.Null } ? null : ultimo;
        }
    }

    private readonly struct Escrita(Utf8JsonWriter escritor, bool omiteNulos)
    {
        public void Texto(string nome, string? valor)
        {
            if (IniciarCampo(nome, valor is not null))
            {
                escritor.WriteStringValue(valor);
            }
        }

        public void Inteiro(string nome, long? valor)
        {
            if (IniciarCampo(nome, valor is not null))
            {
                escritor.WriteNumberValue(valor.GetValueOrDefault());
            }
        }

        public void Decimal(string nome, DecimalExato? valor)
        {
            if (IniciarCampo(nome, valor is not null))
            {
                escritor.WriteStringValue(valor.GetValueOrDefault().TextoSimples());
            }
        }

        private bool IniciarCampo(string nome, bool temValor)
        {
            if (temValor)
            {
                escritor.WritePropertyName(nome);
            }
            else if (!omiteNulos)
            {
                escritor.WriteNull(nome);
            }

            return temValor;
        }
    }
}
