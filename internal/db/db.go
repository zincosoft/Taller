package db

import (
	"database/sql"
	"fmt"
	"time"

	_ "github.com/go-sql-driver/mysql"
)

// Connect abre el pool de conexiones. A diferencia del VB6 original
// (una conexion ADODB global por sesion, Conexion.bas), aca usamos un
// unico *sql.DB compartido por toda la app: Go maneja el pool interno,
// no hace falta abrir/cerrar conexion en cada handler.
func Connect(dsn string) (*sql.DB, error) {
	conn, err := sql.Open("mysql", dsn)
	if err != nil {
		return nil, fmt.Errorf("abriendo conexion: %w", err)
	}

	conn.SetMaxOpenConns(25)
	conn.SetMaxIdleConns(10)
	conn.SetConnMaxLifetime(5 * time.Minute)

	if err := conn.Ping(); err != nil {
		return nil, fmt.Errorf("no se pudo conectar a la base: %w", err)
	}

	return conn, nil
}
