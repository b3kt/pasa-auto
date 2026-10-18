package com.github.b3kt.application.service.customer;

import com.github.b3kt.infrastructure.persistence.entity.customer.CustomerAccountTokenEntity.Purpose;
import io.quarkus.mailer.MailTemplate.MailTemplateInstance;
import io.quarkus.qute.CheckedTemplate;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.enterprise.event.TransactionPhase;
import lombok.extern.slf4j.Slf4j;
import org.eclipse.microprofile.config.inject.ConfigProperty;

import java.time.Duration;

/**
 * Sends the customer account emails (ADR-0014). Services fire an {@link AccountMail} event inside their
 * transaction; the mail goes out only once that transaction has committed, so a link never points at a
 * token that was rolled back, and sending runs in the background, so a slow or failing SMTP server
 * neither delays the request nor reveals (by timing) whether an address has an account.
 */
@Slf4j
@ApplicationScoped
public class CustomerAccountMailer {

    /** @param token the raw one-time token; it goes into the link and is never logged */
    public record AccountMail(Long customerAccountId, Purpose purpose, String to, String fullName,
            String token, Duration validFor) {
    }

    @CheckedTemplate(basePath = "mail")
    static class Templates {
        static native MailTemplateInstance customerVerifyEmail(String fullName, String link, long validHours);

        static native MailTemplateInstance customerResetPassword(String fullName, String link, long validMinutes);
    }

    /** Where the portal is served; its hash routes take the token from the query, e.g. #/verify-email?token= */
    @ConfigProperty(name = "app.customer.portal-url")
    String portalUrl;

    void send(@Observes(during = TransactionPhase.AFTER_SUCCESS) AccountMail mail) {
        MailTemplateInstance message = switch (mail.purpose()) {
            case VERIFY_EMAIL -> Templates.customerVerifyEmail(mail.fullName(),
                    link("verify-email", mail.token()), mail.validFor().toHours())
                    .subject("Verifikasi email Anda / Verify your email - PASA AUTO");
            case RESET_PASSWORD -> Templates.customerResetPassword(mail.fullName(),
                    link("reset-password", mail.token()), mail.validFor().toMinutes())
                    .subject("Atur ulang password / Reset your password - PASA AUTO");
        };
        message.to(mail.to())
                .send()
                .subscribe().with(
                        ignored -> log.info("Sent {} email to customer account {}", mail.purpose(), mail.customerAccountId()),
                        failure -> log.error("Failed to send {} email to customer account {}",
                                mail.purpose(), mail.customerAccountId(), failure));
    }

    String link(String route, String token) {
        String base = portalUrl.endsWith("/") ? portalUrl : portalUrl + "/";
        return base + "#/" + route + "?token=" + token;
    }
}
