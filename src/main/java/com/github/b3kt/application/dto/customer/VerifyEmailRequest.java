package com.github.b3kt.application.dto.customer;

import io.quarkus.runtime.annotations.RegisterForReflection;
import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@RegisterForReflection
public class VerifyEmailRequest {

    @NotBlank(message = "Token harus diisi")
    private String token;
}
