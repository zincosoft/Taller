-- =====================================================================
-- Esquema MySQL - Sistema de Ordenes de Taller (Netson)
-- Migrado desde Factu.mdb (Access) - VB6 -> Go/MySQL/HTML
-- =====================================================================
-- Convenciones:
--   - snake_case para tablas y columnas
--   - Todas las PK son AUTO_INCREMENT (reemplaza el patron manual
--     "SELECT MAX(id)+1" del sistema original, propenso a colisiones
--     entre usuarios concurrentes)
--   - created_at / updated_at en tablas transaccionales, para auditoria
--   - InnoDB + utf8mb4 en todas las tablas
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------
-- CATALOGOS / TABLAS DE APOYO
-- ---------------------------------------------------------------------

CREATE TABLE localidades (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nombre          VARCHAR(80) NOT NULL,
    departamento    VARCHAR(80) NULL,   -- antes tabla `Dpto` separada; se
                                         -- aplana aca porque es 1 campo
                                         -- de referencia, no una entidad
                                         -- con reglas propias
    UNIQUE KEY uq_localidad (nombre, departamento)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE rubros (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    descripcion     VARCHAR(80) NOT NULL,
    observaciones   VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE monedas (
    id              TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nombre          VARCHAR(50) NOT NULL,
    simbolo         VARCHAR(5) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE marcas (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nombre          VARCHAR(80) NOT NULL,
    UNIQUE KEY uq_marca_nombre (nombre)   -- antes se buscaba por nombre
                                           -- con UCASE() a mano; ahora
                                           -- el unique index evita duplicados
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE categorias_equipo (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    descripcion     VARCHAR(80) NOT NULL      -- ej: Impresora laser, Multifuncion
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE modelos (
    id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    marca_id            INT UNSIGNED NOT NULL,
    categoria_equipo_id INT UNSIGNED NULL,
    nombre              VARCHAR(80) NOT NULL,
    foto_path           VARCHAR(255) NULL,   -- antes indirecto via tabla Imagenes
    UNIQUE KEY uq_modelo (marca_id, nombre),
    CONSTRAINT fk_modelo_marca FOREIGN KEY (marca_id) REFERENCES marcas(id),
    CONSTRAINT fk_modelo_categoria FOREIGN KEY (categoria_equipo_id) REFERENCES categorias_equipo(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE tipos_orden (
    id              TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nombre          VARCHAR(50) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE prioridades (
    id              TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nombre          VARCHAR(25) NOT NULL,
    dias            SMALLINT NOT NULL DEFAULT 0,
    avisa           BOOLEAN NOT NULL DEFAULT FALSE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE ubicaciones (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nombre          VARCHAR(50) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE estados (
    id              TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nombre          VARCHAR(50) NOT NULL,
    es_finalizado   BOOLEAN NOT NULL DEFAULT FALSE
    -- `es_finalizado` reemplaza el "if idEstado = 2" hardcodeado en VB6
    -- para decidir cuando completar fecha_finalizacion. Ahora es un
    -- dato de config, no un numero magico en el codigo.
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE subestados (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    estado_id       TINYINT UNSIGNED NOT NULL,
    tipo_orden_id   TINYINT UNSIGNED NOT NULL,
    descripcion     VARCHAR(80) NOT NULL,
    CONSTRAINT fk_subestado_estado FOREIGN KEY (estado_id) REFERENCES estados(id),
    CONSTRAINT fk_subestado_tipo_orden FOREIGN KEY (tipo_orden_id) REFERENCES tipos_orden(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- PERSONAS
-- ---------------------------------------------------------------------

CREATE TABLE categorias_empleado (
    id                  TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    descripcion         VARCHAR(50) NOT NULL,
    permiso_alta_orden  BOOLEAN NOT NULL DEFAULT FALSE,  -- antes AgreModOrd
    permiso_alta_tarea  BOOLEAN NOT NULL DEFAULT FALSE,  -- antes AgreModTar
    permiso_modif_otros BOOLEAN NOT NULL DEFAULT FALSE,  -- antes ModOtrosPerm
    permiso_ver_valores BOOLEAN NOT NULL DEFAULT FALSE,  -- antes VerValores
    permiso_informes    BOOLEAN NOT NULL DEFAULT FALSE   -- antes EntrarInf
    -- Se eliminan las tablas `Perfiles` y `CargosEmpleados` del original:
    -- `Perfiles` duplicaba permisos por usuario+area sin usarse de forma
    -- consistente en el codigo revisado, y `CargosEmpleados` era solo un
    -- cargo (puesto) descriptivo sin logica asociada -> se puede sumar
    -- como columna simple en `empleados` si hace falta, en vez de FK.
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE empleados (
    id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nombre              VARCHAR(30) NOT NULL,
    apellido            VARCHAR(30) NOT NULL,
    categoria_id        TINYINT UNSIGNED NULL,
    cargo               VARCHAR(80) NULL,
    direccion           VARCHAR(100) NULL,
    telefono            VARCHAR(20) NULL,
    celular             VARCHAR(20) NULL,
    email               VARCHAR(80) NULL,
    documento           VARCHAR(20) NULL,          -- antes `CI` como float (!)
    fecha_ingreso       DATE NULL,
    fecha_nacimiento    DATE NULL,
    localidad_id        INT UNSIGNED NULL,
    activo              BOOLEAN NOT NULL DEFAULT TRUE,
    foto_path           VARCHAR(255) NULL,
    login               VARCHAR(25) NOT NULL,
    password_hash       VARCHAR(255) NOT NULL,     -- antes texto plano (!)
    observaciones       TEXT NULL,
    created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_empleado_login (login),
    CONSTRAINT fk_empleado_categoria FOREIGN KEY (categoria_id) REFERENCES categorias_empleado(id),
    CONSTRAINT fk_empleado_localidad FOREIGN KEY (localidad_id) REFERENCES localidades(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Nota importante: `password` se guardaba en texto plano en el sistema
-- original. Al migrar, las contrasenias deben re-hashearse (bcrypt/argon2)
-- en el primer login o forzar un reseteo; no se puede migrar el valor tal cual.

CREATE TABLE clientes (
    id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nombre              VARCHAR(80) NOT NULL,
    razon_social        VARCHAR(100) NULL,
    ruc                 VARCHAR(16) NULL,
    direccion           VARCHAR(80) NULL,
    localidad_id        INT UNSIGNED NULL,
    codigo_postal       VARCHAR(10) NULL,
    rubro_id            INT UNSIGNED NULL,
    telefono            VARCHAR(50) NULL,     -- se consolidan telefono/fax/mail
    email               VARCHAR(80) NULL,     -- (antes 3 tablas: Telefonos,
    fax                 VARCHAR(50) NULL,     -- Fax, Mail, todas con la misma
                                               -- forma "CodCliPro + Nombre + valor")
    observaciones       TEXT NULL,
    activo              BOOLEAN NOT NULL DEFAULT TRUE,
    es_ocasional        BOOLEAN NOT NULL DEFAULT FALSE,
    -- Reemplaza el hack del cliente fijo "codigo 9999": antes, cada
    -- venta a un cliente ocasional creaba una fila fantasma en `clientes`
    -- con datos '-'. Ahora se marca `es_ocasional=true` y el nombre
    -- tecleado va directo en `ordenes_taller.cliente_ocasional_nombre`,
    -- sin ensuciar la tabla de clientes reales.
    created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_cliente_localidad FOREIGN KEY (localidad_id) REFERENCES localidades(id),
    CONSTRAINT fk_cliente_rubro FOREIGN KEY (rubro_id) REFERENCES rubros(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- NUCLEO: ORDENES DE TALLER Y TAREAS
-- ---------------------------------------------------------------------

CREATE TABLE ordenes_taller (
    id                      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    tipo_orden_id           TINYINT UNSIGNED NOT NULL,
    cliente_id              INT UNSIGNED NULL,
    cliente_ocasional_nombre VARCHAR(80) NULL,   -- ver nota en `clientes`
    numero_serie            VARCHAR(60) NULL,
    modelo_id               INT UNSIGNED NULL,
    fecha_ingreso            DATETIME NOT NULL,
    fecha_finalizacion       DATE NULL,
    empleado_recibio_id      INT UNSIGNED NULL,
    ultimo_empleado_trabajo_id INT UNSIGNED NULL,
    precio1                 DECIMAL(12,2) NULL,
    precio2                 DECIMAL(12,2) NULL,
    moneda_id                TINYINT UNSIGNED NULL,
    estado_id                TINYINT UNSIGNED NOT NULL,
    subestado_id             INT UNSIGNED NOT NULL,
    prioridad_id              TINYINT UNSIGNED NOT NULL,
    ubicacion_id              INT UNSIGNED NOT NULL,
    accesorios               TEXT NULL,          -- antes `TrajoAcc`
    falla_reportada           TEXT NULL,          -- antes `Falla`
    estado_equipo_observ       TEXT NULL,         -- antes `OBS`
    created_at                TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at                TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_orden_tipo FOREIGN KEY (tipo_orden_id) REFERENCES tipos_orden(id),
    CONSTRAINT fk_orden_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id),
    CONSTRAINT fk_orden_modelo FOREIGN KEY (modelo_id) REFERENCES modelos(id),
    CONSTRAINT fk_orden_recibio FOREIGN KEY (empleado_recibio_id) REFERENCES empleados(id),
    CONSTRAINT fk_orden_ult_empleado FOREIGN KEY (ultimo_empleado_trabajo_id) REFERENCES empleados(id),
    CONSTRAINT fk_orden_moneda FOREIGN KEY (moneda_id) REFERENCES monedas(id),
    CONSTRAINT fk_orden_estado FOREIGN KEY (estado_id) REFERENCES estados(id),
    CONSTRAINT fk_orden_subestado FOREIGN KEY (subestado_id) REFERENCES subestados(id),
    CONSTRAINT fk_orden_prioridad FOREIGN KEY (prioridad_id) REFERENCES prioridades(id),
    CONSTRAINT fk_orden_ubicacion FOREIGN KEY (ubicacion_id) REFERENCES ubicaciones(id),
    CONSTRAINT chk_orden_cliente CHECK (
        cliente_id IS NOT NULL OR cliente_ocasional_nombre IS NOT NULL
    ),
    INDEX idx_orden_estado (estado_id),
    INDEX idx_orden_cliente (cliente_id),
    INDEX idx_orden_fecha (fecha_ingreso)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE tareas_realizadas (
    id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    orden_id        INT UNSIGNED NOT NULL,
    tecnico_id      INT UNSIGNED NULL,
    subestado_id    INT UNSIGNED NOT NULL,
    ubicacion_id    INT UNSIGNED NOT NULL,
    fecha           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    detalles        TEXT NULL,
    CONSTRAINT fk_tarea_orden FOREIGN KEY (orden_id) REFERENCES ordenes_taller(id) ON DELETE CASCADE,
    CONSTRAINT fk_tarea_tecnico FOREIGN KEY (tecnico_id) REFERENCES empleados(id),
    CONSTRAINT fk_tarea_subestado FOREIGN KEY (subestado_id) REFERENCES subestados(id),
    CONSTRAINT fk_tarea_ubicacion FOREIGN KEY (ubicacion_id) REFERENCES ubicaciones(id),
    INDEX idx_tarea_orden (orden_id),
    INDEX idx_tarea_tecnico (tecnico_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS = 1;
