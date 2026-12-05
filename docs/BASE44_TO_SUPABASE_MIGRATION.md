# Elsewhere: migración de Base44 a Supabase

## Estado
- Frontend React/Vite extraído en `source/`.
- La compilación de producción con `npm run build -- --base=/Elsewhere/` ha terminado correctamente.
- La compilación avisa de que `VITE_BASE44_APP_ID` no está configurado. Por tanto, compilar no significa que la aplicación pueda usar sus APIs.
- Supabase tiene el esquema inicial de 13 tablas, pero no se han migrado los datos de Base44.
- No retirar el backend de Base44 hasta haber sustituido y probado sus llamadas.

## Mapa de dependencias confirmado

### Datos (SDK Base44)
| Entidad Base44 | Tabla Supabase |
|---|---|
| `Place` | `places` |
| `Trip` | `trips` |
| `TripDay` | `trip_days` |
| `Activity` | `activities` |
| `Accommodation` | `accommodations` |
| `Flight` | `flights` |
| `Reservation` | `reservations` |
| `Expense` | `expenses` |
| `Collection` | `collections` |
| `CollectionItem` | `collection_items` |
| `SavedPlace` | `saved_places` |
| `Preference` | `preferences` |
| perfil/usuario | `profiles` + Supabase Auth |

### Archivos frontend con llamadas Base44 confirmadas
- `src/lib/AuthContext.jsx`: consulta la configuración pública de Base44 y autentica con `base44.auth.me()`; el cierre de sesión y el acceso al login también dependen de Base44.
- `src/pages/Explore.jsx`: consulta `CollectionItem.list` y `Place.list`.
- `src/pages/Trips.jsx`, `src/pages/Profile.jsx`: consultan viajes; Profile también consulta colecciones y elementos.
- `src/pages/Saved.jsx`: consulta colecciones y elementos, y elimina elementos.
- `src/pages/Plan.jsx`: crea viajes.
- `src/pages/Profile.jsx`: sube fotos con `base44.integrations.Core.UploadFile`, actualiza preferencias y perfil.
- `src/lib/collections.js`: lista, crea, actualiza y elimina colecciones y elementos.
- `src/lib/discoverPlaces.js`: invoca la función backend `discoverPlaces`.
- `src/lib/itinerary.js`: lee lugares, invoca `generateItinerary` y elimina actividades por viaje o día.
- `src/lib/tripWrites.js`: invoca `saveActivity` y `saveTripDay`.
- `src/components/AddToTripDialog.jsx`: consulta viajes, días y actividades.
- `src/components/SaveToCollectionDialog.jsx`: consulta colecciones y elementos.

### Funciones backend Base44 que hay que migrar
- `discoverPlaces`
- `generateItinerary`
- `resolvePlaceImage`
- `saveActivity`
- `saveTripDay`
- `searchPlaces`

La función `generateItinerary` usa `base44.asServiceRole.integrations.Core.InvokeLLM`. La nueva versión debe llamar a un proveedor de IA desde una función de servidor y guardar cualquier secreto solo en variables de entorno del servidor, nunca en el frontend ni en el repositorio público.

## Orden de implementación recomendado
1. Crear cliente Supabase en frontend usando solo URL y clave publicable/anon.
2. Reemplazar AuthContext por Supabase Auth y adaptar las pantallas de login/registro/restablecimiento; probar sesión y logout.
3. Crear una capa de acceso a datos para tablas y adaptar las llamadas de entidades por grupos funcionales.
4. Migrar las funciones de servidor a Supabase Edge Functions u otro backend compatible: primero guardar actividades/días, luego búsqueda/descubrimiento e imágenes, finalmente generación de itinerarios con IA.
5. Sustituir UploadFile por Supabase Storage con políticas de acceso.
6. Migrar datos de Base44, validar RLS con usuarios de prueba y hacer pruebas funcionales.
7. Cambiar GitHub Actions para compilar desde `source/` como fuente canónica. Actualmente el flujo de inspección vuelve a extraer el ZIP, por lo que las ediciones directas en `source/` podrían sobrescribirse si se vuelve a ejecutar ese flujo.

## Seguridad y límites
- No poner claves de servicio de Supabase ni claves privadas de proveedores en el frontend.
- Las tablas de usuario deben seguir protegidas por RLS; no confiar únicamente en controles de interfaz.
- El repositorio es público: revisar posibles secretos incrustados antes de configurar proveedores externos.
- No afirmar que la migración está completa hasta que login, CRUD, almacenamiento y funciones de servidor estén probados.
