[![Netlify Status](https://api.netlify.com/api/v1/badges/e651d1ba-10b7-4170-98af-1e15e27f9b20/deploy-status)](https://app.netlify.com/projects/elsilbador/deploys)

# El Silbador

Editor visual de anotaciones sobre sílabas de canciones (acordes, notas de canto). Ver
`.scratch/silabeo-editor/spec.md` para el spec completo.

Sitio: [elsilbador.com.ar](https://elsilbador.com.ar)

- `src/core`: lógica pura (silabeo, modelo de estado, reducer), sin dependencia de React/DOM.
- `src/app`: capa delgada de React + Vite que consume `src/core`.

## Capturas

<p>
  <img src="docs/screenshots/cancionero.png" alt="Cancionero con lista de canciones y favoritas" width="45%">
  <img src="docs/screenshots/editor.png" alt="Editor de acordes de una canción" width="45%">
</p>

## Desarrollo

```
npm install
npm run dev      # app en http://localhost:5173
npm run test     # tests del núcleo (vitest)
npm run build    # typecheck + build de producción
```

### Lighthouse

`npm run lighthouse` levanta un Supabase temporal (Docker) con una canción de prueba
(`supabase/lighthouse/seed.sql`), compila la app, la sirve y la audita con Lighthouse CI. Falla si
alguna página queda por debajo de los umbrales de `lighthouserc.json`; los reportes quedan en
`.lighthouseci/`. No toca el stack local compartido. En GitHub corre en cada PR y en cada push a
`main` (`.github/workflows/lighthouse.yml`), y los reportes se descargan como artefacto del job.

Accesibilidad, buenas prácticas y SEO exigen 1.00 en todas las páginas, salvo accesibilidad en los
artículos (0.96, por `target-size` en las celdas de los demos del editor): al corregirlo, subilo a 1.
El rendimiento solo avisa, no hace fallar el job: en los runners de GitHub varía mucho entre
corridas (0.67–0.84 en artículos que en local dan 0.92 o más).

### Supabase Studio (local)

El proyecto incluye Supabase local (Docker) con Studio para inspeccionar y editar la base de datos desde el navegador.

```
npm run supabase:start   # levanta el stack local, incluyendo Studio
npm run supabase:stop    # lo apaga
```

Con el stack corriendo, abrí Studio en [http://localhost:54323](http://localhost:54323). Ver `supabase/README.md` para instrucciones de migraciones.

Los correos que genera Supabase local —por ejemplo, los enlaces mágicos para iniciar sesión— no se envían a una casilla real. Podés recibirlos e inspeccionar sus enlaces en [http://127.0.0.1:54324/](http://127.0.0.1:54324/), la bandeja de entrada local que se inicia junto con el stack.

#### Migraciones

Con el stack local iniciado, aplicá únicamente las migraciones pendientes a tu base local:

```
npx supabase migration up
```

Para comprobar cuáles están aplicadas localmente, usá `npx supabase migration list`.

Sin flags, el CLI de Supabase siempre apunta al stack local. Para producción hay que pasar
`--remote` (antes `--linked`): sin ese flag, `db push` y `migration list` responden sobre la base
local aunque el repo esté vinculado al proyecto de producción. Primero verificá que el repo esté
vinculado al proyecto correcto y revisá qué migraciones faltan:

```
npx supabase link
npx supabase migration list --remote
```

La columna `remote` vacía marca las migraciones pendientes. Para ver qué se aplicaría sin cambiar
nada, usá `npx supabase db push --remote --dry-run`. Después aplicalas:

```
npx supabase db push --remote
```

`supabase db push --remote` modifica la base de producción y pide confirmación antes de aplicar.
Si lo corrés desde un agente o con `!` en Claude Code, no puede preguntar y se detiene sin
cambiar nada: agregá `--yes` solo después de haber revisado la lista de migraciones pendientes.

#### Si Docker está activo pero `127.0.0.1:54321` rechaza la conexión

Esto puede ocurrir después de mover o renombrar el directorio del proyecto: un contenedor local
puede conservar una ruta anterior y el gateway de Supabase no llega a iniciar. Recreá los
contenedores sin borrar la base local:

```
npm run supabase:stop
npm run supabase:start
```

No agregues `--no-backup` al comando de stop, porque elimina los volúmenes con los datos locales.
Finalmente, reiniciá `npm run dev`. `npx supabase status` debe mostrar todos los servicios activos,
incluido `supabase_kong_<project-id>`.
