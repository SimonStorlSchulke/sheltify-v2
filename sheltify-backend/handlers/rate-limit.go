package handlers

import (
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/httprate"
)

// LimitLogins slows down guessing the password of a user.
var LimitLogins = httprate.LimitBy(10, time.Minute, keyByClientIPAndUserName,
	httprate.WithLimitHandler(tooManyRequestsHandler("Zu viele Anmeldeversuche. Bitte eine Minute warten.")))

var LimitFormSubmissions = httprate.LimitBy(5, time.Minute, keyByClientIP,
	httprate.WithLimitHandler(tooManyRequestsHandler("Zu viele Formulare abgeschickt. Bitte eine Minute warten.")))

func tooManyRequestsHandler(message string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, message, http.StatusTooManyRequests)
	}
}

func keyByClientIPAndUserName(r *http.Request) (string, error) {
	return clientIP(r) + " " + r.FormValue("username"), nil
}

func keyByClientIP(r *http.Request) (string, error) {
	return clientIP(r), nil
}

// clientIP returns the address a request comes from. Requests from this machine come from its reverse proxy,
// which appends the address of the client to X-Forwarded-For. The entries before it can be made up by the client.
func clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	ip := net.ParseIP(host)
	if ip == nil {
		return host
	}
	if ip.IsLoopback() {
		entries := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
		if forwarded := net.ParseIP(strings.TrimSpace(entries[len(entries)-1])); forwarded != nil {
			ip = forwarded
		}
	}
	if ip.To4() == nil {
		// a single client usually has a whole /64 network of IPv6 addresses
		ip = ip.Mask(net.CIDRMask(64, 128))
	}
	return ip.String()
}
