-- 1. Categoria de empleado con todos los permisos (admin/técnico full)
INSERT INTO categorias_empleado
    (id, descripcion, permiso_alta_orden, permiso_alta_tarea, permiso_modif_otros, permiso_ver_valores, permiso_informes)
VALUES
    (1, 'Administrador', TRUE, TRUE, TRUE, TRUE, TRUE);

-- 2. Usuario inicial
-- login:      javier
-- password:   123456   (¡cambiala apenas puedas iniciar sesion!)
INSERT INTO empleados (nombre, apellido, categoria_id, login, password_hash, activo)
VALUES (
    'Javier',
    'Diaz',
    1,
    'javier',
    '$2a$10$zfza2zL0K70A1FOs.tuv8..pwIV101Dy1SjKtsWSE5dXH46HAkG7K',
    TRUE
);
UPDATE empleados SET password_hash='$2a$10$zfza2zL0K70A1FOs.tuv8..pwIV101Dy1SjKtsWSE5dXH46HAkG7K' WHERE login='javier';
