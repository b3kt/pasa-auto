package com.github.b3kt.application.service.customer;

import com.github.b3kt.domain.exception.TooManyAttemptsException;
import com.github.b3kt.infrastructure.persistence.entity.customer.CustomerAccountEntity;
import com.github.b3kt.infrastructure.persistence.entity.customer.CustomerAccountTokenEntity;
import com.github.b3kt.infrastructure.persistence.entity.customer.CustomerAccountTokenEntity.Purpose;
import com.github.b3kt.infrastructure.persistence.repository.customer.CustomerAccountTokenRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("CustomerAccountTokenService Tests")
class CustomerAccountTokenServiceTest {

    @Mock
    CustomerAccountTokenRepository repository;

    @InjectMocks
    CustomerAccountTokenService service;

    @BeforeEach
    void setUp() {
        service.verificationTokenHours = 48;
        service.resetTokenMinutes = 60;
        service.cooldownSeconds = 60;
        service.maxPerHour = 5;
        when(repository.findLatest(anyLong(), any(Purpose.class))).thenReturn(Optional.empty());
        when(repository.count(anyString(), any(), any(), any())).thenReturn(0L);
    }

    private CustomerAccountEntity account() {
        CustomerAccountEntity account = new CustomerAccountEntity();
        account.setId(5L);
        account.setEmail("budi@test.com");
        return account;
    }

    private CustomerAccountTokenEntity stored(Purpose purpose, LocalDateTime expiresAt, LocalDateTime usedAt) {
        CustomerAccountTokenEntity token = new CustomerAccountTokenEntity();
        token.setCustomerAccountId(5L);
        token.setPurpose(purpose);
        token.setEmail("budi@test.com");
        token.setCreatedAt(LocalDateTime.now().minusMinutes(5));
        token.setExpiresAt(expiresAt);
        token.setUsedAt(usedAt);
        return token;
    }

    @Nested
    @DisplayName("issue")
    class IssueTests {

        @Test
        @DisplayName("stores only the hash of the returned token, for the account's email")
        void storesHash() {
            String token = service.issue(account(), Purpose.VERIFY_EMAIL);

            ArgumentCaptor<CustomerAccountTokenEntity> captor = ArgumentCaptor.forClass(CustomerAccountTokenEntity.class);
            verify(repository).persist(captor.capture());
            CustomerAccountTokenEntity entity = captor.getValue();
            assertNotEquals(token, entity.getTokenHash());
            assertEquals(CustomerAccountTokenService.hash(token), entity.getTokenHash());
            assertEquals("budi@test.com", entity.getEmail());
            assertEquals(Purpose.VERIFY_EMAIL, entity.getPurpose());
            assertTrue(token.length() >= 43, "256 bits, base64url");
        }

        @Test
        @DisplayName("issues a different token every time")
        void unique() {
            assertNotEquals(service.issue(account(), Purpose.VERIFY_EMAIL), service.issue(account(), Purpose.VERIFY_EMAIL));
        }

        @Test
        @DisplayName("voids the outstanding tokens of the same purpose")
        void invalidatesPrevious() {
            service.issue(account(), Purpose.RESET_PASSWORD);

            verify(repository).invalidateOutstanding(eq(5L), eq(Purpose.RESET_PASSWORD), any(LocalDateTime.class));
        }

        @Test
        @DisplayName("reset links live for minutes, verification links for hours")
        void lifetimes() {
            assertEquals(Duration.ofMinutes(60), service.lifetime(Purpose.RESET_PASSWORD));
            assertEquals(Duration.ofHours(48), service.lifetime(Purpose.VERIFY_EMAIL));
        }

        @Test
        @DisplayName("refuses a second link within the cooldown")
        void cooldown() {
            CustomerAccountTokenEntity latest = stored(Purpose.VERIFY_EMAIL, LocalDateTime.now().plusHours(1), null);
            latest.setCreatedAt(LocalDateTime.now().minusSeconds(10));
            when(repository.findLatest(5L, Purpose.VERIFY_EMAIL)).thenReturn(Optional.of(latest));

            assertThrows(TooManyAttemptsException.class, () -> service.issue(account(), Purpose.VERIFY_EMAIL));
            verify(repository, never()).persist(any(CustomerAccountTokenEntity.class));
        }

        @Test
        @DisplayName("refuses more than the hourly maximum")
        void hourlyCap() {
            when(repository.count(anyString(), any(), any(), any())).thenReturn(5L);

            assertThrows(TooManyAttemptsException.class, () -> service.issue(account(), Purpose.RESET_PASSWORD));
            verify(repository, never()).persist(any(CustomerAccountTokenEntity.class));
        }
    }

    @Nested
    @DisplayName("consume")
    class ConsumeTests {

        @Test
        @DisplayName("spends a valid token, looked up by its hash")
        void valid() {
            CustomerAccountTokenEntity token = stored(Purpose.RESET_PASSWORD, LocalDateTime.now().plusMinutes(30), null);
            when(repository.findByHashForUpdate(CustomerAccountTokenService.hash("raw"))).thenReturn(Optional.of(token));

            assertEquals(Optional.of(token), service.consume("raw", Purpose.RESET_PASSWORD));
            assertNotNull(token.getUsedAt());
        }

        @Test
        @DisplayName("rejects a token issued for the other purpose")
        void wrongPurpose() {
            CustomerAccountTokenEntity token = stored(Purpose.VERIFY_EMAIL, LocalDateTime.now().plusHours(1), null);
            when(repository.findByHashForUpdate(anyString())).thenReturn(Optional.of(token));

            assertTrue(service.consume("raw", Purpose.RESET_PASSWORD).isEmpty());
            assertNull(token.getUsedAt());
        }

        @Test
        @DisplayName("rejects a token that was already used")
        void used() {
            CustomerAccountTokenEntity token = stored(Purpose.RESET_PASSWORD, LocalDateTime.now().plusMinutes(30),
                    LocalDateTime.now().minusMinutes(1));
            when(repository.findByHashForUpdate(anyString())).thenReturn(Optional.of(token));

            assertTrue(service.consume("raw", Purpose.RESET_PASSWORD).isEmpty());
        }

        @Test
        @DisplayName("rejects an expired token")
        void expired() {
            CustomerAccountTokenEntity token = stored(Purpose.RESET_PASSWORD, LocalDateTime.now().minusMinutes(1), null);
            when(repository.findByHashForUpdate(anyString())).thenReturn(Optional.of(token));

            assertTrue(service.consume("raw", Purpose.RESET_PASSWORD).isEmpty());
        }

        @Test
        @DisplayName("rejects an unknown or blank token")
        void unknown() {
            when(repository.findByHashForUpdate(anyString())).thenReturn(Optional.empty());

            assertTrue(service.consume("raw", Purpose.RESET_PASSWORD).isEmpty());
            assertTrue(service.consume("  ", Purpose.RESET_PASSWORD).isEmpty());
            assertTrue(service.consume(null, Purpose.RESET_PASSWORD).isEmpty());
        }
    }
}
