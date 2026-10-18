package com.github.b3kt.application.dto.customer;

import io.quarkus.runtime.annotations.RegisterForReflection;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

/** A reset link can only be mailed, so it is requested by email; phone-only accounts ask the workshop. */
@Getter
@Setter
@RegisterForReflection
public class ForgotPasswordRequest {

    @NotBlank(message = "Email harus diisi")
    @Email(message = "Email tidak valid")
    private String email;
}
