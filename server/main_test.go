package main

import (
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSync(t *testing.T) {
	path := filepath.Join(t.TempDir(), "users.json")
	app, err := openServer(path)
	if err != nil {
		t.Fatal(err)
	}
	token := ""
	call := func(method, route, body string, status int) object {
		t.Helper()
		req := httptest.NewRequest(method, "/api/v1/"+route, strings.NewReader(body))
		req.Header.Set("X-QSP-Version", "1")
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		app.ServeHTTP(w, req)
		if w.Code != status || w.Header().Get("Access-Control-Allow-Origin") == "" {
			t.Fatalf("%s %s: HTTP %d, 预期 %d", method, route, w.Code, status)
		}
		if status == 204 {
			return nil
		}
		var result struct {
			OK    bool
			Data  object
			Error struct{ Code string }
		}
		if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
			t.Fatal(err)
		}
		if result.OK != (status < 400) || (status == 409 && route == "sync" && result.Error.Code != "CONFLICT") {
			t.Fatalf("响应格式或错误码不正确: %s", route)
		}
		return result.Data
	}

	call("OPTIONS", "sync", "", 204)
	call("GET", "health", "", 200)
	call("GET", "meta", "", 200)
	call("GET", "sync", "", 401)
	const credentials = `{"username":"Demo","password":"demo1234"}`
	token = call("POST", "auth/register", credentials, 201)["token"].(string)
	call("POST", "auth/register", strings.ToLower(credentials), 409)
	call("GET", "auth/session", "", 200)
	if data := call("GET", "sync", "", 200); data["rev"] != float64(0) || data["payload"] != nil {
		t.Fatal("初始快照有误")
	}
	const payload = `{"schema":1,"groups":[{"id":"g","name":"首页","items":[{"id":"a","kind":"widget","widget":"clock","title":"时钟","config":{}},{"id":"b","kind":"folder","title":"常用","items":[{"id":"c","title":"站点","url":"https://example.org"}]}]}],"extra":true}`
	const put = `{"baseRev":0,"payload":` + payload + `}`
	call("PUT", "sync", strings.Replace(put, "https://", "file://", 1), 400)
	call("PUT", "sync", strings.Repeat(" ", maxBytes+1), 413)
	call("PUT", "sync", put, 200)
	if call("PUT", "sync", put, 409)["rev"] != float64(1) {
		t.Fatal("冲突响应缺少当前版本")
	}

	app, err = openServer(path)
	if err != nil {
		t.Fatal(err)
	}
	data := call("GET", "sync", "", 200)
	if data["rev"] != float64(1) || data["payload"].(object)["extra"] != true {
		t.Fatal("重启后快照不完整")
	}
	call("PUT", "sync", strings.Replace(put, ":0", ":null", 1), 200)
	call("DELETE", "sync", "", 200)
	if data := call("GET", "sync", "", 200); data["rev"] != float64(3) || data["payload"] != nil {
		t.Fatal("清空后版本或载荷有误")
	}
	call("POST", "auth/logout", "", 200)
	call("GET", "auth/session", "", 401)
	call("POST", "auth/login", strings.ToLower(credentials), 200)
}

func TestNodeAccount(t *testing.T) {
	// 固定测试向量来自 Node.js crypto.scryptSync，使用示例账号。
	const fixture = `{"version":1,"users":[{"id":"u_1","username":"demo","salt":"00112233445566778899aabbccddeeff","passwordHash":"adb9087521f4fe4145636f6233364f3096767ce49d01635a3971d92e42fcfce4b4bb849b5235bca725f3e8babe96b066231a6b118ce14ec744326cba2635fdda","createdAt":"2026-11-06T08:30:00.000Z","sync":{"rev":0,"updatedAt":null,"payload":null}}],"tokens":[]}`
	path := filepath.Join(t.TempDir(), "users.json")
	if err := os.WriteFile(path, []byte(fixture), 0600); err != nil {
		t.Fatal(err)
	}
	app, err := openServer(path)
	if err != nil {
		t.Fatal(err)
	}
	if !app.auth("127.0.0.1", false, []byte(`{"username":"demo","password":"demo1234"}`)).OK {
		t.Fatal("Node.js 示例账号登录失败")
	}
}
