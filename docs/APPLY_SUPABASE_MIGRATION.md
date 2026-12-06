# Aplicar la migración de Elsewhere

## 1. Crear las tablas y políticas

En el panel de Supabase del proyecto `hntpynrixaswmsxfpjvb`, abre **SQL Editor** y ejecuta el contenido completo de estos archivos, en este orden:

1. `supabase/migrations/0004_complete_supabase_data_layer.sql`
2. `supabase/migrations/0005_profile_storage.sql`

Son migraciones idempotentes diseñadas para crear las tablas que falten y actualizar las políticas. RLS sigue activada; los permisos SQL no permiten leer los datos privados de otros usuarios.

## 2. Configurar el despliegue de funciones

En GitHub, abre el repositorio Elsewhere y entra en **Settings → Secrets and variables → Actions**. Crea estos *repository secrets*:

- `SUPABASE_ACCESS_TOKEN`: token personal de acceso de Supabase. No lo publiques en el código ni lo compartas en chats.
- `SUPABASE_PROJECT_ID`: `hntpynrixaswmsxfpjvb`.

Después abre **Actions → Deploy Supabase functions → Run workflow**. El workflow publica las funciones de búsqueda de lugares, descubrimiento, resolución de imágenes y generación de itinerarios.

## 3. Publicar la web

Cuando se fusione el PR, GitHub Actions debe compilar y publicar la web estática en GitHub Pages. La publicación del frontend y el despliegue de Edge Functions son procesos distintos; ambos deben completarse.

## Limitaciones conocidas de esta fase

- El itinerario actual usa lugares reales del catálogo y OpenStreetMap para crear una propuesta de horarios. Todavía no usa un modelo de IA ni confirma horarios, precios o tiempos de desplazamiento.
- Los usuarios y los datos de viajes guardados en Base44 no se importan automáticamente.
- Las imágenes de perfil se guardan en un bucket público; no subas documentos privados ni imágenes sensibles.
