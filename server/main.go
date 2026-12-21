package main

import (
	"encoding/json"
	"errors"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	serverID = "qihang-go/1.0.0"
	maxBytes = 2 << 20
	tokenTTL = 30 * 24 * time.Hour
)

func main() {
	host, port := os.Getenv("HOST"), os.Getenv("PORT")
	if host == "" {
		host = "127.0.0.1"
	}
	if port == "" {
		port = "8787"
	}
	app, err := openServer("data/users.json")
	if err != nil {
		log.Fatal(err)
	}
	srv := &http.Server{
		Addr: net.JoinHostPort(host, port), Handler: app,
		ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second,
		WriteTimeout: 30 * time.Second, IdleTimeout: 60 * time.Second,
	}
	log.Printf("启航同步服务 http://%s", srv.Addr)
	log.Fatal(srv.ListenAndServe())
}

type object = map[string]any

type response struct {
	Status int    `json:"-"`
	OK     bool   `json:"ok"`
	Error  object `json:"error,omitempty"`
	Data   any    `json:"data,omitempty"`
}

func success(data any) response {
	return response{Status: 200, OK: true, Data: data}
}

func failure(status int, code, message string) response {
	return response{Status: status, Error: object{"code": code, "message": message}}
}

var methods = map[string]string{
	"/api/v1/health":        "GET",
	"/api/v1/meta":          "GET",
	"/api/v1/auth/register": "POST",
	"/api/v1/auth/login":    "POST",
	"/api/v1/auth/logout":   "POST",
	"/api/v1/auth/session":  "GET",
	"/api/v1/sync":          "GET, PUT, DELETE",
}

func (s *server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Access-Control-Allow-Origin", "*")
	h.Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
	h.Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-QSP-Version")
	h.Set("Access-Control-Max-Age", "86400")
	h.Set("Cache-Control", "no-store")
	h.Set("X-QSP-Server", serverID)
	if r.Method == "OPTIONS" {
		w.WriteHeader(204)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxBytes)
	result := s.route(r)
	h.Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(result.Status)
	enc := json.NewEncoder(w)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(result); err != nil {
		log.Printf("响应写入失败: %v", err)
	}
}

func (s *server) route(r *http.Request) response {
	if v := r.Header.Get("X-QSP-Version"); v != "" && v != "1" {
		return failure(400, "UNSUPPORTED_VERSION", "服务器仅支持 QSP v1")
	}
	allowed, found := methods[r.URL.Path]
	if !found {
		return failure(404, "NOT_FOUND", "接口不存在")
	}
	if !slices.Contains(strings.Split(allowed, ", "), r.Method) {
		return failure(405, "METHOD_NOT_ALLOWED", "不支持的请求方法")
	}

	body, err := io.ReadAll(r.Body)
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		return failure(413, "PAYLOAD_TOO_LARGE", "请求体超过 2 MiB 限制")
	}
	if err != nil || !utf8.Valid(body) {
		return failure(400, "BAD_REQUEST", "无法读取 UTF-8 请求体")
	}

	switch r.URL.Path {
	case "/api/v1/health":
		return success(object{"status": "ok", "time": time.Now().UTC()})
	case "/api/v1/meta":
		return success(object{
			"name": "启航同步服务器", "protocol": "qsp", "protocolVersion": 1,
			"server": serverID, "authScheme": "Bearer", "tokenTtlSeconds": int(tokenTTL.Seconds()),
			"maxPayloadBytes": maxBytes,
		})
	case "/api/v1/auth/register", "/api/v1/auth/login":
		ip, _, _ := net.SplitHostPort(r.RemoteAddr)
		return s.auth(ip, r.URL.Path == "/api/v1/auth/register", body)
	}

	parts := strings.Fields(r.Header.Get("Authorization"))
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
		return unauthorized()
	}
	return s.authorized(parts[1], r.URL.Path, r.Method, body)
}

func unauthorized() response {
	return failure(401, "UNAUTHORIZED", "未登录或令牌已失效")
}
