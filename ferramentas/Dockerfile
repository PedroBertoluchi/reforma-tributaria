FROM eclipse-temurin:25-jdk
ENV TZ=America/Sao_Paulo LANG=C.UTF-8
RUN apt-get update && apt-get install -y --no-install-recommends curl unzip && rm -rf /var/lib/apt/lists/*
COPY Captura.java /opt/oraculo/Captura.java
COPY oraculo.sh /usr/local/bin/oraculo
RUN chmod +x /usr/local/bin/oraculo
ENTRYPOINT ["/usr/local/bin/oraculo"]
