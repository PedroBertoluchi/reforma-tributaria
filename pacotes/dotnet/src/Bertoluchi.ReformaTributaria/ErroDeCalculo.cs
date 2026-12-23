namespace Bertoluchi.ReformaTributaria;

/// <summary>Erro de entrada ou de regra, como o do serviço oficial.</summary>
public sealed class ErroDeCalculo : Exception
{
    /// <summary>Cria um erro de cálculo.</summary>
    /// <param name="codigo">Código oficial.</param>
    /// <param name="mensagem">Mensagem.</param>
    /// <param name="status">Status HTTP.</param>
    /// <param name="titulo">Título.</param>
    /// <param name="caminho">Último trecho do tipo do problema.</param>
    public ErroDeCalculo(string codigo, string mensagem, int status, string titulo, string caminho)
        : base(mensagem)
    {
        Codigo = codigo;
        Status = status;
        Titulo = titulo;
        Caminho = caminho;
    }

    /// <summary>Código oficial do problema; vazio quando o oficial não tem.</summary>
    public string Codigo { get; }

    /// <summary>Mensagem do erro.</summary>
    public string Mensagem => Message;

    /// <summary>Status HTTP que o serviço oficial devolve.</summary>
    public int Status { get; }

    /// <summary>Título do problema.</summary>
    public string Titulo { get; }

    /// <summary>Último trecho do tipo do problema.</summary>
    public string Caminho { get; }

    /// <summary>Violações por item, nas recusas da observabilidade e do Simples Nacional.</summary>
    public IReadOnlyList<Violacao> Erros { get; internal init; } = [];

    internal static ErroDeCalculo NaoPrevisto(string mensagem, int status = 400, string titulo = "Erro de sistema não previsto") =>
        new("", mensagem, status, titulo, "erro-de-sistema-nao-previsto");
}
