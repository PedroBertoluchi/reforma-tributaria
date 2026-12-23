namespace Bertoluchi.ReformaTributaria;

/// <summary>Erro de entrada ou de regra, como o do serviço oficial.</summary>
public sealed class ErroDeCalculo : Exception
{
    internal const string SemTipo = "about:blank";
    internal const string TituloNaoPrevisto = "Erro de sistema não previsto";
    internal const string CaminhoNaoPrevisto = "erro-de-sistema-nao-previsto";

    private const string PrefixoDeLeitura = "JSON parse error: ";

    internal ErroDeCalculo(string codigo, string mensagem, int status, string titulo, string caminho)
        : base(mensagem)
    {
        Codigo = codigo;
        Status = status;
        Titulo = titulo;
        Caminho = caminho;
    }

    private ErroDeCalculo(string mensagem, int status, string titulo, string caminho, Exception? causa)
        : base(mensagem, causa)
    {
        Codigo = "";
        Status = status;
        Titulo = titulo;
        Caminho = caminho;
    }

    /// <summary>Código oficial do problema; vazio quando o oficial não tem.</summary>
    public string Codigo { get; }

    /// <summary>Status HTTP que o serviço oficial devolve.</summary>
    public int Status { get; }

    /// <summary>Título do problema.</summary>
    public string Titulo { get; }

    /// <summary>Último trecho do tipo do problema.</summary>
    public string Caminho { get; }

    /// <summary>Violações por item, nas recusas da observabilidade e do Simples Nacional.</summary>
    public IReadOnlyList<Violacao> Erros { get; internal init; } = [];

    internal bool FalaDaLeitura => Message.StartsWith(PrefixoDeLeitura, StringComparison.Ordinal);

    internal ErroDeCalculo SemPrefixoDeLeitura() =>
        new(Message[PrefixoDeLeitura.Length..], Status, Titulo, Caminho, this);

    internal ErroDeCalculo ComoMensagemIncompreensivel() =>
        new(Message, Status, "Mensagem incompreensível", "mensagem-incompreensivel", InnerException);

    internal static ErroDeCalculo ComViolacoes(string titulo, IReadOnlyList<Violacao> erros)
    {
        var mensagem = FormattableString.Invariant($"O cálculo contém {erros.Count} erro(s).");
        return new(mensagem, 422, titulo, SemTipo, null) { Erros = erros };
    }

    internal static ErroDeCalculo DeLeitura(string detalhe, Exception? causa = null) =>
        NaoPrevisto(PrefixoDeLeitura + detalhe, causa: causa);

    internal static ErroDeCalculo Interno(string mensagem, Exception? causa = null) =>
        NaoPrevisto(mensagem, 500, causa: causa);

    internal static ErroDeCalculo NaoPrevisto(
        string mensagem,
        int status = 400,
        string titulo = TituloNaoPrevisto,
        Exception? causa = null) => new(mensagem, status, titulo, CaminhoNaoPrevisto, causa);
}
