package com.github.b3kt.application.service.customer;

import com.github.b3kt.application.dto.customer.CustomerLoginResponse;
import com.github.b3kt.application.dto.customer.CustomerRegisterRequest;
import com.github.b3kt.application.helper.PhoneNormalizer;
import com.github.b3kt.domain.exception.AuthenticationException;
import com.github.b3kt.domain.exception.InvalidAccountLinkException;
import com.github.b3kt.domain.exception.TooManyAttemptsException;
import com.github.b3kt.infrastructure.persistence.entity.customer.CustomerAccountEntity;
import com.github.b3kt.infrastructure.persistence.entity.customer.CustomerAccountTokenEntity;
import com.github.b3kt.infrastructure.persistence.entity.customer.CustomerAccountTokenEntity.Purpose;
import com.github.b3kt.infrastructure.persistence.repository.customer.CustomerAccountRepository;
import com.github.b3kt.infrastructure.persistence.repository.pazaauto.TbPelangganRepository;
import com.github.b3kt.infrastructure.security.CustomerJwtTokenService;
import com.github.b3kt.infrastructure.security.CustomerRefreshTokenClaims;
import com.github.b3kt.infrastructure.security.PasswordEncoder;
import com.github.b3kt.infrastructure.security.PasswordPolicy;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Event;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import lombok.extern.slf4j.Slf4j;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.stream.Stream;

/**
 * Registration/login/refresh/logout for the customer portal, plus email verification and password reset
 * by mailed link (ADR-0014). Independent of the staff
 * {@code AuthService} - a customer is never a {@code User}, so nothing here shares state with it
 * beyond the password hashing utility.
 */
@Slf4j
@ApplicationScoped
public class CustomerAuthService {

    @Inject
    CustomerAccountRepository accountRepository;

    @Inject
    CustomerJwtTokenService jwtTokenService;

    @Inject
    PasswordEncoder passwordEncoder;

    @Inject
    CustomerRefreshTokenService refreshTokenService;

    @Inject
    TbPelangganRepository pelangganRepository;

    @Inject
    CustomerAccountTokenService tokenService;

    @Inject
    Event<CustomerAccountMailer.AccountMail> accountMail;

    private volatile String dummyHash;

    /**
     * Registers with an email, a phone number, or both (at least one); either can be used to log in.
     */
    @Transactional
    public CustomerLoginResponse register(CustomerRegisterRequest request) {
        String email = request.getEmail() == null || request.getEmail().isBlank() ? null : request.getEmail().trim();
        // Canonical form, so "+62 812-3" and "0812 3" are recognised as the same login phone.
        String phone = PhoneNormalizer.normalize(request.getPhone());
        if (request.getPhone() != null && !request.getPhone().isBlank() && !PhoneNormalizer.isValid(phone)) {
            throw new IllegalArgumentException("Phone number is not valid");
        }
        if (email == null && phone == null) {
            throw new IllegalArgumentException("Enter an email or a phone number");
        }
        if (email != null && accountRepository.findByEmail(email).isPresent()) {
            throw new IllegalArgumentException("Email is already registered");
        }
        if (phone != null && accountRepository.findByPhone(phone).isPresent()) {
            throw new IllegalArgumentException("Phone number is already registered");
        }
        PasswordPolicy.validate(request.getPassword(), email);
        PasswordPolicy.validate(request.getPassword(), phone);

        CustomerAccountEntity account = new CustomerAccountEntity();
        account.setEmail(email);
        account.setPhone(phone);
        account.setFullName(request.getFullName().trim());
        account.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        account.setActive(true);
        accountRepository.persist(account);
        if (email != null) {
            sendAccountMail(account, Purpose.VERIFY_EMAIL);
        }

        return issueTokens(account);
    }

    /**
     * Mails a fresh verification link to the signed-in customer's email, voiding earlier links.
     *
     * @return false, sending nothing, when the email is verified already (e.g. on another device)
     * @throws IllegalArgumentException  when the account has no email
     * @throws TooManyAttemptsException when a link was sent too recently
     */
    @Transactional
    public boolean resendVerification(Long customerAccountId) {
        CustomerAccountEntity account = accountRepository.findByIdOptional(customerAccountId)
                .filter(CustomerAccountEntity::isActive)
                .orElseThrow(() -> new AuthenticationException("Account is not active"));
        if (account.getEmail() == null) {
            throw new IllegalArgumentException("This account has no email address");
        }
        if (account.isEmailVerified()) {
            return false;
        }
        sendAccountMail(account, Purpose.VERIFY_EMAIL);
        return true;
    }

    /**
     * Marks the account's email verified with a token from a verification link. Works without a session,
     * since the link is often opened on another device than the one the customer signed in on.
     *
     * @throws InvalidAccountLinkException when the link is unknown, spent, expired, or was sent to an
     *                                     address the account no longer uses
     */
    @Transactional
    public void verifyEmail(String token) {
        CustomerAccountEntity account = redeem(token, Purpose.VERIFY_EMAIL);
        if (account.getEmailVerifiedAt() == null) {
            account.setEmailVerifiedAt(LocalDateTime.now());
        }
    }

    /**
     * Mails a password reset link when {@code email} belongs to an active account. Returns normally in
     * every case (unknown address, inactive account, too many requests), so the response can't be used to
     * find out which addresses have an account.
     */
    @Transactional
    public void requestPasswordReset(String email) {
        CustomerAccountEntity account = accountRepository.findByEmail(email)
                .filter(CustomerAccountEntity::isActive)
                .orElse(null);
        if (account == null) {
            return;
        }
        try {
            sendAccountMail(account, Purpose.RESET_PASSWORD);
        } catch (TooManyAttemptsException e) {
            log.info("Password reset for customer account {} not sent: {}", account.getId(), e.getMessage());
        }
    }

    /**
     * Sets a new password with a token from a reset link and ends every session of the account. Opening
     * the link proves the customer receives mail at the address, so the email is verified as well.
     *
     * @return the account's login identifiers (email, phone), so the caller can clear their login lockouts
     * @throws InvalidAccountLinkException when the link is not usable
     * @throws IllegalArgumentException    when the password breaks the policy; the token stays unspent, so
     *                                     the customer can retry
     */
    @Transactional
    public List<String> resetPassword(String token, String newPassword) {
        CustomerAccountEntity account = redeem(token, Purpose.RESET_PASSWORD);
        if (!account.isActive()) {
            throw new InvalidAccountLinkException();
        }
        PasswordPolicy.validate(newPassword, account.getEmail());
        PasswordPolicy.validate(newPassword, account.getPhone());

        account.setPasswordHash(passwordEncoder.encode(newPassword));
        if (account.getEmailVerifiedAt() == null) {
            account.setEmailVerifiedAt(LocalDateTime.now());
        }
        tokenService.invalidateOutstanding(account.getId(), Purpose.RESET_PASSWORD);
        refreshTokenService.revokeAllForAccount(account.getId());
        return Stream.of(account.getEmail(), account.getPhone()).filter(Objects::nonNull).toList();
    }

    /** Spends {@code token} and returns its account, provided the link went to the account's current email. */
    private CustomerAccountEntity redeem(String token, Purpose purpose) {
        CustomerAccountTokenEntity redeemed = tokenService.consume(token, purpose)
                .orElseThrow(InvalidAccountLinkException::new);
        return accountRepository.findByIdOptional(redeemed.getCustomerAccountId())
                .filter(a -> a.getEmail() != null && a.getEmail().equalsIgnoreCase(redeemed.getEmail()))
                .orElseThrow(InvalidAccountLinkException::new);
    }

    /** Issues a token and queues the email; it is sent once the surrounding transaction commits. */
    private void sendAccountMail(CustomerAccountEntity account, Purpose purpose) {
        String token = tokenService.issue(account, purpose);
        accountMail.fire(new CustomerAccountMailer.AccountMail(account.getId(), purpose, account.getEmail(),
                account.getFullName(), token, tokenService.lifetime(purpose)));
    }

    /**
     * Logs in with either login identifier: an email (anything containing {@code @}) or a phone number
     * in any format. Unknown identifiers take the same time as a wrong password.
     */
    @Transactional
    public CustomerLoginResponse login(String identifier, String password) {
        CustomerAccountEntity account = findByLoginIdentifier(identifier).orElse(null);
        if (account == null) {
            passwordEncoder.matches(password, dummyHash());
            throw new AuthenticationException("Invalid email/phone or password");
        }
        if (!passwordEncoder.matches(password, account.getPasswordHash())) {
            throw new AuthenticationException("Invalid email/phone or password");
        }
        if (!account.isActive()) {
            throw new AuthenticationException("Account is not active");
        }
        return issueTokens(account);
    }

    @Transactional
    public CustomerLoginResponse refreshToken(String refreshToken) {
        CustomerRefreshTokenClaims claims = jwtTokenService.validateRefreshToken(refreshToken);
        if (claims == null) {
            throw new AuthenticationException("Invalid or expired refresh token");
        }
        String familyId = refreshTokenService.consume(claims);

        CustomerAccountEntity account = accountRepository.findByIdOptional(claims.customerAccountId())
                .orElseThrow(() -> new AuthenticationException("Account not found"));
        if (!account.isActive()) {
            refreshTokenService.revokeAllForAccount(account.getId());
            throw new AuthenticationException("Account is not active");
        }
        return issueTokens(account, refreshTokenService.issue(account, familyId));
    }

    @Transactional
    public void logout(Long customerAccountId, String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            refreshTokenService.revokeAllForAccount(customerAccountId);
            return;
        }
        CustomerRefreshTokenClaims claims = jwtTokenService.validateRefreshToken(refreshToken);
        if (claims != null && claims.customerAccountId().equals(customerAccountId)) {
            refreshTokenService.revokeSession(claims);
        }
    }

    @Transactional
    public CustomerLoginResponse changePassword(Long customerAccountId, String currentPassword, String newPassword) {
        CustomerAccountEntity account = accountRepository.findByIdOptional(customerAccountId)
                .filter(CustomerAccountEntity::isActive)
                .orElseThrow(() -> new AuthenticationException("Account is not active"));

        if (!passwordEncoder.matches(currentPassword, account.getPasswordHash())) {
            throw new AuthenticationException("Current password is incorrect");
        }
        PasswordPolicy.validate(newPassword, account.getEmail());
        PasswordPolicy.validate(newPassword, account.getPhone());
        if (newPassword.equals(currentPassword)) {
            throw new IllegalArgumentException("New password must be different from the current password");
        }

        account.setPasswordHash(passwordEncoder.encode(newPassword));
        refreshTokenService.revokeAllForAccount(account.getId());
        return issueTokens(account);
    }

    /**
     * The registration name until the account is linked; afterwards the customer record's name, which
     * is authoritative (ADR-0011) and may have been corrected by staff.
     */
    private String displayName(CustomerAccountEntity account) {
        if (account.getPelangganId() == null) {
            return account.getFullName();
        }
        return pelangganRepository.findByIdCached(account.getPelangganId())
                .map(p -> p.getNamaPelanggan())
                .filter(name -> !name.isBlank())
                .orElse(account.getFullName());
    }

    /**
     * Canonical form of a login identifier (lower-case email, or canonical phone), so that rate limiting
     * counts "+62 812-3" and "08123" as the same target. Never returns null.
     */
    public static String loginKey(String identifier) {
        if (identifier == null) {
            return "";
        }
        String trimmed = identifier.trim();
        if (trimmed.contains("@")) {
            return trimmed.toLowerCase(Locale.ROOT);
        }
        String phone = PhoneNormalizer.normalize(trimmed);
        return phone != null ? phone : trimmed;
    }

    private Optional<CustomerAccountEntity> findByLoginIdentifier(String identifier) {
        if (identifier == null || identifier.isBlank()) {
            return Optional.empty();
        }
        if (identifier.contains("@")) {
            return accountRepository.findByEmail(identifier);
        }
        return PhoneNormalizer.normalize(identifier) == null
                ? Optional.empty()
                : accountRepository.findByPhone(identifier);
    }

    private String dummyHash() {
        if (dummyHash == null) {
            dummyHash = passwordEncoder.encode(java.util.UUID.randomUUID().toString());
        }
        return dummyHash;
    }

    private CustomerLoginResponse issueTokens(CustomerAccountEntity account) {
        return issueTokens(account, refreshTokenService.issue(account));
    }

    private CustomerLoginResponse issueTokens(CustomerAccountEntity account, String refreshToken) {
        return new CustomerLoginResponse(
                jwtTokenService.generateToken(account),
                refreshToken,
                account.getEmail(),
                displayName(account),
                jwtTokenService.getTokenExpirationSeconds(),
                account.isLinked());
    }
}
