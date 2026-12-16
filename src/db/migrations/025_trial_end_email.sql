-- Correo «Tu prueba de Plus terminó» (docs/EMAIL.md): cuándo se envió (uno por cuenta)
-- y baja de correos (enlace en cada envío). Con baja no se manda nada más.
ALTER TABLE users ADD COLUMN trial_end_email_at TEXT;
ALTER TABLE users ADD COLUMN email_optout_at TEXT;
