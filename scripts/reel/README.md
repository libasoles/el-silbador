# Reel de Instagram

Filma el editor real, en local, y arma un video vertical (1080×1920, sin audio) que muestra cómo se
escribe y publica una canción. No usa Supabase ni Docker: `fake-supabase.mjs` responde en memoria.
El navegador bloquea todo pedido externo. Necesita Google Chrome y `ffmpeg`.

```sh
# 1. La app, apuntando al backend simulado
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 NEXT_PUBLIC_SUPABASE_ANON_KEY=fake \
NEXT_PUBLIC_GA_MEASUREMENT_ID= npx next dev -p 4377 -H 127.0.0.1

# 2. Filmar: cuadros crudos y línea de tiempo en dist/reel/material
node scripts/reel/record.mjs

# 3. Componer: rótulos, cámara, cursor, apertura y cierre
node scripts/reel/compose.mjs
```

- Textos, colores, apertura y cierre: `compose.mjs`. Alcanza con repetir el paso 3.
- Acciones, ritmo y encuadre: `record.mjs`. Hay que repetir los pasos 2 y 3.
- Letra, acordes y notas: `song.mjs`.

`dist/reel/material` guarda los cuadros crudos (`cuadros/`), los rótulos (`rotulos/`) y un clip por
escena (`clips/`), para reusar en otra edición.
