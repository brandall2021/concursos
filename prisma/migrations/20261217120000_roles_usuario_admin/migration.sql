-- El administrador institucional conserva ADMIN; las cuentas ya cargadas pasan
-- a USER para que el borrado de postulaciones quede restringido.
UPDATE "User"
SET "role" = CASE
  WHEN lower("email") = 'cpereyra@face.unt.edu.ar' THEN 'ADMIN'
  ELSE 'USER'
END;
