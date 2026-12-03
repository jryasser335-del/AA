# FLUXO+

Web de películas, series y deportes en vivo (estilo streaming oscuro, acento lima #d4ff3a).
No retransmite contenido: muestra información, tráilers oficiales y enlaces legales.

## Stack
HTML + CSS + JS estático (SPA con rutas por hash), PWA (manifest + sw.js). Sin backend.

## APIs (públicas, sin clave, con CORS)
- Películas: RSS de Apple/iTunes `itunes.apple.com/mx/rss/topmovies/limit=N[/genre=ID]/json` (póster, sinopsis en español, tráiler .m4v, enlace a Apple TV).
- Series: TVmaze `api.tvmaze.com/shows`, `/schedule/web?date=`, `/search/shows?q=`.
- Deportes: ESPN `site.api.espn.com/apis/site/v2/sports/{dep}/{liga}/scoreboard?dates=`, `/news`, y `apis/v2/sports/{dep}/{liga}/standings` (lang=es, region=co). Ligas: BetPlay, Premier, LaLiga, Champions, Serie A, Libertadores, NBA. Marcadores se refrescan cada 30 s.

## Secciones
Inicio (hero n.º 1 con tráiler, hoy en deportes, filas), Películas (géneros), Series, Deportes (fechas, partidos, tabla, noticias), Mi lista (localStorage), buscador global.

## Publicado
https://nuevaia.com/remoto/usuario4302/fluxo-plus/
