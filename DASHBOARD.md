# Runara Dashboard

## ¿Qué es el Dashboard?

El Dashboard de Runara es una interfaz web local que te permite monitorizar y controlar todos tus procesos de forma visual y cómoda. Es como tener un panel de control completo para tu supervisor de procesos.

## Cómo usar el Dashboard

### 1. Iniciar el Dashboard

```bash
runara dashboard
```

Este comando:
- ✅ Verifica si el daemon está corriendo (lo inicia si no está)
- ✅ Levanta el servidor web local en http://127.0.0.1:43522
- ✅ Abre automáticamente tu navegador
- ✅ Te muestra la URL para acceder manualmente

### 2. ¿Qué puedes ver?

**Estado del Daemon**
- Indicador visual de si el daemon está corriendo o parado
- Se actualiza automáticamente cada 2 segundos

**Lista de Procesos**
- Tabla con todos tus procesos registrados
- Información en tiempo real: PID, estado, CPU, memoria, uptime, reintentos
- Auto-refresh cada 2 segundos

**Panel de Logs**
- Haz clic en cualquier proceso para ver sus logs
- Cambia between stdout/stderr
- Se actualiza automáticamente cada 3 segundos

### 3. Acciones disponibles

Para cada proceso puedes:
- **Start**: Iniciar un proceso parado
- **Stop**: Detener un proceso corriendo
- **Restart**: Reiniciar un proceso
- **Remove**: Eliminar un proceso del registro

### 4. Parar el Dashboard

```bash
Ctrl+C
```

## API HTTP Local

El dashboard expone una API REST local que puedes usar programáticamente:

### Endpoints disponibles

```http
GET /api/processes              # Lista todos los procesos
GET /api/processes/:name        # Info de un proceso específico
POST /api/processes/:name/start # Iniciar proceso
POST /api/processes/:name/stop  # Parar proceso  
POST /api/processes/:name/restart # Reiniciar proceso
DELETE /api/processes/:name     # Eliminar proceso
GET /api/processes/:name/logs?type=out&lines=100 # Logs del proceso
GET /api/daemon/status          # Estado del daemon
POST /api/daemon/stop           # Parar daemon
```

### Ejemplo de uso de la API

```bash
# Ver todos los procesos
curl http://127.0.0.1:43522/api/processes

# Ver logs de un proceso específico  
curl "http://127.0.0.1:43522/api/processes/mi-app/logs?type=out&lines=50"

# Reiniciar un proceso
curl -X POST http://127.0.0.1:43522/api/processes/mi-app/restart
```

## Arquitectura

El dashboard funciona como:
1. **Servidor HTTP local**: Solo accesible desde tu máquina (127.0.0.1)
2. **Puerto fijo**: 43522 (diferente al daemon que usa 43521)  
3. **Comunicación**: Habla con el daemon via TCP para obtener datos
4. **Frontend**: HTML + CSS + JavaScript vanilla (sin frameworks)

## Seguridad

- 🔒 **Solo local**: El dashboard NUNCA se abre a red externa
- 🔒 **Sin autenticación**: Es local, no necesita login
- 🔒 **Puerto fijo**: 43522 solo para localhost

## Troubleshooting

### El dashboard no abre

```bash
# Verifica que el daemon esté corriendo
runara daemon status

# Si no está, inícialo
runara daemon start

# Luego intenta dashboard de nuevo
runara dashboard
```

### El navegador no se abre automáticamente

Abre manualmente: http://127.0.0.1:43522

### Error "Puerto en uso"

Si ves error de puerto ocupado:
1. Para cualquier dashboard anterior: Ctrl+C
2. Espera unos segundos  
3. Vuelve a ejecutar `runara dashboard`

### No se ven los procesos

1. Verifica que tienes procesos registrados: `runara list`
2. Si no tienes, añade uno: `runara run "tu-comando" --name test`
3. Refresca el dashboard (se actualiza automáticamente)

## MVP Completado ✅

**Fase 1**: API local HTTP ✅
- Todos los endpoints implementados
- Comunicación con daemon via TCP
- Manejo de errores

**Fase 2**: Dashboard funcional ✅  
- Estado del daemon
- Tabla de procesos con auto-refresh
- Acciones: start, stop, restart, remove
- Panel de logs con auto-refresh
- Interfaz responsive

**Siguiente fase**: Edición de procesos
- Formulario para editar comando, cwd, configuración
- Implementación de PATCH /api/processes/:name

¡El dashboard está listo y funcional! 🚀