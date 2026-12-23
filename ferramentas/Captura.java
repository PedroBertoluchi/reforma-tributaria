package br.gov.serpro.rtc.captura;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Type;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Base64;

import org.springframework.core.MethodParameter;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpInputMessage;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.servlet.mvc.method.annotation.RequestBodyAdviceAdapter;

@ControllerAdvice
public class Captura extends RequestBodyAdviceAdapter {

    private static final Object TRAVA = new Object();

    @Override
    public boolean supports(MethodParameter parametro, Type tipo, Class<? extends HttpMessageConverter<?>> conversor) {
        return System.getenv("RTC_CAPTURA") != null;
    }

    @Override
    public HttpInputMessage beforeBodyRead(HttpInputMessage mensagem, MethodParameter parametro, Type tipo,
            Class<? extends HttpMessageConverter<?>> conversor) throws IOException {
        byte[] corpo = mensagem.getBody().readAllBytes();
        String caminho = ((ServletRequestAttributes) RequestContextHolder.currentRequestAttributes()).getRequest()
                .getRequestURI();
        String linha = caminho + " " + Base64.getEncoder().encodeToString(corpo) + "\n";
        synchronized (TRAVA) {
            Files.writeString(Path.of(System.getenv("RTC_CAPTURA")), linha, StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        }
        return new HttpInputMessage() {
            @Override
            public InputStream getBody() {
                return new ByteArrayInputStream(corpo);
            }

            @Override
            public HttpHeaders getHeaders() {
                return mensagem.getHeaders();
            }
        };
    }
}
