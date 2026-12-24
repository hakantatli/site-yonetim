package service

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/hakantatli/site-yonetim/internal/domain"
)

const (
	defaultOpenRouterBaseURL     = "https://openrouter.ai/api/v1"
	defaultOpenRouterModel       = "nvidia/nemotron-3.5-lightning:free"
	defaultOpenRouterVisionModel = "google/gemma-4-31b-it:free"
	defaultOpenRouterPDFEngine   = "cloudflare-ai"
	billParserHTTPTimeout        = 25 * time.Second
	billParserTotalTimeout       = 42 * time.Second
	// Generous token ceiling so reasoning models still have room for the final JSON output.
	billParserMaxTokens = 4096
)

var (
	defaultPDFModelFallbacks = []string{
		"particle-ai/particle-1:free",
		"z-ai/glm-5.3:free",
	}
	defaultVisionModelFallbacks = []string{
		"particle-ai/particle-1:free",
		"google/gemma-4-26b-a4b-it:free",
	}
)

var (
	ErrBillParserNotConfigured = errors.New("otomatik fatura okuma için OpenRouter API anahtarı tanımlı değil")
	ErrBillParserRateLimited   = errors.New("yapay zeka servisi şu an yoğun, lütfen birkaç saniye sonra tekrar deneyin")
	ErrBillParserTimeout       = errors.New("yapay zeka servisi zaman aşımına uğradı, lütfen tekrar deneyin veya alanları manuel girin")
	ErrBillParserFailed        = errors.New("fatura bilgileri otomatik okunamadı, lütfen alanları manuel doldurun")

	periodRegex = regexp.MustCompile(`^\d{4}-(0[1-9]|1[0-2])$`)
)

const billParserSystemPrompt = `Sen Türkiye'deki elektrik, su, doğal gaz ve ısı/kalorimetre kurum faturalarından (İSKİ, İGDAŞ, BEDAŞ, CK Enerji, Enerjisa, ASKİ, İZSU, BUSKİ vb.) yapılandırılmış veri çıkaran bir ayrıştırma motorusun.

Kurallar:
- Yalnızca tek bir geçerli JSON nesnesi döndür; markdown kod bloğu veya açıklama metni ekleme.
- Belgede açıkça görünmeyen veya emin olmadığın alanlar için null döndür, değer uydurma.
- Sayısal alanlarda ondalık ayırıcı olarak nokta (.) kullan, binlik ayırıcı kullanma (örnek: 4850.50).
- Çıkarılacak JSON şeması:
{
  "period": "YYYY-MM formatında fatura dönemi (ör. 2026-11) veya null",
  "bill_date": "YYYY-MM-DD formatında fatura tarihi veya null",
  "bill_no": "fatura numarası veya null",
  "total_bill_amount": "ödenecek toplam fatura tutarı (sayı) veya null",
  "main_meter_previous": "ana sayaç ilk endeksi (sayı) veya null",
  "main_meter_current": "ana sayaç son endeksi (sayı) veya null",
  "meter_type_hint": "su | elektrik | dogalgaz | isitma | null",
  "description": "kurum adı ve dönemi içeren kısa özet (ör. İSKİ Kasım 2026 su faturası) veya null"
}
- Çok zamanlı elektrik faturalarında (T1/T2/T3) tekil toplam endeks yoksa ana sayaç ilk/son endeksi için null döndür.
- İlk/son endeks yerine tüketim farkı yazma; yalnızca gerçek sayaç okuma değerlerini döndür.`

const expenseParserSystemPrompt = `Sen apartman ve site yönetimi gider fişlerinden / faturalarından yapılandırılmış veri çıkaran bir ayrıştırma motorusun.

Kurallar:
- Yalnızca tek bir geçerli JSON nesnesi döndür; markdown kod bloğu veya açıklama metni ekleme.
- Belgede açıkça görünmeyen veya emin olmadığın alanlar için null döndür, değer uydurma.
- Sayısal alanlarda ondalık ayırıcı olarak nokta (.) kullan, binlik ayırıcı kullanma (örnek: 850.50).
- Çıkarılacak JSON şeması:
{
  "category_name": "aşağıdaki aktif kategori listesinden en uygun olanın birebir adı veya null",
  "amount": "toplam ödenecek tutar (sayı) veya null",
  "expense_date": "YYYY-MM-DD formatında fiş/fatura tarihi veya null",
  "description": "tedarikçi/işlem bilgisini içeren kısa Türkçe açıklama (ör. Asansör aylık bakım faturası) veya null",
  "receipt_note": "fatura/fiş/makbuz numarası veya null"
}`

type BillParserService interface {
	ParseBill(ctx context.Context, fileName string, fileData []byte) (*domain.ParsedBillData, error)
	ParseExpense(ctx context.Context, fileName string, fileData []byte, categories []domain.ExpenseCategory) (*domain.ParsedExpenseData, error)
}

type BillParserConfig struct {
	APIKey      string
	Model       string
	VisionModel string
	BaseURL     string
	PDFEngine   string
	HTTPClient  *http.Client
}

type openRouterBillParserService struct {
	apiKey      string
	model       string
	visionModel string
	baseURL     string
	pdfEngine   string
	httpClient  *http.Client
}

func NewBillParserService(cfg BillParserConfig) BillParserService {
	model := strings.TrimSpace(cfg.Model)
	if model == "" {
		model = defaultOpenRouterModel
	}
	visionModel := strings.TrimSpace(cfg.VisionModel)
	if visionModel == "" {
		visionModel = defaultOpenRouterVisionModel
	}
	baseURL := strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/")
	if baseURL == "" {
		baseURL = defaultOpenRouterBaseURL
	}
	pdfEngine := strings.TrimSpace(cfg.PDFEngine)
	if pdfEngine == "" {
		pdfEngine = defaultOpenRouterPDFEngine
	}
	client := cfg.HTTPClient
	if client == nil {
		// Stay below the server's 60s request timeout so OpenRouter timeouts return a clean error.
		client = &http.Client{Timeout: billParserHTTPTimeout}
	}
	return &openRouterBillParserService{
		apiKey:      strings.TrimSpace(cfg.APIKey),
		model:       model,
		visionModel: visionModel,
		baseURL:     baseURL,
		pdfEngine:   pdfEngine,
		httpClient:  client,
	}
}

type openRouterChatRequest struct {
	Model       string               `json:"model"`
	Temperature float64              `json:"temperature"`
	MaxTokens   int                  `json:"max_tokens,omitempty"`
	Reasoning   *openRouterReasoning `json:"reasoning,omitempty"`
	Messages    []openRouterMessage  `json:"messages"`
	Plugins     []openRouterPlugin   `json:"plugins,omitempty"`
}

type openRouterReasoning struct {
	Effort string `json:"effort,omitempty"`
}

type openRouterMessage struct {
	Role    string `json:"role"`
	Content any    `json:"content"`
}

type openRouterContentPart struct {
	Type     string                  `json:"type"`
	Text     string                  `json:"text,omitempty"`
	File     *openRouterFilePart     `json:"file,omitempty"`
	ImageURL *openRouterImageURLPart `json:"image_url,omitempty"`
}

type openRouterImageURLPart struct {
	URL string `json:"url"`
}

type openRouterFilePart struct {
	Filename string `json:"filename"`
	FileData string `json:"file_data"`
}

type openRouterPlugin struct {
	ID  string               `json:"id"`
	PDF *openRouterPDFConfig `json:"pdf,omitempty"`
}

type openRouterPDFConfig struct {
	Engine string `json:"engine"`
}

type openRouterChatResponse struct {
	Choices []struct {
		Message struct {
			Content   string `json:"content"`
			Reasoning string `json:"reasoning,omitempty"`
		} `json:"message"`
		FinishReason string `json:"finish_reason,omitempty"`
	} `json:"choices"`
	Error *struct {
		Message string `json:"message"`
		Code    any    `json:"code"`
	} `json:"error,omitempty"`
}

func (s *openRouterBillParserService) ParseBill(ctx context.Context, fileName string, fileData []byte) (*domain.ParsedBillData, error) {
	if s.apiKey == "" {
		return nil, ErrBillParserNotConfigured
	}

	var namePtr *string
	cleanName := strings.TrimSpace(fileName)
	if cleanName != "" {
		namePtr = &cleanName
	}

	detectedType, err := validateInvoiceFile(namePtr, fileData)
	if err != nil {
		return nil, err
	}

	if cleanName == "" {
		switch detectedType {
		case "application/pdf":
			cleanName = "fatura.pdf"
		case "image/png":
			cleanName = "fatura.png"
		case "image/webp":
			cleanName = "fatura.webp"
		default:
			cleanName = "fatura.jpg"
		}
	}

	body, err := s.callOpenRouterWithFallback(
		ctx,
		cleanName,
		detectedType,
		fileData,
		billParserSystemPrompt,
		"Bu fatura belgesinden dönem, fatura tarihi, fatura no, toplam tutar, ana sayaç ilk/son endeks ve hizmet türü bilgilerini JSON olarak çıkar.",
	)
	if err != nil {
		return nil, err
	}

	return parseBillResponseJSON(body)
}

func (s *openRouterBillParserService) ParseExpense(
	ctx context.Context,
	fileName string,
	fileData []byte,
	categories []domain.ExpenseCategory,
) (*domain.ParsedExpenseData, error) {
	if s.apiKey == "" {
		return nil, ErrBillParserNotConfigured
	}

	var namePtr *string
	cleanName := strings.TrimSpace(fileName)
	if cleanName != "" {
		namePtr = &cleanName
	}

	detectedType, err := validateInvoiceFile(namePtr, fileData)
	if err != nil {
		return nil, err
	}
	if cleanName == "" {
		cleanName = defaultFileNameForMIME(detectedType)
	}

	userPrompt := buildExpenseUserPrompt(categories)
	body, err := s.callOpenRouterWithFallback(
		ctx,
		cleanName,
		detectedType,
		fileData,
		expenseParserSystemPrompt,
		userPrompt,
	)
	if err != nil {
		return nil, err
	}

	return parseExpenseResponseJSON(body, categories)
}

func defaultFileNameForMIME(mimeType string) string {
	switch mimeType {
	case "application/pdf":
		return "fatura.pdf"
	case "image/png":
		return "fatura.png"
	case "image/webp":
		return "fatura.webp"
	default:
		return "fatura.jpg"
	}
}

func buildExpenseUserPrompt(categories []domain.ExpenseCategory) string {
	if len(categories) == 0 {
		return "Bu gider fişi/faturasından tutar, tarih, açıklama, fiş/fatura numarası bilgilerini JSON olarak çıkar."
	}
	names := make([]string, 0, len(categories))
	for _, c := range categories {
		if c.IsActive && strings.TrimSpace(c.Name) != "" {
			names = append(names, strings.TrimSpace(c.Name))
		}
	}
	if len(names) == 0 {
		return "Bu gider fişi/faturasından tutar, tarih, açıklama, fiş/fatura numarası bilgilerini JSON olarak çıkar."
	}
	return fmt.Sprintf(
		"Aktif masraf kategorileri: [%s]. Bu gider fişi/faturasından uygun category_name (listedeki isimlerden birebir biri), tutar, tarih, açıklama ve fiş/fatura numarası bilgilerini JSON olarak çıkar.",
		strings.Join(names, ", "),
	)
}

func (s *openRouterBillParserService) buildModelChain(mimeType string) []string {
	var raw []string
	if mimeType == "application/pdf" {
		raw = append([]string{s.model}, defaultPDFModelFallbacks...)
	} else {
		// Nemotron models configured for PDFs are text-only; route bill photos through vision models.
		raw = append([]string{s.visionModel}, defaultVisionModelFallbacks...)
	}

	seen := make(map[string]bool, len(raw))
	chain := make([]string, 0, len(raw))
	for _, m := range raw {
		m = strings.TrimSpace(m)
		if m != "" && !seen[m] {
			seen[m] = true
			chain = append(chain, m)
		}
	}
	return chain
}

func (s *openRouterBillParserService) callOpenRouterWithFallback(
	ctx context.Context,
	fileName, mimeType string,
	fileData []byte,
	systemPrompt, userPrompt string,
) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, billParserTotalTimeout)
	defer cancel()

	models := s.buildModelChain(mimeType)
	var lastErr error
	allRateLimited := true

	for _, model := range models {
		if ctx.Err() != nil {
			if lastErr == nil {
				lastErr = ErrBillParserTimeout
			}
			break
		}

		content, err := s.callOpenRouterModel(ctx, model, fileName, mimeType, fileData, systemPrompt, userPrompt)
		if err == nil {
			return content, nil
		}

		// Do not burn fallback calls when the API key itself is rejected.
		if strings.Contains(err.Error(), "yetkisiz") {
			return "", err
		}

		if !errors.Is(err, ErrBillParserRateLimited) {
			allRateLimited = false
		}
		lastErr = err
		slog.Warn("openrouter model attempt failed, trying fallback", "model", model, "error", err)
	}

	if allRateLimited && lastErr != nil {
		return "", ErrBillParserRateLimited
	}
	if lastErr != nil {
		return "", lastErr
	}
	return "", ErrBillParserFailed
}

func (s *openRouterBillParserService) callOpenRouterModel(
	ctx context.Context,
	model, fileName, mimeType string,
	fileData []byte,
	systemPrompt, userPrompt string,
) (string, error) {
	dataURI := "data:" + mimeType + ";base64," + base64.StdEncoding.EncodeToString(fileData)

	var mediaPart openRouterContentPart
	var plugins []openRouterPlugin
	if mimeType == "application/pdf" {
		mediaPart = openRouterContentPart{
			Type: "file",
			File: &openRouterFilePart{
				Filename: fileName,
				FileData: dataURI,
			},
		}
		plugins = []openRouterPlugin{
			{
				ID:  "file-parser",
				PDF: &openRouterPDFConfig{Engine: s.pdfEngine},
			},
		}
	} else {
		mediaPart = openRouterContentPart{
			Type: "image_url",
			ImageURL: &openRouterImageURLPart{
				URL: dataURI,
			},
		}
	}

	reqPayload := openRouterChatRequest{
		Model:       model,
		Temperature: 0,
		MaxTokens:   billParserMaxTokens,
		// Keep reasoning low so reasoning models respond well inside the reverse proxy timeout.
		Reasoning: &openRouterReasoning{Effort: "low"},
		Messages: []openRouterMessage{
			{
				Role:    "system",
				Content: systemPrompt,
			},
			{
				Role: "user",
				Content: []openRouterContentPart{
					{
						Type: "text",
						Text: userPrompt,
					},
					mediaPart,
				},
			},
		},
		Plugins: plugins,
	}

	jsonBytes, err := json.Marshal(reqPayload)
	if err != nil {
		return "", ErrBillParserFailed
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, s.baseURL+"/chat/completions", bytes.NewReader(jsonBytes))
	if err != nil {
		return "", ErrBillParserFailed
	}
	httpReq.Header.Set("Authorization", "Bearer "+s.apiKey)
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("HTTP-Referer", "https://binaportal.com")
	httpReq.Header.Set("X-Title", "BinaPortal")

	resp, err := s.httpClient.Do(httpReq)
	if err != nil {
		slog.Warn("openrouter request failed", "model", model, "error", err)
		if errors.Is(err, context.DeadlineExceeded) || strings.Contains(strings.ToLower(err.Error()), "timeout") {
			return "", ErrBillParserTimeout
		}
		return "", ErrBillParserFailed
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", ErrBillParserFailed
	}

	if resp.StatusCode == http.StatusTooManyRequests {
		slog.Warn("openrouter rate limited", "model", model, "status", resp.StatusCode, "body", truncateForLog(respBytes))
		return "", ErrBillParserRateLimited
	}

	var parsedResp openRouterChatResponse
	_ = json.Unmarshal(respBytes, &parsedResp)

	if resp.StatusCode < 200 || resp.StatusCode >= 300 || parsedResp.Error != nil {
		slog.Warn("openrouter returned error", "model", model, "status", resp.StatusCode, "body", truncateForLog(respBytes))
		if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
			return "", fmt.Errorf("%w (OpenRouter API anahtarı yetkisiz: HTTP %d)", ErrBillParserFailed, resp.StatusCode)
		}
		if parsedResp.Error != nil && strings.TrimSpace(parsedResp.Error.Message) != "" {
			return "", fmt.Errorf("%w (OpenRouter HTTP %d: %s)", ErrBillParserFailed, resp.StatusCode, strings.TrimSpace(parsedResp.Error.Message))
		}
		return "", fmt.Errorf("%w (OpenRouter HTTP %d)", ErrBillParserFailed, resp.StatusCode)
	}

	if len(parsedResp.Choices) == 0 {
		slog.Warn("openrouter returned empty choices", "model", model, "body", truncateForLog(respBytes))
		return "", fmt.Errorf("%w (OpenRouter boş yanıt döndürdü)", ErrBillParserFailed)
	}

	choice := parsedResp.Choices[0]
	content := strings.TrimSpace(choice.Message.Content)
	if content == "" && strings.TrimSpace(choice.Message.Reasoning) != "" {
		// Some reasoning models occasionally place the final JSON inside the reasoning field.
		if extracted := extractJSONObject(choice.Message.Reasoning); extracted != "" {
			content = extracted
		}
	}
	if content == "" {
		slog.Warn("openrouter returned empty content",
			"model", model,
			"finish_reason", choice.FinishReason,
			"has_reasoning", choice.Message.Reasoning != "",
			"body", truncateForLog(respBytes),
		)
		return "", fmt.Errorf("%w (model boş içerik döndürdü)", ErrBillParserFailed)
	}

	return content, nil
}

// parseBillResponseJSON extracts and validates JSON from LLM output, tolerating markdown fences and numeric strings.
func parseBillResponseJSON(rawContent string) (*domain.ParsedBillData, error) {
	jsonStr := extractJSONObject(rawContent)
	if jsonStr == "" {
		slog.Warn("bill parser output missing json object", "raw", truncateForLog([]byte(rawContent)))
		return nil, ErrBillParserFailed
	}

	var raw struct {
		Period            *string `json:"period"`
		BillDate          *string `json:"bill_date"`
		BillNo            *string `json:"bill_no"`
		TotalBillAmount   any     `json:"total_bill_amount"`
		MainMeterPrevious any     `json:"main_meter_previous"`
		MainMeterCurrent  any     `json:"main_meter_current"`
		MeterTypeHint     *string `json:"meter_type_hint"`
		Description       *string `json:"description"`
	}
	if err := json.Unmarshal([]byte(jsonStr), &raw); err != nil {
		slog.Warn("bill parser failed to decode json", "error", err, "json", truncateForLog([]byte(jsonStr)))
		return nil, ErrBillParserFailed
	}

	result := &domain.ParsedBillData{
		TotalBillAmount:   parseNonNegativeNumber(raw.TotalBillAmount),
		MainMeterPrevious: parseNonNegativeNumber(raw.MainMeterPrevious),
		MainMeterCurrent:  parseNonNegativeNumber(raw.MainMeterCurrent),
		BillNo:            trimOptionalString(raw.BillNo),
		Description:       trimOptionalString(raw.Description),
		MeterTypeHint:     normalizeMeterTypeHint(raw.MeterTypeHint),
	}

	if p := trimOptionalString(raw.Period); p != nil && periodRegex.MatchString(*p) {
		result.Period = p
	}
	if d := trimOptionalString(raw.BillDate); d != nil {
		if _, err := time.Parse("2006-01-02", *d); err == nil {
			result.BillDate = d
		}
	}

	if result.TotalBillAmount != nil && *result.TotalBillAmount == 0 {
		result.TotalBillAmount = nil
	}

	return result, nil
}

func parseExpenseResponseJSON(rawContent string, categories []domain.ExpenseCategory) (*domain.ParsedExpenseData, error) {
	jsonStr := extractJSONObject(rawContent)
	if jsonStr == "" {
		slog.Warn("expense parser output missing json object", "raw", truncateForLog([]byte(rawContent)))
		return nil, ErrBillParserFailed
	}

	var raw struct {
		CategoryName *string `json:"category_name"`
		Amount       any     `json:"amount"`
		ExpenseDate  *string `json:"expense_date"`
		Description  *string `json:"description"`
		ReceiptNote  *string `json:"receipt_note"`
	}
	if err := json.Unmarshal([]byte(jsonStr), &raw); err != nil {
		slog.Warn("expense parser failed to decode json", "error", err, "json", truncateForLog([]byte(jsonStr)))
		return nil, ErrBillParserFailed
	}

	result := &domain.ParsedExpenseData{
		Amount:      parseNonNegativeNumber(raw.Amount),
		Description: trimOptionalString(raw.Description),
		ReceiptNote: trimOptionalString(raw.ReceiptNote),
	}
	if result.Amount != nil && *result.Amount == 0 {
		result.Amount = nil
	}

	if d := trimOptionalString(raw.ExpenseDate); d != nil {
		if _, err := time.Parse("2006-01-02", *d); err == nil {
			result.ExpenseDate = d
		}
	}

	if matched := matchExpenseCategory(trimOptionalString(raw.CategoryName), categories); matched != nil {
		id := matched.ID
		name := matched.Name
		result.CategoryID = &id
		result.CategoryName = &name
	}

	return result, nil
}

func matchExpenseCategory(hint *string, categories []domain.ExpenseCategory) *domain.ExpenseCategory {
	if hint == nil {
		return nil
	}
	target := strings.ToLower(strings.TrimSpace(*hint))
	for i := range categories {
		if !categories[i].IsActive {
			continue
		}
		if strings.ToLower(strings.TrimSpace(categories[i].Name)) == target {
			return &categories[i]
		}
	}
	for i := range categories {
		if !categories[i].IsActive {
			continue
		}
		name := strings.ToLower(strings.TrimSpace(categories[i].Name))
		if name != "" && (strings.Contains(name, target) || strings.Contains(target, name)) {
			return &categories[i]
		}
	}
	return nil
}

func extractJSONObject(s string) string {
	trimmed := strings.TrimSpace(s)
	trimmed = strings.TrimPrefix(trimmed, "```json")
	trimmed = strings.TrimPrefix(trimmed, "```JSON")
	trimmed = strings.TrimPrefix(trimmed, "```")
	trimmed = strings.TrimSuffix(trimmed, "```")
	trimmed = strings.TrimSpace(trimmed)

	start := strings.IndexByte(trimmed, '{')
	end := strings.LastIndexByte(trimmed, '}')
	if start == -1 || end == -1 || end <= start {
		return ""
	}
	return trimmed[start : end+1]
}

func parseNonNegativeNumber(v any) *float64 {
	if v == nil {
		return nil
	}
	var val float64
	switch typed := v.(type) {
	case float64:
		val = typed
	case string:
		cleaned := strings.TrimSpace(typed)
		if cleaned == "" || strings.EqualFold(cleaned, "null") {
			return nil
		}
		// Handle Turkish decimal comma (e.g. "4850,50" or "4.850,50") when present.
		if strings.Contains(cleaned, ",") {
			cleaned = strings.ReplaceAll(cleaned, ".", "")
			cleaned = strings.ReplaceAll(cleaned, ",", ".")
		}
		parsed, err := strconv.ParseFloat(cleaned, 64)
		if err != nil {
			return nil
		}
		val = parsed
	default:
		return nil
	}
	if val < 0 {
		return nil
	}
	return &val
}

func trimOptionalString(v *string) *string {
	if v == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*v)
	if trimmed == "" || strings.EqualFold(trimmed, "null") {
		return nil
	}
	return &trimmed
}

func normalizeMeterTypeHint(v *string) *string {
	trimmed := trimOptionalString(v)
	if trimmed == nil {
		return nil
	}
	lower := strings.ToLower(*trimmed)
	switch {
	case strings.Contains(lower, "su") || strings.Contains(lower, "water"):
		res := "su"
		return &res
	case strings.Contains(lower, "elektrik") || strings.Contains(lower, "electric"):
		res := "elektrik"
		return &res
	case strings.Contains(lower, "gaz") || strings.Contains(lower, "gas"):
		res := "dogalgaz"
		return &res
	case strings.Contains(lower, "ısı") || strings.Contains(lower, "isi") || strings.Contains(lower, "kalorimetre") || strings.Contains(lower, "heat"):
		res := "isitma"
		return &res
	default:
		return nil
	}
}

func truncateForLog(b []byte) string {
	const maxLen = 500
	if len(b) <= maxLen {
		return string(b)
	}
	return fmt.Sprintf("%s...(truncated)", string(b[:maxLen]))
}
