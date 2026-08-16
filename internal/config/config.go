package config

import (
	"fmt"
	"os"
	"strings"
)

// Config agrupa todo lo que hoy vive disperso en Configura.ini / Datos.ini
// en el sistema VB6. Se carga una sola vez al arrancar el servidor.
type Config struct {
	DBUser      string
	DBPassword  string
	DBHost      string
	DBPort      string
	DBName      string
	JWTSecret   string
	ListenAddr  string
	CORSOrigins []string
}

func Load() Config {
	return Config{
		DBUser:      getEnv("DB_USER", "root"),
		DBPassword:  getEnv("DB_PASSWORD", ""),
		DBHost:      getEnv("DB_HOST", "127.0.0.1"),
		DBPort:      getEnv("DB_PORT", "3306"),
		DBName:      getEnv("DB_NAME", "taller_test"),
		JWTSecret:   getEnv("JWT_SECRET", "cambiar-en-produccion"),
		ListenAddr:  getEnv("LISTEN_ADDR", ":6060"),
		CORSOrigins: strings.Split(getEnv("CORS_ORIGINS", "http://localhost:5500,http://127.0.0.1:5500"), ","),
	}
}

func (c Config) DSN() string {
	// charset=utf8mb4 explicito: sin esto el driver negocia un charset
	// que no coincide con el de las tablas (utf8mb4) y los acentos
	// llegan mal decodificados (ej. "Reparación" -> "ReparaciÃ³n").
	return fmt.Sprintf("%s:%s@tcp(%s:%s)/%s?parseTime=true&loc=Local&charset=utf8mb4",
		c.DBUser, c.DBPassword, c.DBHost, c.DBPort, c.DBName)
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
