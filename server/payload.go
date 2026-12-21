package main

import (
	"encoding/json"
	"net/url"
	"regexp"
	"strings"
	"unicode/utf8"
)

var idPattern = regexp.MustCompile("^[A-Za-z0-9_-]{1,64}$")

func validText(s string, limit int) bool {
	return strings.TrimSpace(s) != "" && utf8.RuneCountInString(s) <= limit
}

// 只解码校验所需的字段，存储时保留原始 JSON 中的扩展字段。
func validatePayload(raw json.RawMessage) string {
	var p struct {
		Schema        int
		ActiveGroupID string
		Groups        []struct {
			ID, Name string
			Items    []item
		}
	}
	if json.Unmarshal(raw, &p) != nil || p.Schema != 1 {
		return "载荷格式有误，schema 必须为 1"
	}
	if p.Groups == nil || len(p.Groups) > 100 {
		return "groups 必须是数组，最多 100 个分组"
	}
	seen := make(map[string]bool)
	for _, g := range p.Groups {
		if !idPattern.MatchString(g.ID) || seen[g.ID] {
			return "分组 id 非法或重复"
		}
		seen[g.ID] = true
		if !validText(g.Name, 20) {
			return "分组名称需为 1-20 个字符"
		}
		if msg := validateItems(g.Items, false); msg != "" {
			return msg
		}
	}
	return ""
}

type item struct {
	ID, Kind, Title, URL, Icon, Widget string
	Items                              json.RawMessage
	Config                             json.RawMessage
}

func validateItems(items []item, inFolder bool) string {
	if items == nil || len(items) > 200 {
		return "items 必须是数组，最多 200 个条目"
	}
	seen := make(map[string]bool)
	for _, it := range items {
		if !idPattern.MatchString(it.ID) || seen[it.ID] {
			return "条目 id 非法或重复"
		}
		seen[it.ID] = true
		if !validText(it.Title, 40) {
			return "条目标题需为 1-40 个字符"
		}
		if inFolder && it.Kind != "" && it.Kind != "site" {
			return "文件夹内只能包含网站"
		}
		switch it.Kind {
		case "folder":
			var children []item
			if json.Unmarshal(it.Items, &children) != nil {
				return "文件夹缺少有效的 items 数组"
			}
			if msg := validateItems(children, true); msg != "" {
				return msg
			}
		case "widget":
			if strings.TrimSpace(it.Widget) == "" || (len(it.Config) > 0 && it.Config[0] != '{') {
				return "组件类型或配置有误"
			}
		case "", "site":
			u, err := url.Parse(it.URL)
			if err != nil || u.Hostname() == "" || (u.Scheme != "http" && u.Scheme != "https") {
				return "网站 url 必须是 http/https 绝对地址"
			}
			if len(it.Icon) > 200*1024 {
				return "网站图标超过 200 KiB"
			}
		default:
			return "未知条目类型"
		}
	}
	return ""
}
