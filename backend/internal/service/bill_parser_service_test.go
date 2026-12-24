package service

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/hakantatli/site-yonetim/internal/domain"
)

func TestOpenRouterBillParserService_ParseBillPDF(t *testing.T) {
	ctx := context.Background()
	samplePDF := []byte("%PDF-1.4 sample utility bill")

	t.Run("returns ErrBillParserNotConfigured when API key is missing", func(t *testing.T) {
		svc := NewBillParserService(BillParserConfig{})
		_, err := svc.ParseBill(ctx, "fatura.pdf", samplePDF)
		if !errors.Is(err, ErrBillParserNotConfigured) {
			t.Fatalf("expected ErrBillParserNotConfigured, got %v", err)
		}
	})

	t.Run("rejects unsupported file type with ErrInvalidInvoiceFileType", func(t *testing.T) {
		svc := NewBillParserService(BillParserConfig{APIKey: "sk-or-test"})
		_, err := svc.ParseBill(ctx, "fatura.txt", []byte("plain text"))
		if !errors.Is(err, ErrInvalidInvoiceFileType) {
			t.Fatalf("expected ErrInvalidInvoiceFileType, got %v", err)
		}
	})

	t.Run("routes JPEG image to vision model using image_url without file-parser plugin", func(t *testing.T) {
		var capturedReq openRouterChatRequest
		var capturedRaw string

		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if err := json.NewDecoder(r.Body).Decode(&capturedReq); err != nil {
				t.Fatalf("failed to decode request: %v", err)
			}
			b, _ := json.Marshal(capturedReq)
			capturedRaw = string(b)
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"period\":\"2026-12\",\"total_bill_amount\":1250.75,\"main_meter_previous\":500,\"main_meter_current\":540,\"meter_type_hint\":\"elektrik\"}"}}]}`))
		}))
		defer server.Close()

		svc := NewBillParserService(BillParserConfig{
			APIKey:  "sk-or-test",
			BaseURL: server.URL,
		})
		jpegData := []byte{0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 'J', 'F', 'I', 'F'}
		parsed, err := svc.ParseBill(ctx, "fatura.jpg", jpegData)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if capturedReq.Model != defaultOpenRouterVisionModel {
			t.Fatalf("expected vision model %s, got %s", defaultOpenRouterVisionModel, capturedReq.Model)
		}
		if len(capturedReq.Plugins) != 0 {
			t.Fatalf("expected no plugins for image request, got %+v", capturedReq.Plugins)
		}
		if !strings.Contains(capturedRaw, "data:image/jpeg;base64,") || !strings.Contains(capturedRaw, `"image_url"`) {
			t.Fatalf("expected image_url jpeg data URI, got %s", capturedRaw)
		}
		if parsed.TotalBillAmount == nil || *parsed.TotalBillAmount != 1250.75 {
			t.Fatalf("unexpected total_bill_amount: %+v", parsed.TotalBillAmount)
		}
		if parsed.MeterTypeHint == nil || *parsed.MeterTypeHint != "elektrik" {
			t.Fatalf("unexpected meter_type_hint: %+v", parsed.MeterTypeHint)
		}
	})

	t.Run("rejects oversized PDF with ErrInvoiceFileTooLarge", func(t *testing.T) {
		svc := NewBillParserService(BillParserConfig{APIKey: "sk-or-test"})
		largePDF := append([]byte("%PDF-1.4"), make([]byte, MaxInvoiceFileSize)...)
		_, err := svc.ParseBill(ctx, "big.pdf", largePDF)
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

		parsed, err := svc.ParseBill(ctx, "iski.pdf", samplePDF)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if capturedAuth != "Bearer sk-or-test-key" {
			t.Fatalf("unexpected auth header: %s", capturedAuth)
		}
		if capturedReq.Model != defaultOpenRouterModel {
			t.Fatalf("expected default model %s, got %s", defaultOpenRouterModel, capturedReq.Model)
		}
		if capturedReq.MaxTokens != billParserMaxTokens {
			t.Fatalf("expected max_tokens %d, got %d", billParserMaxTokens, capturedReq.MaxTokens)
		}
		if capturedReq.Reasoning == nil || capturedReq.Reasoning.Effort != "low" {
			t.Fatalf("expected low reasoning effort, got %+v", capturedReq.Reasoning)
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
		_, err := svc.ParseBill(ctx, "fatura.pdf", samplePDF)
		if !errors.Is(err, ErrBillParserRateLimited) {
			t.Fatalf("expected ErrBillParserRateLimited, got %v", err)
		}
	})

	t.Run("surfaces unauthorized API key details on HTTP 401", func(t *testing.T) {
		attempts := 0
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			attempts++
			w.WriteHeader(http.StatusUnauthorized)
			_, _ = w.Write([]byte(`{"error":{"message":"User not found"}}`))
		}))
		defer server.Close()

		svc := NewBillParserService(BillParserConfig{APIKey: "sk-or-bad", BaseURL: server.URL})
		_, err := svc.ParseBill(ctx, "fatura.pdf", samplePDF)
		if !errors.Is(err, ErrBillParserFailed) || !strings.Contains(err.Error(), "yetkisiz") {
			t.Fatalf("expected unauthorized error detail, got %v", err)
		}
		if attempts != 1 {
			t.Fatalf("expected immediate stop on HTTP 401 without fallback retries, got %d attempts", attempts)
		}
	})

	t.Run("falls back to next model on HTTP 429 or empty content", func(t *testing.T) {
		var triedModels []string
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			var req openRouterChatRequest
			_ = json.NewDecoder(r.Body).Decode(&req)
			triedModels = append(triedModels, req.Model)

			if len(triedModels) == 1 {
				w.WriteHeader(http.StatusTooManyRequests)
				_, _ = w.Write([]byte(`{"error":{"message":"rate limit"}}`))
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"period\":\"2026-12\",\"total_bill_amount\":320.5}"}}]}`))
		}))
		defer server.Close()

		svc := NewBillParserService(BillParserConfig{APIKey: "sk-or-test", BaseURL: server.URL})
		jpegData := []byte{0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 'J', 'F', 'I', 'F'}
		parsed, err := svc.ParseBill(ctx, "fatura.jpg", jpegData)
		if err != nil {
			t.Fatalf("unexpected error after fallback: %v", err)
		}
		if len(triedModels) != 2 || triedModels[0] != defaultOpenRouterVisionModel || triedModels[1] != "particle-ai/particle-1:free" {
			t.Fatalf("unexpected fallback sequence: %v", triedModels)
		}
		if parsed.TotalBillAmount == nil || *parsed.TotalBillAmount != 320.5 {
			t.Fatalf("unexpected total_bill_amount: %+v", parsed.TotalBillAmount)
		}
	})

	t.Run("extracts JSON from reasoning field when content is empty", func(t *testing.T) {
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"","reasoning":"Here is the result:\n{\"period\":\"2026-11\",\"total_bill_amount\":999.9}"}}]}`))
		}))
		defer server.Close()

		svc := NewBillParserService(BillParserConfig{APIKey: "sk-or-test", BaseURL: server.URL})
		parsed, err := svc.ParseBill(ctx, "fatura.pdf", samplePDF)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if parsed.TotalBillAmount == nil || *parsed.TotalBillAmount != 999.9 {
			t.Fatalf("unexpected total_bill_amount: %+v", parsed.TotalBillAmount)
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
		_, err := svc.ParseBill(ctx, "fatura.pdf", samplePDF)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if !strings.Contains(bodyStr, "data:application/pdf;base64,") {
			t.Fatalf("expected PDF data URI in request body, got %s", bodyStr)
		}
	})
}

func TestOpenRouterBillParserService_ParseExpense(t *testing.T) {
	ctx := context.Background()
	categories := []domain.ExpenseCategory{
		{ID: "cat-1", Name: "Asansör Bakımı", IsActive: true},
		{ID: "cat-2", Name: "Temizlik", IsActive: true},
		{ID: "cat-3", Name: "Eski Kategori", IsActive: false},
	}

	t.Run("parses expense receipt image and matches active site category", func(t *testing.T) {
		var capturedPrompt string
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			var req openRouterChatRequest
			_ = json.NewDecoder(r.Body).Decode(&req)
			b, _ := json.Marshal(req)
			capturedPrompt = string(b)
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"category_name\":\"Asansör Bakımı\",\"amount\":\"1.450,25\",\"expense_date\":\"2026-12-20\",\"description\":\"Aralık ayı asansör bakımı\",\"receipt_note\":\"FT-2026-77\"}"}}]}`))
		}))
		defer server.Close()

		svc := NewBillParserService(BillParserConfig{APIKey: "sk-or-test", BaseURL: server.URL})
		jpegData := []byte{0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 'J', 'F', 'I', 'F'}
		parsed, err := svc.ParseExpense(ctx, "fis.jpg", jpegData, categories)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if !strings.Contains(capturedPrompt, "Asansör Bakımı") || strings.Contains(capturedPrompt, "Eski Kategori") {
			t.Fatalf("expected only active categories in prompt, got %s", capturedPrompt)
		}
		if parsed.CategoryID == nil || *parsed.CategoryID != "cat-1" {
			t.Fatalf("expected matched category cat-1, got %+v", parsed.CategoryID)
		}
		if parsed.Amount == nil || *parsed.Amount != 1450.25 {
			t.Fatalf("unexpected amount: %+v", parsed.Amount)
		}
		if parsed.ExpenseDate == nil || *parsed.ExpenseDate != "2026-12-20" {
			t.Fatalf("unexpected expense_date: %+v", parsed.ExpenseDate)
		}
		if parsed.ReceiptNote == nil || *parsed.ReceiptNote != "FT-2026-77" {
			t.Fatalf("unexpected receipt_note: %+v", parsed.ReceiptNote)
		}
	})

	t.Run("ignores invalid date and unmatched category name", func(t *testing.T) {
		parsed, err := parseExpenseResponseJSON(`{"category_name":"Bilinmeyen","amount":0,"expense_date":"20/12/2026","description":"  "}`, categories)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if parsed.CategoryID != nil || parsed.Amount != nil || parsed.ExpenseDate != nil || parsed.Description != nil {
			t.Fatalf("expected invalid fields to be nil, got %+v", parsed)
		}
	})
}
