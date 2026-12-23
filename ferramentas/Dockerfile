FROM maven:3.10-eclipse-temurin-25@sha256:76d19431f9ac48f100fc7b0ba10590c643816dfbe302edc8edeca954c4772cbd
ENV TZ=America/Sao_Paulo LANG=C.UTF-8
COPY maven.xml /usr/share/maven/conf/settings.xml
COPY Captura.java /opt/oraculo/Captura.java
COPY oraculo.sh /usr/local/bin/oraculo
RUN chmod +x /usr/local/bin/oraculo
ENTRYPOINT ["/usr/local/bin/oraculo"]
