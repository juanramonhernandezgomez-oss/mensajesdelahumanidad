# Mensajes de la Humanidad

Web app mundial con mapa interactivo donde cada usuario registrado puede dejar un mensaje geolocalizado.

## Funcionalidades MVP

- Registro y login con usuario/contraseña.
- Mapa global interactivo con zoom alto (estilo mundo enorme).
- Publicación de mensajes vinculados a coordenadas (click en mapa o geolocalización).
- Visualización de mensajes como marcadores + feed lateral.

## Ejecutar

```bash
npm install
npm run dev
```

Luego abre: `http://localhost:3000`

## Siguientes pasos recomendados

- Moderación y reporte de mensajes.
- Filtros por idioma/fecha/tema.
- Clustering de marcadores para millones de mensajes.
- Migrar auth a OAuth y tokens rotativos.
- Usar PostGIS para búsqueda geoespacial avanzada.
