package main

import (
	"encoding/json"
	"errors"
	"log"
	"os"
	"path/filepath"
	"slices"
	"sync"
	"time"
)

type revision struct {
	Rev       uint64     `json:"rev"`
	UpdatedAt *time.Time `json:"updatedAt"`
}

type snapshot struct {
	revision
	Payload json.RawMessage `json:"payload"`
}

type user struct {
	ID           string    `json:"id"`
	Username     string    `json:"username"`
	Salt         string    `json:"salt"`
	PasswordHash string    `json:"passwordHash"`
	CreatedAt    time.Time `json:"createdAt"`
	Sync         snapshot  `json:"sync"`
}

func (u user) public() object {
	return object{
		"id": u.ID, "username": u.Username, "createdAt": u.CreatedAt,
		"rev": u.Sync.Rev, "updatedAt": u.Sync.UpdatedAt,
	}
}

type session struct {
	Token     string    `json:"token"`
	UserID    string    `json:"userId"`
	CreatedAt time.Time `json:"createdAt"`
	ExpiresAt int64     `json:"expiresAt"`
}

type database struct {
	Version int       `json:"version"`
	Users   []user    `json:"users"`
	Tokens  []session `json:"tokens"`
}

type server struct {
	mu        sync.Mutex
	path      string
	db        database
	authMu    sync.Mutex
	attempts  map[string]int
	windowEnd time.Time
}

func openServer(path string) (*server, error) {
	s := &server{path: path}
	raw, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
			return nil, err
		}
		s.db = database{Version: 1, Users: []user{}, Tokens: []session{}}
		return s, nil
	}
	if err != nil {
		return nil, err
	}
	if err := json.Unmarshal(raw, &s.db); err != nil {
		return nil, err
	}
	if s.db.Version != 1 || s.db.Users == nil || s.db.Tokens == nil {
		return nil, errors.New("用户数据库格式或版本有误，已停止加载")
	}
	return s, nil
}

// 在同一目录写完临时文件再替换，失败时继续使用原数据。
func (s *server) save(next database) error {
	f, err := os.CreateTemp(filepath.Dir(s.path), "users-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	enc := json.NewEncoder(f)
	enc.SetEscapeHTML(false)
	err = enc.Encode(next)
	if err == nil {
		err = f.Sync()
	}
	if closeErr := f.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	return os.Rename(f.Name(), s.path)
}

// 调用方持锁，并且只改动已复制的切片。载荷字节在提交后只读。
func (s *server) commit(next database, result response) response {
	if err := s.save(next); err != nil {
		log.Printf("保存用户数据失败: %v", err)
		return failure(500, "SERVER_ERROR", "保存数据失败")
	}
	s.db = next
	return result
}

func (s *server) authorized(token, path, method string, body []byte) response {
	s.mu.Lock()
	defer s.mu.Unlock()

	now := time.Now().UTC()
	db := s.db
	index := slices.IndexFunc(db.Tokens, func(t session) bool {
		return t.Token == token && t.ExpiresAt > now.UnixMilli()
	})
	if index < 0 {
		return unauthorized()
	}
	id := db.Tokens[index].UserID
	i := slices.IndexFunc(db.Users, func(u user) bool { return u.ID == id })
	if i < 0 {
		return unauthorized()
	}
	u := db.Users[i]
	switch path {
	case "/api/v1/auth/session":
		return success(object{"user": u.public()})
	case "/api/v1/auth/logout":
		db.Tokens = slices.Delete(slices.Clone(db.Tokens), index, index+1)
		return s.commit(db, success(object{"loggedOut": true}))
	}

	if method == "GET" {
		return success(u.Sync)
	}

	// DELETE 和 PUT 都递增版本，清空后仍能拦截旧客户端的写入。
	next := snapshot{revision: revision{Rev: u.Sync.Rev + 1, UpdatedAt: &now}}
	if method == "PUT" {
		var req struct {
			BaseRev *uint64         `json:"baseRev"`
			Payload json.RawMessage `json:"payload"`
		}
		if json.Unmarshal(body, &req) != nil {
			return failure(400, "BAD_REQUEST", "请求格式或 baseRev 非法")
		}
		if msg := validatePayload(req.Payload); msg != "" {
			return failure(400, "BAD_REQUEST", msg)
		}
		if req.BaseRev != nil && *req.BaseRev != u.Sync.Rev {
			conflict := failure(409, "CONFLICT", "数据版本冲突，请先拉取最新数据后重试")
			conflict.Data = u.Sync.revision
			return conflict
		}
		next.Payload = req.Payload
	}
	db.Users = slices.Clone(db.Users)
	db.Users[i].Sync = next
	return s.commit(db, success(next.revision))
}
