package com.github.b3kt.infrastructure.interceptor;

import com.github.b3kt.application.properties.PayloadLoggingProperties;
import io.opentelemetry.api.trace.Span;
import io.opentelemetry.api.trace.SpanBuilder;
import io.opentelemetry.api.trace.SpanKind;
import io.opentelemetry.api.trace.Tracer;
import io.opentelemetry.context.Context;
import io.opentelemetry.context.Scope;
import jakarta.enterprise.inject.Instance;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerResponseContext;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.UriInfo;
import org.jboss.logmanager.ExtLogRecord;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.logging.Handler;
import java.util.logging.Level;
import java.util.logging.LogRecord;
import java.util.logging.Logger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("LoggingInterceptor Tests")
class LoggingInterceptorTest {

    @Mock
    Tracer tracer;

    @Mock
    Instance<Tracer> tracerInstance;

    @Mock
    ContainerRequestContext requestContext;

    @Mock
    ContainerResponseContext responseContext;

    @Mock
    PayloadLoggingProperties payloadLogging;

    @Spy
    ObjectMapper objectMapper = new JsonMapper();

    @InjectMocks
    LoggingInterceptor interceptor;

    private Span span;
    private UriInfo uriInfo;

    /** What the interceptor writes to its log; spans are mocks, so the trace context is always "-,-". */
    private final List<String> logged = new ArrayList<>();
    private final Logger interceptorLog = org.jboss.logmanager.Logger.getLogger(LoggingInterceptor.class.getName());
    private final Handler capture = new Handler() {
        @Override
        public void publish(LogRecord record) {
            logged.add(record instanceof ExtLogRecord ext ? ext.getFormattedMessage() : record.getMessage());
        }

        @Override
        public void flush() {
        }

        @Override
        public void close() {
        }
    };

    private List<String> lines(String kind) {
        return logged.stream().filter(line -> line.startsWith("[-,-] " + kind + ": ")).toList();
    }

    private String requestLine() {
        List<String> lines = lines("Req");
        assertEquals(1, lines.size(), "request lines: " + logged);
        return lines.get(0);
    }

    private String responseLine() {
        List<String> lines = lines("Res");
        assertEquals(1, lines.size(), "response lines: " + logged);
        return lines.get(0);
    }

    @BeforeEach
    void setUp() {
        capture.setLevel(Level.ALL);
        interceptorLog.addHandler(capture);

        span = mock(Span.class);
        SpanBuilder spanBuilder = mock(SpanBuilder.class);
        uriInfo = mock(UriInfo.class);

        lenient().when(tracer.spanBuilder(anyString())).thenReturn(spanBuilder);
        lenient().when(tracerInstance.isResolvable()).thenReturn(true);
        lenient().when(tracerInstance.get()).thenReturn(tracer);
        lenient().when(spanBuilder.setSpanKind(any(SpanKind.class))).thenReturn(spanBuilder);
        lenient().when(spanBuilder.setParent(any(Context.class))).thenReturn(spanBuilder);
        lenient().when(spanBuilder.startSpan()).thenReturn(span);
        lenient().when(span.makeCurrent()).thenReturn(mock(Scope.class));
        lenient().when(requestContext.getUriInfo()).thenReturn(uriInfo);
        lenient().when(uriInfo.getPath()).thenReturn("/api/test");
        lenient().when(uriInfo.getRequestUri()).thenReturn(URI.create("http://localhost/api/test"));
        lenient().when(requestContext.getMethod()).thenReturn("GET");
        lenient().when(payloadLogging.enabled()).thenReturn(true);
        lenient().when(payloadLogging.maxLength()).thenReturn(1000);
        lenient().when(payloadLogging.excludedPaths()).thenReturn(Optional.empty());
    }

    @AfterEach
    void tearDown() {
        interceptorLog.removeHandler(capture);
    }

    @Test
    @DisplayName("with payload logging off, bodies are neither read nor logged")
    void testPayloadLoggingDisabled() throws IOException {
        when(payloadLogging.enabled()).thenReturn(false);
        when(requestContext.getMethod()).thenReturn("POST");
        when(requestContext.getHeaderString("Content-Type")).thenReturn("application/json");
        when(responseContext.getStatus()).thenReturn(200);

        interceptor.filter(requestContext);
        interceptor.filter(requestContext, responseContext);

        verify(requestContext, never()).getEntityStream();
        verify(responseContext, never()).getEntity();
        assertEquals("[-,-] Req: POST /api/test", requestLine());
        assertEquals("[-,-] Res: POST /api/test | 200 | 0ms", responseLine());
        verify(span, times(2)).end();
    }

    @Test
    @DisplayName("configured excluded paths are omitted like auth paths")
    void testExcludedPathsOmitted() throws IOException {
        when(payloadLogging.excludedPaths()).thenReturn(Optional.of(List.of("/api/upload")));
        when(uriInfo.getPath()).thenReturn("api/upload/foto");
        when(requestContext.getMethod()).thenReturn("POST");
        when(requestContext.getHeaderString("Content-Type")).thenReturn("application/json");
        when(responseContext.getStatus()).thenReturn(200);

        interceptor.filter(requestContext);
        interceptor.filter(requestContext, responseContext);

        verify(requestContext, never()).getEntityStream();
        verify(responseContext, never()).getEntity();
        assertEquals("[-,-] Req: POST api/upload/foto | body: [omitted]", requestLine());
        assertEquals("[-,-] Res: POST api/upload/foto | 200 | 0ms | body: [omitted]", responseLine());
    }

    @Test
    @DisplayName("max length is configurable, and zero logs the whole body")
    void testConfigurableMaxLength() throws IOException {
        String largeResponse = "x".repeat(1500);
        when(responseContext.getEntity()).thenReturn(largeResponse);
        when(responseContext.getMediaType()).thenReturn(MediaType.valueOf("application/json"));
        when(responseContext.getStatus()).thenReturn(200);

        when(payloadLogging.maxLength()).thenReturn(10);
        interceptor.filter(requestContext, responseContext);
        when(payloadLogging.maxLength()).thenReturn(0);
        interceptor.filter(requestContext, responseContext);

        assertEquals(List.of(
                "[-,-] Res: GET /api/test | 200 | 0ms | body: xxxxxxxxxx... [truncated]",
                "[-,-] Res: GET /api/test | 200 | 0ms | body: " + largeResponse), lines("Res"));
    }

    @Test
    @DisplayName("a response object is logged as its JSON, with credentials masked")
    void testResponseFilter_serializesEntityAsJson() throws IOException {
        Map<String, Object> entity = new LinkedHashMap<>();
        entity.put("username", "budi");
        entity.put("accessToken", "abc.def.ghi");
        when(responseContext.getEntity()).thenReturn(entity);
        when(responseContext.getMediaType()).thenReturn(MediaType.valueOf("application/json"));
        when(responseContext.getStatus()).thenReturn(200);

        interceptor.filter(requestContext, responseContext);

        assertEquals("[-,-] Res: GET /api/test | 200 | 0ms | body: {\"username\":\"budi\",\"accessToken\":\"***\"}",
                responseLine());
    }

    @Test
    @DisplayName("request filter logs request with JSON body")
    void testRequestFilter_withJsonPost() throws IOException {
        when(requestContext.getMethod()).thenReturn("POST");
        when(requestContext.getHeaderString("Content-Type")).thenReturn("application/json");
        String json = "{\"key\":\"value\"}";
        InputStream is = new ByteArrayInputStream(json.getBytes());
        when(requestContext.getEntityStream()).thenReturn(is);

        interceptor.filter(requestContext);

        verify(requestContext).setProperty(eq("start.time"), any());
        verify(requestContext).setProperty(eq("request.body"), eq(json));
        assertEquals("[-,-] Req: POST /api/test | body: " + json, requestLine());
        verify(span).end();
    }

    @Test
    @DisplayName("request filter masks credentials in the logged body")
    void testRequestFilter_masksCredentials() throws IOException {
        when(requestContext.getMethod()).thenReturn("POST");
        when(requestContext.getHeaderString("Content-Type")).thenReturn("application/json");
        String json = "{\"username\":\"budi\",\"password\":\"s3cr3t\"}";
        when(requestContext.getEntityStream()).thenReturn(new ByteArrayInputStream(json.getBytes()));

        interceptor.filter(requestContext);

        String masked = "{\"username\":\"budi\",\"password\":\"***\"}";
        verify(requestContext).setProperty(eq("request.body"), eq(masked));
        assertEquals("[-,-] Req: POST /api/test | body: " + masked, requestLine());
        // The original body is still passed on to the endpoint
        org.mockito.ArgumentCaptor<InputStream> forwarded = org.mockito.ArgumentCaptor.forClass(InputStream.class);
        verify(requestContext).setEntityStream(forwarded.capture());
        org.junit.jupiter.api.Assertions.assertEquals(json, new String(forwarded.getValue().readAllBytes()));
    }

    @Test
    @DisplayName("request filter masks before truncating, so a cut-off secret is not logged")
    void testRequestFilter_masksBeforeTruncating() throws IOException {
        when(requestContext.getMethod()).thenReturn("POST");
        when(requestContext.getHeaderString("Content-Type")).thenReturn("application/json");
        String secret = "S".repeat(50);
        String json = "{\"note\":\"" + "x".repeat(980) + "\",\"password\":\"" + secret + "\"}";
        when(requestContext.getEntityStream()).thenReturn(new ByteArrayInputStream(json.getBytes()));

        interceptor.filter(requestContext);

        verify(requestContext).setProperty(eq("request.body"), argThat(s -> !((String) s).contains("SSSS")));
    }

    @Test
    @DisplayName("request filter never reads or logs auth request bodies")
    void testRequestFilter_omitsAuthBody() throws IOException {
        when(uriInfo.getPath()).thenReturn("/api/auth/login");
        when(requestContext.getMethod()).thenReturn("POST");
        when(requestContext.getHeaderString("Content-Type")).thenReturn("application/json");

        interceptor.filter(requestContext);

        verify(requestContext, never()).getEntityStream();
        verify(requestContext).setProperty(eq("request.body"), eq("[omitted]"));
        assertEquals("[-,-] Req: POST /api/auth/login | body: [omitted]", requestLine());
    }

    @Test
    @DisplayName("response filter never logs auth response bodies")
    void testResponseFilter_omitsAuthBody() throws IOException {
        when(uriInfo.getPath()).thenReturn("/api/auth/refresh");
        when(requestContext.getMethod()).thenReturn("POST");
        when(requestContext.getProperty("start.time")).thenReturn(System.currentTimeMillis());
        when(responseContext.getStatus()).thenReturn(200);

        interceptor.filter(requestContext, responseContext);

        verify(responseContext, never()).getEntity();
        assertTrue(responseLine().endsWith(" | body: [omitted]"), responseLine());
    }

    @Test
    @DisplayName("customer portal auth bodies are never read or logged either")
    void testCustomerAuthBodiesOmitted() throws IOException {
        when(uriInfo.getPath()).thenReturn("api/customer/auth/login");
        when(requestContext.getMethod()).thenReturn("POST");
        when(requestContext.getHeaderString("Content-Type")).thenReturn("application/json");
        when(responseContext.getStatus()).thenReturn(200);

        interceptor.filter(requestContext);
        interceptor.filter(requestContext, responseContext);

        verify(requestContext, never()).getEntityStream();
        verify(responseContext, never()).getEntity();
        assertEquals("[-,-] Req: POST api/customer/auth/login | body: [omitted]", requestLine());
        assertEquals("[-,-] Res: POST api/customer/auth/login | 200 | 0ms | body: [omitted]", responseLine());
    }

    @Test
    @DisplayName("other customer endpoints still have their bodies logged")
    void testOtherCustomerBodiesLogged() throws IOException {
        when(uriInfo.getPath()).thenReturn("/api/customer/vehicles");
        when(requestContext.getMethod()).thenReturn("POST");
        when(requestContext.getHeaderString("Content-Type")).thenReturn("application/json");
        String json = "{\"nopol\":\"B1234XYZ\"}";
        when(requestContext.getEntityStream()).thenReturn(new ByteArrayInputStream(json.getBytes()));

        interceptor.filter(requestContext);

        assertEquals("[-,-] Req: POST /api/customer/vehicles | body: " + json, requestLine());
    }

    @Test
    @DisplayName("request filter handles GET (non-JSON) request")
    void testRequestFilter_getRequest() throws IOException {
        when(requestContext.getHeaderString("Content-Type")).thenReturn(null);

        interceptor.filter(requestContext);

        verify(requestContext).setProperty(eq("request.body"), eq(""));
        // Nothing to show, so the line carries no body part at all
        assertEquals("[-,-] Req: GET /api/test", requestLine());
    }

    @Test
    @DisplayName("request filter truncates large body")
    void testRequestFilter_truncatesLargeBody() throws IOException {
        when(requestContext.getMethod()).thenReturn("POST");
        when(requestContext.getHeaderString("Content-Type")).thenReturn("application/json");
        String largeJson = "x".repeat(1500);
        InputStream is = new ByteArrayInputStream(largeJson.getBytes());
        when(requestContext.getEntityStream()).thenReturn(is);

        interceptor.filter(requestContext);

        verify(requestContext).setProperty(eq("request.body"), argThat(s -> ((String) s).endsWith("... [truncated]")));
    }

    @Test
    @DisplayName("response filter logs response with JSON entity")
    void testResponseFilter_withJsonEntity() throws IOException {
        when(responseContext.getEntity()).thenReturn("{\"result\":\"ok\"}");
        when(responseContext.getMediaType()).thenReturn(MediaType.valueOf("application/json"));
        when(responseContext.getStatus()).thenReturn(200);

        interceptor.filter(requestContext, responseContext);

        assertEquals("[-,-] Res: GET /api/test | 200 | 0ms | body: {\"result\":\"ok\"}", responseLine());
        verify(span).end();
    }

    @Test
    @DisplayName("response filter handles null start time")
    void testResponseFilter_nullStartTime() throws IOException {
        when(requestContext.getProperty("start.time")).thenReturn(null);
        when(responseContext.getEntity()).thenReturn(null);

        interceptor.filter(requestContext, responseContext);

        verify(span).setAttribute(eq("http.response_time_ms"), eq(0L));
    }

    @Test
    @DisplayName("response filter handles non-JSON entity")
    void testResponseFilter_nonJsonEntity() throws IOException {
        when(responseContext.getEntity()).thenReturn("plain text");
        when(responseContext.getMediaType()).thenReturn(MediaType.valueOf("text/plain"));
        when(responseContext.getStatus()).thenReturn(200);

        interceptor.filter(requestContext, responseContext);

        assertEquals("[-,-] Res: GET /api/test | 200 | 0ms", responseLine());
    }

    @Test
    @DisplayName("response filter truncates large response body")
    void testResponseFilter_truncatesLargeBody() throws IOException {
        String largeResponse = "x".repeat(1500);
        when(responseContext.getEntity()).thenReturn(largeResponse);
        when(responseContext.getMediaType()).thenReturn(MediaType.valueOf("application/json"));
        when(responseContext.getStatus()).thenReturn(200);

        interceptor.filter(requestContext, responseContext);

        assertTrue(responseLine().endsWith("... [truncated]"), responseLine());
    }

    @Test
    @DisplayName("request filter handles IOException gracefully")
    void testRequestFilter_ioException() throws IOException {
        when(requestContext.getMethod()).thenReturn("POST");
        when(requestContext.getHeaderString("Content-Type")).thenReturn("application/json");
        InputStream brokenStream = mock(InputStream.class);
        when(brokenStream.read(any(byte[].class))).thenThrow(new IOException("broken"));
        when(requestContext.getEntityStream()).thenReturn(brokenStream);

        interceptor.filter(requestContext);

        verify(requestContext).setProperty(eq("request.body"), eq(""));
    }

    /** A non-JSON or absent entity is not logged, and must not blow up the response filter. */
    @Test
    @DisplayName("response filter logs no body for a non-JSON or absent entity")
    void testResponseFilter_nonJsonOrAbsentEntity() throws IOException {
        when(responseContext.getStatus()).thenReturn(200);

        when(responseContext.getEntity()).thenReturn(null);
        interceptor.filter(requestContext, responseContext);

        when(responseContext.getEntity()).thenReturn("plain text");
        when(responseContext.getMediaType()).thenReturn(null);
        interceptor.filter(requestContext, responseContext);

        when(responseContext.getMediaType()).thenReturn(MediaType.valueOf("text/plain"));
        interceptor.filter(requestContext, responseContext);

        assertEquals(List.of(
                "[-,-] Res: GET /api/test | 200 | 0ms",
                "[-,-] Res: GET /api/test | 200 | 0ms",
                "[-,-] Res: GET /api/test | 200 | 0ms"), lines("Res"));
    }

    /** Reading the entity must never turn a successful response into a failure. */
    @Test
    @DisplayName("response filter swallows a failure to read the entity")
    void testResponseFilter_entityReadFails() throws IOException {
        when(responseContext.getStatus()).thenReturn(200);
        when(responseContext.getEntity()).thenThrow(new IllegalStateException("entity already consumed"));

        assertDoesNotThrow(() -> interceptor.filter(requestContext, responseContext));
        assertEquals("[-,-] Res: GET /api/test | 200 | 0ms", responseLine());
    }

    /** Without an OpenTelemetry Tracer bean the interceptor falls back to a no-op tracer. */
    @Test
    @DisplayName("an unresolvable tracer falls back to the no-op tracer")
    void testUnresolvableTracer() throws IOException {
        when(tracerInstance.isResolvable()).thenReturn(false);

        assertDoesNotThrow(() -> interceptor.filter(requestContext));
        verify(tracerInstance, never()).get();
    }
}
