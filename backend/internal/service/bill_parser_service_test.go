package service

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestOpenRouterBillParserService_ParseBillPDF(t *testing.T) {
	ctx := context.Background()
	samplePDF := []byte("%PDF-1.4 sample utility bill")

	t.Run("returns ErrBillParserNotConfigured when API key is missing", func(t *testing.T) {
		svc := NewBillParserService(BillParserConfig{})
		_, err := svc.ParseBillPDF(ctx, "fatura.pdf", samplePDF)
		if !errors.Is(err, ErrBillParserNotConfigured) {
			t.Fatalf("expected ErrBillParserNotConfigured, got %v", err)
		}
	})

	t.Run("rejects non-PDF image with ErrBillParserPDFOnly", func(t *testing.T) {
		svc := NewBillParserService(BillParserConfig{APIKey: "sk-or-test"})
		jpegData := []byte{0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 'J', 'F', 'I', 'F'}
		_, err := svc.ParseBillPDF(ctx, "fatura.jpg", jpegData)
		if !errors.Is(err, ErrBillParserPDFOnly) {
			t.Fatalf("expected ErrBillParserPDFOnly, got %v", err)
		}
	})

	t.Run("rejects oversized PDF with ErrInvoiceFileTooLarge", func(t *testing.T) {
		svc := NewBillParserService(BillParserConfig{APIKey: "sk-or-test"})
		largePDF := append([]byte("%PDF-1.4"), make([]byte, MaxInvoiceFileSize)...)
		_, err := svc.ParseBillPDF(ctx, "big.pdf", largePDF)
		if !errors.Is(err, ErrInvoiceFileTooLarge) {
			t.Fatalf("expected ErrInvoiceFileTooLarge, got %v", err)
		}
	})

	t.Run("sends file-parser plugin and parses fenced JSON response", func(t *testing.T) {
		var capturedAuth string
		var capturedReq openRouterChatRequest

		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			capturedAuth = r.Header.Get("Authorization")
			if r.URL.Path != "/chat/completions" {
				t.Errorf("expected path /chat/completions, got %s", r.URL.Path)
			}
			if err := json.NewDecoder(r.Body).Decode(&capturedReq); err != nil {
				t.Fatalf("failed to decode request: %v", err)
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"choices": []map[string]any{
					{
						"message": map[string]string{
							"content": "```json\n{\n  \"period\": \"2026-11\",\n  \"bill_date\": \"2026-11-18\",\n  \"bill_no\": \"ISK-2026-001\",\n  \"total_bill_amount\": \"4.850,50\",\n  \"main_meter_previous\": 1200.5,\n  \"main_meter_current\": 1350.75,\n  \"meter_type_hint\": \"Su\",\n  \"description\": \"İSKİ Kasım 2026 su faturası\"\n}\n```",
						},
					},
				},
			})
		}))
		defer server.Close()

		svc := NewBillParserService(BillParserConfig{
			APIKey:    "sk-or-test-key",
			BaseURL:   server.URL,
			PDFEngine: "cloudflare-ai",
		})

		parsed, err := svc.ParseBillPDF(ctx, "iski.pdf", samplePDF)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if capturedAuth != "Bearer sk-or-test-key" {
			t.Fatalf("unexpected auth header: %s", capturedAuth)
		}
		if capturedReq.Model != defaultOpenRouterModel {
			t.Fatalf("expected default model %s, got %s", defaultOpenRouterModel, capturedReq.Model)
		}
		if len(capturedReq.Plugins) != 1 || capturedReq.Plugins[0].ID != "file-parser" || capturedReq.Plugins[0].PDF == nil || capturedReq.Plugins[0].PDF.Engine != "cloudflare-ai" {
			t.Fatalf("expected file-parser cloudflare-ai plugin, got %+v", capturedReq.Plugins)
		}
		if parsed.Period == nil || *parsed.Period != "2026-11" {
			t.Fatalf("unexpected period: %+v", parsed.Period)
		}
		if parsed.BillDate == nil || *parsed.BillDate != "2026-11-18" {
			t.Fatalf("unexpected bill_date: %+v", parsed.BillDate)
		}
		if parsed.BillNo == nil || *parsed.BillNo != "ISK-2026-001" {
			t.Fatalf("unexpected bill_no: %+v", parsed.BillNo)
		}
		if parsed.TotalBillAmount == nil || *parsed.TotalBillAmount != 4850.50 {
			t.Fatalf("unexpected total_bill_amount: %+v", parsed.TotalBillAmount)
		}
		if parsed.MainMeterPrevious == nil || *parsed.MainMeterPrevious != 1200.5 {
			t.Fatalf("unexpected main_meter_previous: %+v", parsed.MainMeterPrevious)
		}
		if parsed.MainMeterCurrent == nil || *parsed.MainMeterCurrent != 1350.75 {
			t.Fatalf("unexpected main_meter_current: %+v", parsed.MainMeterCurrent)
		}
		if parsed.MeterTypeHint == nil || *parsed.MeterTypeHint != "su" {
			t.Fatalf("unexpected meter_type_hint: %+v", parsed.MeterTypeHint)
		}
	})

	t.Run("maps HTTP 429 to ErrBillParserRateLimited", func(t *testing.T) {
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusTooManyRequests)
			_, _ = w.Write([]byte(`{"error":{"message":"rate limit exceeded"}}`))
		}))
		defer server.Close()

		svc := NewBillParserService(BillParserConfig{APIKey: "sk-or-test", BaseURL: server.URL})
		_, err := svc.ParseBillPDF(ctx, "fatura.pdf", samplePDF)
		if !errors.Is(err, ErrBillParserRateLimited) {
			t.Fatalf("expected ErrBillParserRateLimited, got %v", err)
		}
	})

	t.Run("sanitizes invalid date and negative numbers to nil", func(t *testing.T) {
		raw := `{"period":"2026-13","bill_date":"18/11/2026","total_bill_amount":-10,"main_meter_previous":null,"main_meter_current":"not-a-num","meter_type_hint":"bilinmiyor"}`
		parsed, err := parseBillResponseJSON(raw)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if parsed.Period != nil || parsed.BillDate != nil || parsed.TotalBillAmount != nil || parsed.MainMeterPrevious != nil || parsed.MainMeterCurrent != nil || parsed.MeterTypeHint != nil {
			t.Fatalf("expected invalid fields to be sanitized to nil, got %+v", parsed)
		}
	})

	t.Run("returns ErrBillParserFailed on non-JSON output", func(t *testing.T) {
		_, err := parseBillResponseJSON("I cannot read this document.")
		if !errors.Is(err, ErrBillParserFailed) {
			t.Fatalf("expected ErrBillParserFailed, got %v", err)
		}
	})

	t.Run("sends base64 PDF data URI in user content", func(t *testing.T) {
		var bodyStr string
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			var raw map[string]any
			_ = json.NewDecoder(r.Body).Decode(&raw)
			b, _ := json.Marshal(raw)
			bodyStr = string(b)
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"period\":\"2026-10\"}"}}]}`))
		}))
		defer server.Close()

		svc := NewBillParserService(BillParserConfig{APIKey: "sk-or-test", BaseURL: server.URL})
		_, err := svc.ParseBillPDF(ctx, "fatura.pdf", samplePDF)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if !strings.Contains(bodyStr, "data:application/pdf;base64,") {
			t.Fatalf("expected PDF data URI in request body, got %s", bodyStr)
		}
	})
}
