package com.github.b3kt.domain.exception;

/**
 * A mailed one-time link (email verification, password reset) can't be used: unknown, already used,
 * expired, or sent to an address the account no longer has.
 */
public class InvalidAccountLinkException extends RuntimeException {

    public InvalidAccountLinkException() {
        super("This link is invalid or has expired");
    }
}
