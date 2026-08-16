package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"

	appmw "taller-api/internal/middleware"
)

type AuthHandler struct {
	DB        *sql.DB
	JWTSecret string
}

func NewAuthHandler(db *sql.DB, jwtSecret string) *AuthHandler {
	return &AuthHandler{DB: db, JWTSecret: jwtSecret}
}

type loginRequest struct {
	Login    string `json:"login"`
	Password string `json:"password"`
}

type loginResponse struct {
	Token      string `json:"token"`
	EmployeeID uint64 `json:"employee_id"`
	Nombre     string `json:"nombre"`
	Apellido   string `json:"apellido"`
}

// Login reemplaza a frmLogin.frm. A diferencia del original, que
// comparaba el password en texto plano contra la columna `password`,
// aca se compara contra `password_hash` con bcrypt. Devuelve un JWT
// de 12hs -- el equivalente a "quedar logueado" durante el turno.
func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req loginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}

	var employeeID uint64
	var nombre, apellido, passwordHash string
	var activo bool
	err := h.DB.QueryRow(
		`SELECT id, nombre, apellido, password_hash, activo FROM empleados WHERE login = ?`,
		req.Login,
	).Scan(&employeeID, &nombre, &apellido, &passwordHash, &activo)

	if err == sql.ErrNoRows {
		writeError(w, http.StatusUnauthorized, errBadRequest("usuario o contrasenia incorrectos"))
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	if !activo {
		writeError(w, http.StatusForbidden, errBadRequest("empleado inactivo"))
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(req.Password)) != nil {
		writeError(w, http.StatusUnauthorized, errBadRequest("usuario o contrasenia incorrectos"))
		return
	}

	claims := appmw.Claims{
		EmployeeID: employeeID,
		Login:      req.Login,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(12 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString([]byte(h.JWTSecret))
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}

	writeJSON(w, http.StatusOK, loginResponse{
		Token:      signed,
		EmployeeID: employeeID,
		Nombre:     nombre,
		Apellido:   apellido,
	})
}
