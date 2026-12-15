# AI Agent Harness — SAP CPI Skills Pack (`AGENTS.md` / `CLAUDE.md`)

Este archivo actúa como el **Harness de Ingeniería y Aprendizaje Continuo** para cualquier agente de IA (Google Antigravity, Claude Code, Cursor, GitHub Copilot) que utilice o mantenga el ecosistema **`sap-cpi-skills-pack`**.

---

## 1. Arquitectura del Ecosistema

El paquete consta de **9 Skills deterministas** sin dependencias externas (`zero-dependency Node.js ES Modules`) y una capa compartida en `shared/`:

- `shared/zip-utils.mjs`: Empaquetado/desempaquetado ZIP en memoria (DEFLATE/STORE), normalización de `META-INF/MANIFEST.MF` en raíz y plegado RFC 2822 a 72 bytes UTF-8 (`wrapManifestLine72`).
- `shared/pdf-utils.mjs`: Generador nativo de informes PDF 1.4 (`WinAnsiEncoding`, multipágina, tablas y bloques de código) sin librerías externas.
- `shared/cpi-sanitizer.mjs`: Limpieza reversible de bundles reales (endpoints, emails, IPs, alias de credenciales, valores de `.prop`, secretos, URNs privados y términos indicados) con alias consistentes y restauración desde un mapa local.
- `skills/sap-cpi-architect`: Diseño desde cero (3 etapas), documentación técnica corporativa de 8 secciones en PDF/MD (`extract-for-docs.mjs`), clonación/adaptación (`clone-iflow-bundle.mjs`), exportación de clientes de pruebas Postman v2.1 y OpenAPI 3.0 (`export-api-client.mjs`), y constructor de Value Mappings OSGi (`build-value-mapping.mjs`).
- `skills/sap-cpi-zip-inspector`: Auditoría estática de paquetes `.zip` e `.iflw`, generador de resumen PDF (`--pdf`), autorremediación interactiva (`--remediate ... --out`), comparador semántico de paquetes y control de versiones (`diff-iflow-zip.mjs`) y limpieza/restauración reversible de bundles reales (`sanitize-iflow-zip.mjs`).
- `skills/sap-cpi-groovy-generator` & `skills/sap-cpi-code-auditor`: Generación y auditoría AST/heurística de Groovy 2.4 / 4 (`validate-groovy.mjs`, `audit-groovy.mjs`).
- `skills/sap-cpi-xslt-studio`: Generación y validación XSLT 1.0 (Xalan) / 2.0 (Saxon-HE) (`validate-xslt.mjs`).
- `skills/sap-cpi-xsd-studio`: Inferencia multi-muestra y validación XSD 1.0 (`validate-xsd.mjs`), generador de mapeos gráficos (`build-mmap.mjs`) y simulador de ejecución de mapeos gráficos .mmap con payloads XML/JSON (`simulate-mmap.mjs`).
- `skills/sap-cpi-regex-studio`: Laboratorio Regex Java y expresiones Camel Simple (`test-camel-regex.mjs`).
- `skills/sap-cpi-mock-data-generator`: Generación de suites de pruebas E2E e integridad referencial (`pack-mock-suite.mjs`).
- `skills/sap-cpi-naming-conventions`: Convenciones de nomenclatura del equipo (paquetes, iFlows, Script Collections, participantes, mappings, scripts, headers/properties, variables…) y comprobador de nombres (`check-naming.mjs`).

---

## 2. Harness de Aprendizaje Continuo (Self-Improving Loop)

Cada vez que el usuario utilice una skill y durante las pruebas en SAP CPI aparezca un **error de subida/ejecución**, el usuario **corrija un resultado**, o el usuario **comparta un iFlow/Script Collection de ejemplo**, el agente **DEBE** aplicar automáticamente este ciclo de 5 pasos:

1. **Corregir el problema inmediato del usuario** en su artefacto de trabajo.
2. **Anonimizar y Abstraer (Zero Data Leakage)**:
   - Extraer la regla técnica genérica de SAP CPI.
   - **PROHIBIDO** guardar o subir a Git nombres de proyectos privados, nombres de clientes, URLs/endpoints reales, credenciales o valores de `.prop`.
   - **PROHIBIDO** leer o imprimir valores de archivos `.prop` privados.
3. **Actualizar el Script CLI Determinista**:
   - Programar la nueva regla o validación en el script `.mjs` correspondiente (`validate-groovy.mjs`, `inspect-iflow-zip.mjs`, `build-cpi-package.mjs`, `clone-iflow-bundle.mjs`, etc.) para que el fallo quede prevenido por código en futuras ejecuciones.
4. **Actualizar `SKILL.md` y Documentación Viva**:
   - Actualizar la `SKILL.md` implicada y sus `references/`.
   - Actualizar `docs/VALIDATION_RULES.md` (si hay nueva regla de validación) y registrar la lección aprendida en `docs/LESSONS_LEARNED.md`.
5. **Ejecutar Verificación y Sincronización**:
   - Ejecutar `node verify-all.mjs` (todos los módulos deben dar `PASS`).
   - Ejecutar `node setup-skills.mjs --target <ruta-workspace>` para sincronizar `.agents/` y `.claude/`.

---

## 3. Privacidad de Bundles Reales (Limpieza Reversible)

Regla completa: [`rules/sap-cpi-privacy-sanitize.md`](./rules/sap-cpi-privacy-sanitize.md).

1. **Preguntar antes de leer** un `.zip`/`.iflw`/Script Collection exportado de un tenant real (no generado por las skills): limpiar (recomendado), leer tal cual o limpiar siempre durante la sesión, y qué nombres de cliente/proyecto ocultar (`--terms`).
2. **Trabajar solo sobre el `.sanitized.zip`** (`sanitize-iflow-zip.mjs` o MCP `cpi_sanitize_zip`). Los alias (`host-001.sanitized.invalid`, `SANITIZED_PARAM_001`, `urn:sanitized:ns-001`…) son sintácticamente válidos y se conservan tal cual al editar.
3. **Nunca leer, imprimir ni subir** el mapa (`*.sanitize-map.json`, o `sanitize-map.json` con `--out-dir`): contiene los valores originales (ignorado en `.gitignore`).
4. **Restaurar antes de importar** en SAP CPI (`--restore` o MCP `cpi_restore_zip`). El inspector marca los alias pendientes como `SANITIZED-001` (CRÍTICO) y `build-cpi-package.mjs` se niega a empaquetarlos.

---

## 4. Documentación de Código (Groovy y XSLT)

Regla completa: [`rules/sap-cpi-code-documentation.md`](./rules/sap-cpi-code-documentation.md).

1. **Siempre al generar** un script o una hoja XSLT, y **al refactorizar o comentar** uno existente, usa la cabecera canónica. En Groovy es un bloque `/** */` en la línea 1 y en XSLT un `<!-- -->` antes de `<xsl:stylesheet>`. Contiene, en este orden: resumen, `Motivo:`, `Paso Script:`/`Motor:`, `Entrada:`, `Salida:`, `Errores:`, `Historial:` y `@version`.
2. **Todos los comentarios van en inglés** (etiquetas de la cabecera, Groovydoc, `//` y `<!-- -->`), sea cual sea el idioma de la conversación; `DOC_COMMENT_LANGUAGE` lo comprueba con `--docs`. Documenta con Groovydoc los métodos auxiliares. Los comentarios `//` explican el porqué. No dejes banners, `///`, código comentado ni TODO, y nunca pongas emails, endpoints, IPs ni secretos en comentarios.
3. Para un script existente, obtén el esqueleto con `validate-groovy.mjs <script> --doc-header` y completa los `TODO` sin inventar contratos.
4. Valida con `--docs` (`validate-groovy.mjs`, `audit-groovy.mjs`, `validate-xslt.mjs`; `docs: true` en MCP). El resultado debe tener 0 hallazgos CRITICAL/HIGH/MEDIUM.

---

## 5. Nomenclatura de Artefactos (Naming Conventions)

Regla completa: [`rules/sap-cpi-naming-conventions.md`](./rules/sap-cpi-naming-conventions.md).

1. Cualquier nombre de artefacto que crees, renombres o propongas (paquete, iFlow, Script Collection, participante, mapping, Value Mapping, script, router, esquema, header/property, paso, seguridad, JDBC, variable) sigue `skills/sap-cpi-naming-conventions/references/naming-conventions.md`: inglés, UpperCamelCase y sin nombres por defecto.
2. Valida con `check-naming.mjs` (o MCP `cpi_check_naming`) antes de entregar. No inventes la unidad de negocio.
3. No renombres lo que ya corre en un tenant sin un plan de migración (ID inmutables, variables que empiezan de cero).
