package com.github.b3kt.infrastructure.persistence.entity.customer;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * A one-time token mailed to a customer: an email-verification or a password-reset link (ADR-0014).
 * Only the SHA-256 hash of the token is stored; the token itself exists only in the email.
 */
@Entity
@Table(name = "tb_customer_account_tokens", indexes = {
        @Index(name = "idx_tb_customer_account_tokens_hash", columnList = "token_hash", unique = true),
        @Index(name = "idx_tb_customer_account_tokens_account", columnList = "id_customer_account, purpose")
})
@Getter
@Setter
@NoArgsConstructor
public class CustomerAccountTokenEntity {

    public enum Purpose {
        VERIFY_EMAIL,
        RESET_PASSWORD
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "id_customer_account", nullable = false)
    private Long customerAccountId;

    @Enumerated(EnumType.STRING)
    @Column(name = "purpose", nullable = false, length = 20)
    private Purpose purpose;

    @Column(name = "token_hash", nullable = false, length = 64)
    private String tokenHash;

    /** The address the link was sent to; the token is void once the account's email differs. */
    @Column(name = "email", nullable = false, length = 150)
    private String email;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @Column(name = "used_at")
    private LocalDateTime usedAt;
}
