package com.github.b3kt.application.service.customer;

import com.github.b3kt.domain.exception.TooManyAttemptsException;
import com.github.b3kt.infrastructure.persistence.entity.customer.CustomerAccountEntity;
import com.github.b3kt.infrastructure.persistence.entity.customer.CustomerAccountTokenEntity;
import com.github.b3kt.infrastructure.persistence.entity.customer.CustomerAccountTokenEntity.Purpose;
import com.github.b3kt.infrastructure.persistence.repository.customer.CustomerAccountTokenRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.eclipse.microprofile.config.inject.ConfigProperty;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

/**
 * Issues and redeems the one-time tokens mailed to customers (ADR-0014): email verification and
 * password reset. A token is 256 random bits; only its SHA-256 hash is stored, issuing a new token
 * voids the outstanding ones of the same purpose, and a token is spent on first use.
 */
@ApplicationScoped
public class CustomerAccountTokenService {

    private static final int TOKEN_BYTES = 32;

    @Inject
    CustomerAccountTokenRepository repository;

    @ConfigProperty(name = "app.customer.email-verification.token-hours", defaultValue = "48")
    long verificationTokenHours;

    @ConfigProperty(name = "app.customer.password-reset.token-minutes", defaultValue = "60")
    long resetTokenMinutes;

    /** Minimum time between two links of the same kind for one account. */
    @ConfigProperty(name = "app.customer.account-mail.cooldown-seconds", defaultValue = "60")
    long cooldownSeconds;

    /** Most links of the same kind one account can be sent per hour, so nobody can mail-bomb an address. */
    @ConfigProperty(name = "app.customer.account-mail.max-per-hour", defaultValue = "5")
    int maxPerHour;

    /**
     * @return the token to put in the link; it is not stored and can't be recovered later
     * @throws TooManyAttemptsException when a link of this kind was sent to the account too recently; it
     *                                  doesn't doom the caller's transaction, which may carry on
     */
    @Transactional(dontRollbackOn = TooManyAttemptsException.class)
    public String issue(CustomerAccountEntity account, Purpose purpose) {
        LocalDateTime now = LocalDateTime.now();
        long retryAfter = retryAfterSeconds(account.getId(), purpose, now);
        if (retryAfter > 0) {
            throw new TooManyAttemptsException("Too many emails requested", retryAfter);
        }
        repository.deleteExpiredForAccount(account.getId(), now);
        repository.invalidateOutstanding(account.getId(), purpose, now);

        String token = newToken();
        CustomerAccountTokenEntity entity = new CustomerAccountTokenEntity();
        entity.setCustomerAccountId(account.getId());
        entity.setPurpose(purpose);
        entity.setTokenHash(hash(token));
        entity.setEmail(account.getEmail());
        entity.setCreatedAt(now);
        entity.setExpiresAt(now.plus(lifetime(purpose)));
        repository.persist(entity);
        return token;
    }

    /**
     * Spends a token. Empty when it is unknown, of another purpose, already used or expired. Runs in the
     * caller's transaction, so a rejected follow-up step (e.g. a weak new password) leaves it unspent.
     */
    @Transactional
    public Optional<CustomerAccountTokenEntity> consume(String token, Purpose purpose) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        LocalDateTime now = LocalDateTime.now();
        return repository.findByHashForUpdate(hash(token.trim()))
                .filter(t -> t.getPurpose() == purpose)
                .filter(t -> t.getUsedAt() == null && t.getExpiresAt().isAfter(now))
                .map(t -> {
                    t.setUsedAt(now);
                    return t;
                });
    }

    /** Voids every outstanding token of {@code purpose} for the account. */
    @Transactional
    public void invalidateOutstanding(Long customerAccountId, Purpose purpose) {
        repository.invalidateOutstanding(customerAccountId, purpose, LocalDateTime.now());
    }

    public Duration lifetime(Purpose purpose) {
        return purpose == Purpose.RESET_PASSWORD
                ? Duration.ofMinutes(resetTokenMinutes)
                : Duration.ofHours(verificationTokenHours);
    }

    private long retryAfterSeconds(Long customerAccountId, Purpose purpose, LocalDateTime now) {
        LocalDateTime cooldownEnds = repository.findLatest(customerAccountId, purpose)
                .map(t -> t.getCreatedAt().plusSeconds(cooldownSeconds))
                .orElse(now);
        long wait = Duration.between(now, cooldownEnds).toSeconds();
        if (wait > 0) {
            return wait;
        }
        LocalDateTime hourAgo = now.minusHours(1);
        long sentLastHour = repository.count("customerAccountId = ?1 and purpose = ?2 and createdAt > ?3",
                customerAccountId, purpose, hourAgo);
        return sentLastHour >= maxPerHour ? Duration.ofHours(1).toSeconds() : 0;
    }

    private static String newToken() {
        // Created per call, never cached in a static field: a static SecureRandom would be snapshotted
        // into the native image heap with its seed (see PasswordPolicy.generateTemporary)
        byte[] bytes = new byte[TOKEN_BYTES];
        new SecureRandom().nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is not available", e);
        }
    }
}
