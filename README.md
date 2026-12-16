# tegu

Tu plata, bajo control. App de finanzas personales para Paraguay.

- `index.html`: la app (se genera con `tools/build_tegu.py` a partir de la web base).
- `config.js`: dirección y clave pública de Supabase. La clave publicable es segura en el navegador porque cada tabla tiene reglas (RLS) que solo dejan ver los datos propios.
- `schema.sql`: base de datos, reglas de privacidad, prueba de 45 días y borrado de cuenta.
- `privacidad.html`: resumen de privacidad (versión preliminar).
