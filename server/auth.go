package main

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"golang.org/x/crypto/scrypt"
)

var usernamePattern = regexp.MustCompile("^[A-Za-z0-9_.-]{3,32}$")

func randomBytes(size int) []byte {
	b := make([]byte, size)
	rand.Read(b)
	return b
}

func (s *server) auth(ip string, register bool, body []byte) response {
	var req struct{ Username, Password string }
	if json.Unmarshal(body, &req) != nil {
		return failure(400, "BAD_REQUEST", "用户名或密码格式有误")
	}
	name := strings.TrimSpace(req.Username)
	if !usernamePattern.MatchString(name) {
		return failure(400, "BAD_REQUEST", "用户名需为 3-32 位字母、数字、下划线、点或短横线")
	}
	if n := utf8.RuneCountInString(req.Password); n < 6 || n > 128 {
		return failure(400, "BAD_REQUEST", "密码长度需为 6-128 位")
	}

	// 串行计算密码哈希，限制内存占用，同时允许已登录设备继续同步。
	s.authMu.Lock()
	defer s.authMu.Unlock()
	if !time.Now().Before(s.windowEnd) {
		s.attempts = make(map[string]int)
		s.windowEnd = time.Now().Add(time.Minute)
	}
	s.attempts[ip]++
	if s.attempts[ip] > 10 {
		return failure(429, "TOO_MANY_REQUESTS", "注册或登录过于频繁，请稍后再试")
	}

	s.mu.Lock()
	i := slices.IndexFunc(s.db.Users, func(u user) bool { return strings.EqualFold(u.Username, name) })
	salt := hex.EncodeToString(randomBytes(16))
	if i >= 0 {
		salt = s.db.Users[i].Salt
	}
	s.mu.Unlock()
	if register && i >= 0 {
		return failure(409, "USER_EXISTS", "用户名已存在")
	}

	// 与 server.js 一致，使用十六进制盐的文本作为 scrypt 输入。
	key, err := scrypt.Key([]byte(req.Password), []byte(salt), 1<<14, 8, 1, 64)
	if err != nil {
		return failure(500, "SERVER_ERROR", "密码处理失败")
	}
	hash := hex.EncodeToString(key)

	s.mu.Lock()
	defer s.mu.Unlock()
	db := s.db
	now := time.Now().UTC()
	if register {
		i = len(db.Users)
		db.Users = append(slices.Clone(db.Users), user{
			ID: "u_" + hex.EncodeToString(randomBytes(8)), Username: name,
			Salt: salt, PasswordHash: hash, CreatedAt: now,
		})
	} else if i < 0 || subtle.ConstantTimeCompare([]byte(hash), []byte(db.Users[i].PasswordHash)) != 1 {
		return failure(401, "INVALID_CREDENTIALS", "用户名或密码错误")
	}

	u := db.Users[i]
	token := "qst_" + base64.RawURLEncoding.EncodeToString(randomBytes(24))
	expires := now.Add(tokenTTL).Truncate(time.Millisecond)
	db.Tokens = slices.DeleteFunc(slices.Clone(db.Tokens), func(t session) bool {
		return t.ExpiresAt <= now.UnixMilli()
	})
	db.Tokens = append(db.Tokens, session{
		Token: token, UserID: u.ID, CreatedAt: now, ExpiresAt: expires.UnixMilli(),
	})
	result := success(object{"token": token, "expiresAt": expires, "user": u.public()})
	if register {
		result.Status = 201
	}
	return s.commit(db, result)
}
