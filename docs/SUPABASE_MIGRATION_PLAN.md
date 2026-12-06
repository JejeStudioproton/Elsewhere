# Elsewhere: migración de Base44 a Supabase

## Estado verificado

- La app se publica como frontend estático en GitHub Pages; eso no ejecuta por sí mismo funciones de servidor.
- La capa de acceso a datos se está cambiando a un adaptador Supabase en `source/src/api/supabaseCompat.js`. Las llamadas CRUD de entidades dejan de inicializar el SDK de Base44.
- `supabase/migrations/0004_complete_supabase_data_layer.sql` provisiona de forma idempotente las tablas necesarias, las políticas RLS y los permisos SQL. Debe ejecutarse en Supabase antes de probar las pantallas de datos.
- Las llamadas `base44.functions.invoke` ahora pasan por `supabase.functions.invoke`; esto no significa que las Edge Functions estén ya desplegadas. Las funciones de búsqueda, imágenes e itinerarios siguen pendientes de migración y despliegue.
- Se ha añadido una workflow de validación de build para pull requests. No se pudo ejecutar localmente la compilación en este entorno porque no hay acceso de red a GitHub/npm.
- No se han importado usuarios ni datos existentes de Base44. Las tablas de Supabase no recuperan automáticamente los datos antiguos.

## Arquitectura objetivo

- **Frontend:** GitHub Pages (estático y gratuito dentro de sus límites).
- **Datos y cuentas:** Supabase Auth + PostgreSQL con RLS + Storage.
- **Funciones de servidor:** Supabase Edge Functions para búsquedas, resolución de imágenes y generación de itinerarios.
- **Secretos:** solo en secretos de Edge Functions; nunca en variables `VITE_*` ni en el JavaScript público.
- **Servicios externos:** elegir fuentes de lugares e imágenes con políticas de uso compatibles y documentadas.

## Mapa de recursos

| Base44 | Destino propuesto |
| --- | --- |
| `Trip` | `public.trips` |
| `TripDay` | `public.trip_days` |
| `Activity` | `public.activities` |
| `Accommodation` | `public.accommodations` |
| `Flight` | `public.flights` |
| `Reservation` | `public.reservations` |
| `Expense` | `public.expenses` |
| `Collection` | `public.collections` |
| `CollectionItem` | `public.collection_items` |
| `SavedPlace` | `public.saved_places` |
| `Preference` | `public.preferences` |
| `Place` | `public.places` |
| `User` | Supabase Auth + `public.profiles` |

## Compatibilidad que hay que implementar

1. Crear un cliente Supabase y configurar las variables públicas `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (o la publishable key actual de Supabase).
2. Sustituir las operaciones Base44 `list`, `filter`, `get`, `create`, `update`, `delete` y `deleteMany` por un adaptador que mantenga los nombres usados por los componentes mientras traduce nombres de entidades, filtros, orden y límites.
3. Traducir metadatos de Base44 como `created_date` y `updated_date` a los campos Supabase `created_at` y `updated_at`; comprobar también `created_by_id`.
4. Sustituir los métodos de autenticación de Base44 (registro, inicio de sesión, cierre de sesión, OTP, recuperación de contraseña, Google OAuth y perfil) por Supabase Auth y revisar las páginas de callback.
5. Migrar las funciones `discoverPlaces`, `searchPlaces`, `generateItinerary`, `saveActivity`, `saveTripDay` y `resolvePlaceImage` a Edge Functions.
6. Reemplazar `Core.UploadFile` por Supabase Storage y `Core.InvokeLLM` por una función de servidor con un proveedor de IA configurable.
7. Aplicar la migración en Supabase, ejecutar `supabase/tests/0001_schema_smoke_test.sql`, probar RLS con dos cuentas diferentes y probar todos los flujos antes de considerar retirada la dependencia de Base44.

## Riesgos y decisiones pendientes

- La migración SQL es inicial; hay que probarla en un proyecto Supabase real antes de confiar en ella.
- El test smoke comprueba la presencia de tablas y políticas básicas, pero no sustituye pruebas de aislamiento entre dos usuarios reales.
- Las políticas RLS deben validarse con pruebas negativas: una cuenta no debe leer, modificar ni borrar registros de otra.
- El catálogo mundial de lugares no debe depender de una tabla que contenga solo unas decenas de lugares. Se necesita una fuente de datos global y una estrategia de consulta/caché que respete sus condiciones de uso.
- Los usuarios y datos existentes de Base44 no se transfieren automáticamente. Hará falta una exportación/importación compatible si se quieren conservar.
- Google OAuth requiere configurar las URL de retorno autorizadas en Supabase y en el proveedor OAuth.
- La gratuidad depende de los límites vigentes de cada servicio; no significa uso ilimitado.

## Criterio de finalización

No se considerará migrada la aplicación hasta que, sin llamadas al backend de Base44, se pueda registrar/iniciar sesión, guardar y recuperar preferencias, crear/editar/borrar un viaje, administrar días y actividades, guardar lugares, subir una foto y generar/buscar itinerarios; y hasta que las pruebas RLS confirmen el aislamiento entre cuentas.
