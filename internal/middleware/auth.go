package middleware

import (
	"context"
	"net/http"
	"strconv"
	"strings"

	"github.com/golang-jwt/jwt/v5"
)

type ctxKey string

const CtxKeyEmployeeID ctxKey = "employee_id"

// Claims reemplaza al login de VB6 (frmLogin.frm), que validaba
// login/password contra la tabla Empleados directo en cada arranque
// de la aplicacion. Aca el login es un endpoint (/api/auth/login) que
// devuelve un JWT, y este middleware lo valida en cada request.
type Claims struct {
	EmployeeID uint64 `json:"employee_id"`
	Login      string `json:"login"`
	jwt.RegisteredClaims
}

func RequireAuth(secret string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			authHeader := r.Header.Get("Authorization")
			tokenStr := strings.TrimPrefix(authHeader, "Bearer ")
			if tokenStr == "" || tokenStr == authHeader {
				http.Error(w, `{"error":"falta token de autenticacion"}`, http.StatusUnauthorized)
				return
			}

			claims := &Claims{}
			token, err := jwt.ParseWithClaims(tokenStr, claims, func(t *jwt.Token) (any, error) {
				return []byte(secret), nil
			})
			if err != nil || !token.Valid {
				http.Error(w, `{"error":"token invalido o expirado"}`, http.StatusUnauthorized)
				return
			}

			ctx := context.WithValue(r.Context(), CtxKeyEmployeeID, claims.EmployeeID)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// EmployeeIDFromContext es un helper de conveniencia para los handlers.
func EmployeeIDFromContext(r *http.Request) (uint64, bool) {
	v := r.Context().Value(CtxKeyEmployeeID)
	if v == nil {
		return 0, false
	}
	id, ok := v.(uint64)
	return id, ok
}

var _ = strconv.Itoa // placeholder para futuros parseos de claims custom
