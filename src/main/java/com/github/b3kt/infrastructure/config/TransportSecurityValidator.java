package com.github.b3kt.infrastructure.config;

import io.quarkus.runtime.StartupEvent;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import lombok.extern.slf4j.Slf4j;
import org.eclipse.microprofile.config.Config;
import org.eclipse.microprofile.config.ConfigProvider;

import java.util.Locale;

/**
 * Refuses a production start that would serve the API over cleartext HTTP on a non-loopback
 * interface, unless TLS is configured, a trusted reverse proxy terminates TLS, or the operator
 * explicitly opts out.
 *
 * <p>Without this, the only signal that bearer tokens and refresh cookies are crossing the network
 * unencrypted is a warning in a log nobody reads. Dev and test profiles are never blocked.
 */
@Slf4j
@ApplicationScoped
public class TransportSecurityValidator {

    static final String ALLOW_PLAINTEXT = "app.security.allow-plaintext-http";
    static final String TLS_CERTIFICATE = "quarkus.http.ssl.certificate.files";
    static final String TLS_KEY = "quarkus.http.ssl.certificate.key-files";
    static final String PROXY_FORWARDING = "quarkus.http.proxy.proxy-address-forwarding";
    static final String HTTP_HOST = "quarkus.http.host";

    void onStart(@Observes StartupEvent event) {
        Config config = ConfigProvider.getConfig();

        String profile = config.getOptionalValue("quarkus.profile", String.class).orElse("prod");
        if (!"prod".equalsIgnoreCase(profile)) {
            return;
        }

        if (config.getOptionalValue(ALLOW_PLAINTEXT, Boolean.class).orElse(false)) {
            log.warn("{} is set: serving cleartext HTTP without TLS. Credentials may be visible on the network.",
                    ALLOW_PLAINTEXT);
            return;
        }

        boolean tlsConfigured = hasValue(config, TLS_CERTIFICATE) && hasValue(config, TLS_KEY);
        boolean proxyConfigured = config.getOptionalValue(PROXY_FORWARDING, Boolean.class).orElse(false);
        boolean loopback = isLoopback(config.getOptionalValue(HTTP_HOST, String.class).orElse("0.0.0.0"));

        if (tlsConfigured || proxyConfigured || loopback) {
            return;
        }

        throw new IllegalStateException(
                "Refusing to start: HTTP is bound to a non-loopback address without TLS. "
                        + "Enable TLS (QUARKUS_PROFILE=tls with CERT_FILE_PATH/KEY_FILE_PATH), "
                        + "run behind a TLS-terminating proxy (PROXY_ADDRESS_FORWARDING=true and TRUSTED_PROXIES), "
                        + "or bind to loopback (HTTP_HOST=127.0.0.1). "
                        + "Set " + ALLOW_PLAINTEXT + "=true only if cleartext credentials are acceptable.");
    }

    private static boolean hasValue(Config config, String property) {
        return config.getOptionalValue(property, String.class)
                .map(value -> !value.isBlank())
                .orElse(false);
    }

    private static boolean isLoopback(String host) {
        String normalized = host.trim().toLowerCase(Locale.ROOT).replace("[", "").replace("]", "");
        return normalized.equals("127.0.0.1")
                || normalized.equals("localhost")
                || normalized.equals("::1")
                || normalized.equals("0:0:0:0:0:0:0:1");
    }
}
