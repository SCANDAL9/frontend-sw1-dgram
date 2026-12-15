# Estándar Universal de Arquitectura Frontend (Agnóstico a Frameworks)

Este documento define la **especificación arquitectónica obligatoria** para la organización de carpetas y capas en cualquier proyecto de Frontend. Es completamente agnóstico al framework y librería de UI (aplicable a Angular, React, Vue, Svelte, Solid, Next.js, etc.).

---

## 1. Filosofía Arquitectónica

1. **Screaming Architecture**: La estructura del proyecto refleja las áreas y flujos de negocio (`workspace`, `catalog`, `analytics`), no conceptos técnicos genéricos como `components/`, `services/`, `models/` tirados en la raíz.
2. **Separación Contenedor / Presentación (Smart vs. Presentational)**:
   - **Smart Components / Pages**: Manejan estado, inyectan servicios, coordinan eventos del usuario y orquestan la vista.
   - **Presentational Components (Dumb)**: Reciben datos por propiedades/inputs, emiten eventos y renderizan UI sin conocer servicios ni HTTP.
3. **Flujo Unidireccional de Datos**:
   - Los datos fluyen hacia abajo (`Props` / `Inputs`).
   - Las intenciones del usuario fluyen hacia arriba (`Events` / `Outputs` / `Actions`).
4. **Núcleo Técnico (`core/`) vs. UI Reutilizable (`shared/`)**:
   - **`core/`**: Singletons transversales, guards de navegación, interceptores de red, sesión, tema. Se importa solo una vez a nivel de aplicación.
   - **`shared/`**: Componentes visuales genéricos, directivas y pipes reutilizables en múltiples módulos (botones, dropdowns, inputs genéricos, formateadores).

---

## 2. Topología de Carpetas

```
<frontend-root>/src/ (o app/)
├── core/                                   # Kernel técnico transversal (Singletons e infraestructura)
│   ├── services/                           # Servicios globales (ThemeService, ToastService, LoggerService)
│   ├── guards/                             # Guards de enrutamiento (AuthGuard, GuestLeaveGuard, RoleGuard)
│   ├── interceptors/                       # Interceptores de transporte HTTP (AuthToken, ErrorHandler)
│   └── components/                         # Componentes de infraestructura visual global (ToastContainer, GlobalSpinner)
│
├── shared/                                 # Elementos de UI puramente presentacionales y reutilizables
│   ├── components/                         # UI Atómica/Molecular (Button, Modal, Dropdown, Tooltip, Badge)
│   ├── directives/                         # Directivas transversales (ClickOutside, Autofocus, TooltipDirective)
│   ├── pipes/ (o formatters/)              # Transformaciones puras de texto/datos (DateAgo, CurrencyFormat, Slugify)
│   └── utils/                              # Funciones puras de utilidad general (math, array, debounce)
│
├── <modulo>/                               # Módulo de Dominio del Negocio (ej: workspace, modeling, store)
│   └── <caso_de_uso>/                      # Caso de Uso o Característica (ej: authentication, projects, diagram)
│       ├── pages/                          # Vistas enlazadas al router (Smart Components contenedores)
│       ├── components/                     # Componentes visuales especializados de este caso de uso
│       ├── services/                       # Fachadas de API, manejo de estado reactivo local / Signal / Store
│       ├── models/                         # Interfaces, Types y contratos de datos consumidos por la vista
│       └── adapters/ (o mappers/)          # Adaptación de DTOs del backend al modelo que necesita la UI
│
├── app.routes (o routing/)                 # Definición central de rutas y Lazy Loading
├── app.config (o providers/)               # Configuración de inyección y arranque de la aplicación
└── app.component (o shell/)                # Contenedor raíz de la aplicación (Header, Sidebar shell, RouterOutlet)
```

---

## 3. Especificación Detallada de Cada Capa

### `core/` (Infraestructura Técnica Transversal)
- **Responsabilidad:** Provee los cimientos técnicos compartidos de la aplicación. Gestiona la autenticación global, tokens en cabeceras HTTP, guards de navegación, captura centralizada de errores no controlados y servicios de utilidad transversal (temas visuales, cola de toasts).
- **Tipo de archivos:** Servicios con alcance singleton (`providedIn: 'root'`, React Context providers raíz, Pinia root stores), interceptores funcionales HTTP, guards de activación/desactivación de rutas.
- **Regla de Dependencia:** `core/` **NO DEBE** depender de componentes de módulos específicos de negocio. Los módulos de negocio sí consumen `core/`.
- **Prohibido:**
  - NUNCA colocar componentes visuales específicos de un caso de uso dentro de `core/`.
  - NUNCA importar páginas de negocio aquí.

---

### `shared/` (Componentes y Utilidades Presentacionales Reutilizables)
- **Responsabilidad:** Biblioteca de diseño interna del proyecto. Alberga componentes que no conocen ningún caso de uso específico y pueden usarse indistintamente en cualquier pantalla (ej: un botón con spinner, un modal con backdrop genérico, un input con autocompletado).
- **Tipo de archivos:** Componentes presentacionales independientes (Dumb components), directivas de comportamiento del DOM, pipes o filtros puros de renderizado.
- **Regla de Dependencia:** No conocen `core/` ni ningún `<modulo>/`. Son componentes 100% aislados y testeables.
- **Prohibido:**
  - NUNCA inyectar servicios que hagan llamadas HTTP a APIs del negocio.
  - NUNCA acoplar tipos o interfaces de un caso de uso específico dentro de un componente `shared/`.

---

### `<modulo>/<caso_de_uso>/pages/` (Smart Components / Vistas de Ruta)
- **Responsabilidad:** Punto de entrada de la navegación. Representa la pantalla o página que se activa al coincidir una ruta en la URL. Conecta la vista con los servicios del caso de uso, orquesta el ciclo de vida, captura parámetros de ruta y distribuye datos a los sub-componentes.
- **Tipo de archivos:** Componentes de página (`home.component.ts`, `canvas-page.component.ts`, `order-detail.page.tsx`).
- **Regla de Dependencia:** Importa y coordina los `services/` y `components/` del caso de uso, además de `shared/` y `core/guards`.
- **Prohibido:**
  - NUNCA escribir peticiones HTTP directas con `fetch` o `HttpClient` en el template o controlador de la página; siempre delegar en la capa `services/`.
  - NUNCA acumular cientos de líneas de marcado HTML: descomponer la vista en subcomponentes dentro de `components/`.

---

### `<modulo>/<caso_de_uso>/components/` (Componentes Especializados)
- **Responsabilidad:** Elementos visuales que pertenecen única y exclusivamente a este caso de uso (ej: el lienzo de dibujo de un diagrama, la barra de herramientas específica de modelado, el modal de invitar miembros).
- **Tipo de archivos:** Componentes UI especializados, modales de acción, paneles laterales, barras de herramientas especializadas.
- **Regla de Dependencia:** Pueden consumir `models/` del caso de uso y componentes de `shared/`. Idealmente reciben datos por inputs y notifican por outputs.
- **Prohibido:**
  - NUNCA reutilizar un componente especializado en un módulo completamente ajeno. Si dos módulos distintos necesitan la misma pieza visual, debe abstraerse hacia `shared/`.

---

### `<modulo>/<caso_de_uso>/services/` (Servicios de Caso de Uso y Estado)
- **Responsabilidad:** Comunicación con el Backend y gestión del estado del caso de uso. Realiza las llamadas HTTP hacia la API REST/WebSocket, mantiene el estado reactivo local (Signals, Observables, Zustand/Redux slice), aplica transformaciones y maneja el almacenamiento local o caché si aplica.
- **Tipo de archivos:** Clases de servicio inyectables, clientes API, stores reactivos, controladores de teclado/eventos.
- **Regla de Dependencia:** Consume `models/` y `adapters/`.
- **Prohibido:**
  - NUNCA manipular directamente elementos del DOM (`document.getElementById`, manipulación imperativa de estilos).
  - NUNCA almacenar referencias a componentes visuales.

---

### `<modulo>/<caso_de_uso>/models/` (Modelos de Datos y Tipos)
- **Responsabilidad:** Define las estructuras de datos que la interfaz de usuario necesita para operar (tipos, interfaces, enums, contratos de eventos).
- **Tipo de archivos:** Archivos `.model.ts` o `.types.ts` con definiciones de interfaces, tipos unión, enums y estructuras inmutables.
- **Regla de Dependencia:** No depende de ninguna capa de UI ni de servicios. Son puras declaraciones de tipos.
- **Prohibido:**
  - NUNCA incluir código ejecutable con efectos secundarios en archivos de modelos.

---

### `<modulo>/<caso_de_uso>/adapters/` (o `mappers/`)
- **Responsabilidad:** Desacopla la estructura del backend de la estructura que necesita la interfaz visual. Convierte los DTOs que vienen de la red en los modelos óptimos para la UI (y viceversa). Si la API cambia nombres de propiedades o formatos de fechas, solo cambia el adaptador, sin tocar los componentes visuales.
- **Tipo de archivos:** Funciones puras de mapeo (`toUIModel(dto)`, `toBackendPayload(model)`).
- **Regla de Dependencia:** Conoce tanto los contratos del Backend (DTOs) como los `models/` del Frontend.
- **Prohibido:**
  - NUNCA disparar llamadas a APIs o manipular estado dentro de un adaptador.

---

## 4. Fronteras Semánticas UML en el Canvas de dgram

Para asegurar consistencia visual y semántica con el Backend y el modelo de datos, la pizarra de dgram aplica las siguientes restricciones:
1. **Herencia Simple entre Clases:** El canvas bloquea trazar más de una relación `Generalization` desde una clase o clase abstracta. La herencia múltiple se reserva exclusivamente para `interface`.
2. **Sin Auto-Herencia ni Auto-Realización:** Se bloquea la creación de relaciones reflexivas de herencia o realización hacia el mismo elemento (`source == target`).
3. **Enums y DataTypes:** Se restringe su participación en asociaciones directas o jerarquías de herencia; se consumen exclusivamente mediante el catálogo de tipos de atributos.
4. **Acotamiento de Edición de Relaciones:** El lienzo y modales se mantienen enfocados en roles, multiplicidades y nombres de asociación, descartando visibilidad de roles o calificadores que no tengan traducción relacional.

