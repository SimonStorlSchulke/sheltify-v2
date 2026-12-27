package handlers

import (
	"net/http/httptest"
	"testing"
)

func TestClientIP(t *testing.T) {
	for _, test := range []struct{ remoteAddr, forwardedFor, want string }{
		{"203.0.113.7:1234", "", "203.0.113.7"},
		{"203.0.113.7:1234", "198.51.100.1", "203.0.113.7"},
		{"127.0.0.1:1234", "198.51.100.1", "198.51.100.1"},
		{"127.0.0.1:1234", "1.2.3.4, 198.51.100.1", "198.51.100.1"},
		{"127.0.0.1:1234", "", "127.0.0.1"},
		{"127.0.0.1:1234", "made up", "127.0.0.1"},
		{"[::1]:1234", "2001:db8:1:2:3:4:5:6", "2001:db8:1:2::"},
	} {
		request := httptest.NewRequest("GET", "/", nil)
		request.RemoteAddr = test.remoteAddr
		if test.forwardedFor != "" {
			request.Header.Set("X-Forwarded-For", test.forwardedFor)
		}
		if got := clientIP(request); got != test.want {
			t.Errorf("clientIP(%q, %q) = %q, want %q", test.remoteAddr, test.forwardedFor, got, test.want)
		}
	}
}
