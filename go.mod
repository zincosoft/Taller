module taller-api

go 1.22.2

require (
	github.com/go-chi/chi/v5 v5.0.12
	github.com/go-sql-driver/mysql v1.6.0
	github.com/golang-jwt/jwt/v5 v5.2.1
)

require golang.org/x/crypto v0.0.0-00010101000000-000000000000

require github.com/go-chi/cors v1.2.1 // indirect

replace golang.org/x/crypto => github.com/golang/crypto v0.24.0
