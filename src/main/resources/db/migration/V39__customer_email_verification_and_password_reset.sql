-- Email verification and self-service password reset for customer portal accounts (ADR-0014).
--
-- Additive only, so the previous build keeps working against the migrated schema: it never reads
-- email_verified_at or the token table.

-- When the account's login email was last proven to belong to the customer (verification link or a
-- completed password reset). NULL = not verified. Existing accounts start unverified; verification
-- does not gate anything, the portal only asks for it.
ALTER TABLE tb_customer_accounts ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMP;

-- One-time tokens sent by email. Only a SHA-256 hash of the token is stored, so a database read
-- does not yield a usable link. "email" is the address the link was sent to: a token stops working
-- if the account's email no longer matches it.
CREATE TABLE IF NOT EXISTS tb_customer_account_tokens (
    id                    BIGSERIAL PRIMARY KEY,
    id_customer_account   BIGINT NOT NULL REFERENCES tb_customer_accounts(id) ON DELETE CASCADE,
    purpose               VARCHAR(20) NOT NULL,
    token_hash            VARCHAR(64) NOT NULL,
    email                 VARCHAR(150) NOT NULL,
    created_at            TIMESTAMP NOT NULL,
    expires_at            TIMESTAMP NOT NULL,
    used_at               TIMESTAMP,
    CONSTRAINT chk_tb_customer_account_tokens_purpose CHECK (purpose IN ('VERIFY_EMAIL', 'RESET_PASSWORD'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tb_customer_account_tokens_hash ON tb_customer_account_tokens (token_hash);
CREATE INDEX IF NOT EXISTS idx_tb_customer_account_tokens_account
    ON tb_customer_account_tokens (id_customer_account, purpose);
