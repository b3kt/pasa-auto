package com.github.b3kt.infrastructure.persistence.repository.customer;

import com.github.b3kt.infrastructure.persistence.entity.customer.CustomerAccountTokenEntity;
import com.github.b3kt.infrastructure.persistence.entity.customer.CustomerAccountTokenEntity.Purpose;
import io.quarkus.hibernate.orm.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.LockModeType;

import java.time.LocalDateTime;
import java.util.Optional;

@ApplicationScoped
public class CustomerAccountTokenRepository implements PanacheRepositoryBase<CustomerAccountTokenEntity, Long> {

    /** Locked, so two clicks on the same link can't both consume it. */
    public Optional<CustomerAccountTokenEntity> findByHashForUpdate(String tokenHash) {
        return find("tokenHash", tokenHash).withLock(LockModeType.PESSIMISTIC_WRITE).firstResultOptional();
    }

    public Optional<CustomerAccountTokenEntity> findLatest(Long customerAccountId, Purpose purpose) {
        return find("customerAccountId = ?1 and purpose = ?2 order by createdAt desc", customerAccountId, purpose)
                .firstResultOptional();
    }

    /** Voids every outstanding token of {@code purpose}, so only the most recent link works. */
    public long invalidateOutstanding(Long customerAccountId, Purpose purpose, LocalDateTime now) {
        return update("usedAt = ?1 where customerAccountId = ?2 and purpose = ?3 and usedAt is null",
                now, customerAccountId, purpose);
    }

    public long deleteExpiredForAccount(Long customerAccountId, LocalDateTime now) {
        return delete("customerAccountId = ?1 and expiresAt < ?2", customerAccountId, now);
    }
}
