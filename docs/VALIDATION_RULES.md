# Especificación de Reglas de Validación Determinista (`VALIDATION_RULES.md`)

Este documento detalla todas las reglas técnicas verificadas por los scripts de `sap-cpi-skills-pack`.

---

## 1. Reglas de Auditoría de Arquitectura BPMN 2.0 (`.iflw`)

Aplicadas por `inspect-iflow-zip.mjs` y `build-cpi-package.mjs`:

| Código | Severidad | Regla | Descripción Técnica |
| :--- | :--- | :--- | :--- |
| `IFLW-001` | `HIGH` | **Exception Subprocess Obligatorio** | Todo proceso de integración debe incluir un `<bpmn2:subProcess>` con la propiedad `activityType = ErrorEventSubProcessTemplate` para capturar fallos de ejecución. |
| `IFLW-002` | `CRITICAL` | **Prohibición de HTTP sin cifrado TLS** | Detecta adaptadores o endpoints configurados con `http://` plano (excluyendo namespaces estándar XML/W3C). Exige `https://`. |
| `IFLW-003` | `MEDIUM` | **Externalización de Parámetros (`{{param}}`)** | Detecta URLs fijas o credenciales incrustadas en propiedades `<ifl:property>` en lugar de parámetros externalizados `{{Host_Endpoint}}`. |
| `IFLW-004` | `MEDIUM` | **Timeouts Explícitos en `ExternalCall`** | Verifica que todo paso `Request-Reply` (`ExternalCall`) tenga un timeout en el `messageFlow` (canal) asociado. La autorremediación (`--fix timeouts`) solo añade `httpRequestTimeout` en `bpmn2:messageFlow/extensionElements` cuando `ComponentType=HTTP`, nunca en el `serviceTask`. Otros adaptadores (OData, SOAP…) usan claves propias y se reportan para revisión manual. Es idempotente. |
| `IFLW-005` | `HIGH` | **Prevención de Fuga de Memoria en Content Modifier** | Bloquea el almacenamiento de `${body}` o `${in.body}` dentro de Exchange Properties o Headers en pasos `Enricher` (Content Modifier), ya que las propiedades persisten durante toda la vida del Exchange. |
| `IFLW-006` | `ADVISORY` | **Streaming en Splitters (`streaming=true`)** | Detecta pasos `Splitter` (`General`/`Iterating Splitter`) con `<key>streaming</key><value>false</value>`, recomendando activar streaming para evitar cargar lotes XML/JSON completos en memoria DOM. |
| `IFLW-007` | `ADVISORY` | **Ruta por Defecto en Routers (`default`)** | Verifica que todo `<bpmn2:exclusiveGateway>` defina su atributo `default` para evitar fallos por mensajes sin ruta coincidente. |
| `IFLW-008` | `ADVISORY` | **CPILint `CleartextBasicAuth` y `CsrfProtectionRequired`** | Detecta Basic Auth **por canal** (`messageFlow`) con la clave propia de cada adaptador: HTTP/OData `authenticationMethod=Basic`, SOAP/IDoc `authentication=Basic`, XI `AuthenticationType=BasicAuthentication`, AS2 `authenticationType=BasicAuthentication` y AS4 `authenticationType=basic`. Queda exento si el canal declara `proxyType=sapcc` (Cloud Connector on-premise). También detecta `xsrfProtection=0` (CSRF deshabilitado). |
| `IFLW-009` | `ADVISORY` | **Opciones de sistema OData sin `$`** | En un canal cuya dirección contiene `odata`, `httpAddressQuery` usa `expand=`, `filter=`, `select=`, `orderby=`, `top=`, `skip=`, `count=`, `search=` o `inlinecount=` sin el `$` inicial. El servicio las ignora o las rechaza: un `expand=` sin `$` devuelve solo las cabeceras y la integración cree que no hay datos relacionados. No resta score. |
| `IFLW-010` | `ADVISORY` | **Proceso local que nadie invoca** | Un `bpmn2:process` que no es el destino de ningún Process Call (`processId`), ni arranca por un canal de entrada (sender) ni por un temporizador. Suele ser un paso que alguien dejó creado y sin enlazar: la funcionalidad parece estar en el iFlow pero no se ejecuta. No resta score. |
| `IFLW-011` | `ADVISORY` | **Parámetro configurado que el iFlow no usa** | Una clave de `parameters.prop` que ningún `{{clave}}` del `.iflw` referencia (por ejemplo, el parámetro antiguo de un timer que se renombró). Confunde al configurar otro tenant. Solo se leen las claves, nunca los valores. No resta score (LL-041). |
| `IFLW-012` | `ADVISORY` | **Host escrito en un canal** | Las claves `host`, `hostname`, `server`, `serverHost` o `endpointHost` de un canal tienen un nombre de host fijo (sin `{{...}}`). No es una URL, así que `IFLW-003` no lo ve, y no se puede cambiar desde *Configure* al pasar a otro tenant (típico: el host del adaptador de S3 o SFTP). No resta score (LL-041). |
| `IFLW-013` | `ADVISORY` | **Cabecera con secreto que sigue en el mensaje** | Un canal deja pasar una cabecera cuyo nombre parece un secreto (`*api-key*`, `Authorization`, `*token*`, `*secret*` en `allowedRequestHeaders`) y ningún Content Modifier la borra (`Action=Delete`). Con el trace activado su valor se ve en claro en el monitor. No resta score (LL-041). |
| `IFLW-014` | `ADVISORY` | **Convenciones de nomenclatura** | `inspect-iflow-zip.mjs` resume (sección 5k, `heuristics.namingConventions`) los avisos `NAME-*` de `sap-cpi-naming-conventions` sobre los nombres del bundle. No cambia la puntuación; el detalle está en `check-naming.mjs <bundle.zip>`. |
| `MANIFEST-NAME-ID` | `ADVISORY` | **Nombre distinto del ID** | `Bundle-Name` no coincide con `Bundle-SymbolicName`. En CPI el ID no se puede cambiar: se importa, se transporta y se reemplaza por ID, así que la diferencia confunde al buscar el artefacto (LL-041). |
| `OSGI-001` | `CRITICAL` | **Raíz OSGi sin Carpeta Intermedia (`manifestIssues`)** | Verifica que `META-INF/MANIFEST.MF` esté exactamente en la raíz del `.zip` (`META-INF/MANIFEST.MF` y no `Subcarpeta/META-INF/MANIFEST.MF`). Evita el error `Upload the artifact failed. The project must contain a valid manifest file`. |
| `OSGI-002` | `CRITICAL` | **Límite de 72 Bytes UTF-8 por Línea en `MANIFEST.MF`** | Verifica que ninguna línea física de `META-INF/MANIFEST.MF` supere los 72 bytes UTF-8 y que las continuaciones inicien con espacio simple (`\r\n `). La reparación y el clonado despliegan (unfold) las cabeceras antes de modificarlas y conservan las secciones `Name:` separadas por línea en blanco (`shared/manifest-utils.mjs`). |
| `ZIP-001` | `CRITICAL` | **Zip-Slip y Rutas Inseguras** | Se rechaza cualquier entrada con ruta absoluta, letra de unidad, `..` o bytes nulos, tanto al leer como al crear o extraer `.zip` (`resolveInside`). |
| `ZIP-002` | `CRITICAL` | **Límites Anti Zip-Bomb** | Máx. 5000 entradas, 64 MB por entrada, 256 MB en total y ratio de compresión ≤ 200 (en entradas > 1 MB). Ajustable con `readZipEntries(input, { limits })`. |
| `PRIV-001` | `CRITICAL` | **Redacción de `.prop`** | Los valores de `parameters.prop` (y de cualquier `.prop` salvo `metainfo.prop`) se devuelven como `[REDACTED]` en `extractBundleFile` y `diff-iflow-zip`, y como `{{key}}` en Postman/OpenAPI. Solo se muestran con opt-in explícito (`showPropValues` / `--resolve-params`). |
| `PRIV-002` | `INFO` | **Limpieza reversible** | `sanitize-iflow-zip.mjs` / `cpi_sanitize_zip` sustituye endpoints, emails, IPv4, URNs privados, alias de credenciales, secretos, valores de `.prop`, nombres de bucket (`s3://` y literales junto a un nombre con `bucket`, alias `bucket-NNN.sanitized.invalid`, LL-039) y `--terms` por alias consistentes. El mapa local (`*.sanitize-map.json`, permisos 0600, en `.gitignore`) permite `--restore`. |
| `SANITIZED-001` | `CRITICAL` | **Bundle con alias de limpieza** | El inspector (−40) y `build-cpi-package.mjs` (error) detectan `*.sanitized.invalid`, `SANITIZED_{CRED,PARAM,SECRET,TERM}_NNN` o `urn:sanitized:`. El bundle fallaría en el tenant: hay que restaurarlo antes de importarlo. |

---

## 2. Reglas de Validación y Scoring para Scripts Groovy

Aplicadas por `validate-groovy.mjs` y `audit-groovy.mjs`.

### 2.1. Fórmula de Puntuación (Score 0 - 100)
Todo script parte de **100 puntos** y se restan puntos según la severidad de cada hallazgo:
- **CRÍTICA (`CRITICAL`):** `-30` puntos
- **ALTA (`HIGH`):** `-15` puntos
- **MEDIA (`MEDIUM`):** `-5` puntos
- **BAJA (`LOW`):** `-2` puntos

### 2.2. Reglas Base y *Ensure Upgrade Readiness* (Groovy 2.4 / Groovy 4)
1. **Firma Oficial (Script v1 y v2):** Debe declarar `import com.sap.gateway.ip.core.customdev.util.Message` (v1) o `import com.sap.it.script.v2.api.Message` (v2 / Groovy 4) y `def Message processData(Message message)` retornando `message`.
2. **Prohibición de Wildcards (`UPGRADE-WILDCARD`):** Prohibido usar `import paquete.*`. Toda clase debe importarse explícitamente para superar el chequeo *Ensure Upgrade Readiness* de SAP CPI.
3. **Cero Imports No Utilizados (`UPGRADE-UNUSED-IMPORT`):** Todo `import` declarado debe referenciarse en el cuerpo del script.
4. **Prohibición de Frameworks Restringidos e Internos (`INTERNAL_CAMEL_IMPORT`):** Según la directriz oficial SAP *"Restrict usage to supported frameworks and libraries"*, está prohibido importar `org.apache.camel.impl.*`, `org.apache.camel.processor.*`, `com.sap.it.script.v2.api.proxy.*`, `org.osgi.framework.*`, `org.springframework.*`, `com.zaxxer.hikari.*`, `groovy.sql.*`, `org.quartz.*` o `net.sf.saxon.*`.
5. **Compatibilidad de Paquete XML en Groovy 2.4 vs Groovy 4 (versión explícita con `--groovy 2.4|4` / `groovyVersion`):** La versión de Groovy se elige en el paso Script del iFlow y **no se infiere** de la API `Message` (v1/v2).
   - `GROOVY24_INVALID_XMLSLURPER_IMPORT` (`CRITICAL`, solo con `--groovy 2.4`): `groovy.xml.XmlSlurper`, `XmlParser` y `slurpersupport.GPathResult` no existen en Groovy 2.4. Usa `groovy.util.*`.
   - `GROOVY4_REMOVED_GROOVY_UTIL_XML` (`CRITICAL`, solo con `--groovy 4`): `groovy.util.XmlSlurper`, `XmlParser`, `XmlNodePrinter` y `slurpersupport.GPathResult` se eliminaron en Groovy 4. Usa `groovy.xml.*`.
   - `GROOVY_VERSION_DEPENDENT_XML_API` (`MEDIUM`, sin versión): el script usa una API XML que solo compila en una de las dos versiones; indica `--groovy` para validarlo con certeza.
   - `GROOVY4_CAMEL_IMPORT` (`HIGH`, solo con `--groovy 4`): import directo de `org.apache.camel.*`.
   - `GROOVY4_DATE_EXTENSIONS` (`MEDIUM`, solo con `--groovy 4`): `Date.format()` / `Date.parse()` de la GDK, que en Groovy 4 dependen del módulo opcional `groovy-dateutil`. Usa `java.time`.
6. **Prohibición de `Reader.getText(String charset)` (`READER_GETTEXT_CHARSET_ERROR`):** En Java y Groovy, `Reader` (`BufferedReader`, `StringReader`) ya es un flujo de caracteres y carece de método `.getText(String charset)`. Llamar a `bodyReader.getText('UTF-8')` lanza `MissingMethodException: No signature of method: java.io.BufferedReader.getText() is applicable for argument types: (java.lang.String) values: [UTF-8]`. Debe pasarse el `Reader` directamente a `.parse(bodyReader)` o llamarse `bodyReader.getText()` **sin argumentos**.
7. **Prevención de Fuga en Metaspace (`DYNAMIC_CODE_EVAL_OOM`):** Prohibido instanciar `GroovyShell` o `Eval.me()` en tiempo de ejecución, ya que genera ClassLoaders por cada mensaje hasta agotar la memoria Metaspace del Worker Node.
5. **Prohibición de `setBody` con 2 argumentos (`API-SETBODY-ARGS`):** `message.setBody(payload, Class)` no existe en la interfaz `Message` de SAP CPI; debe usarse únicamente `message.setBody(payload)`.
6. **Seguridad XML Anti-XXE (`SEC-XXE`):** Todo uso de `XmlSlurper` o `XmlParser` debe deshabilitar DTDs externos mediante `setFeature("http://apache.org/xml/features/disallow-doctype-decl", true)`. El analizador de comentarios preserva literales URL (`http://`, `https://`) para evitar falsos positivos al verificar features SAX/DOM.
8. **Inmutabilidad y Seguridad de Hilos en `@Field` y `Binding` (`MUTABLE_FIELD_STATE` / `UNDECLARED_BINDING_VARIABLE`):** Si se emplea `@Field` (`groovy.transform.Field`) para constantes a nivel de script, debe declararse obligatoriamente con `final` (`@Field final`). Asimismo, toda variable dentro de `processData` debe declararse con `def` o tipo explícito (`String`, `Map`, etc.); asignar variables sin declararlas las inyecta en el `Binding` global compartido de la instancia `Script`, provocando condiciones de carrera entre hilos concurrentes.
9. **Gestión de Zona Horaria (`TZ-DEFAULT`):** Prohibido usar `new Date()` o `LocalDateTime.now()` sin `ZoneId.of("UTC")` explícito.
10. **Higiene del Message Processing Log (`MPL-UNCONDITIONAL`):** Todo `addAttachmentAsString` debe ejecutarse únicamente dentro de bloques `catch`, en scripts manejadores de `CamelExceptionCaught` / `SAP_MessageProcessingLogCustomStatus` o condicionado a `LogAttachments` / `ENABLE_PAYLOAD_LOGGING` / `SAP_MessageProcessingLogLevel` (`DEBUG` / `TRACE`).
11. **Protección de Cabeceras Reservadas (`RESERVED_HEADER_MUTATION`):** Bloquea la sobrescritura de cabeceras internas de Apache Camel (`Camel*`) y de sistema (`SAP_*`), permitiendo explícitamente las cabeceras oficiales de monitoreo MPL de SAP CPI (`SAP_ApplicationID`, `SAP_Sender`, `SAP_Receiver`, `SAP_MessageType`, `SAP_MplCorrelationId`, `SAP_PregeneratedMplId`).

### 2.3. Reglas por Directiva Activa (`--directives`)
- `jsonSlurper`: Exige `groovy.json.JsonSlurperClassic` en lugar de `JsonSlurper` (`LazyMap` no serializable en CPI).
- `streaming`: Exige `message.getBody(java.io.Reader)` y cierre explícito en bloque `finally`.
- `xmlParser`: Distingue lectura (`XmlSlurper` + `StreamingMarkupBuilder`) de mutación in-place (`XmlParser` + `XmlNodePrinter`).
- `mpl`: Verifica adjuntos MPL protegidos por nivel de log o bloque de excepción.
- `secureStore`: Exige `ITApiFactory.getService(SecureStoreService.class, null)` y validación de nulidad de `getUserCredential`.
- `valueMapping`: Exige `ITApiFactory.getApi(ValueMappingApi.class, null)`.
- `utcDates`: Exige `java.time.*` con `ZoneId.of("UTC")`.
- `headers`: Exige acceso tipado/seguro con `?.toString()` y valores por defecto.
- `sql`: Prohibida la interpolación GString `"SELECT ... ${var}"`; exige parámetros `?`.
- `throwEx`: Exige bloques `try / catch (Exception e)` relanzando `throw new Exception("CPI-ERR: ...")`.

### 2.4. Estándar de Documentación (`--docs`)
Lo aplican `validate-groovy.mjs`, `audit-groovy.mjs` y `validate-xslt.mjs` con `--docs`, y el MCP con `docs: true`. Está implementado en `shared/doc-standard.mjs`; la especificación completa está en [`rules/sap-cpi-code-documentation.md`](../rules/sap-cpi-code-documentation.md). Sin `--docs` solo se aplican `DOC_SECRET_IN_COMMENT` y `DOC_SENSITIVE_COMMENT`, que son de seguridad y están siempre activas (en XSLT cuentan como error de validación). El resto de reglas `DOC_*` no afecta al score técnico.

| Código | Severidad | Regla |
| :--- | :--- | :--- |
| `DOC_MISSING_HEADER` | `MEDIUM` | El script no empieza con la cabecera `/** ... */` (resumen, `Motivo:`, `Paso Script:`, `Entrada:`, `Salida:`, `Errores:`, `Historial:`, `@version`). |
| `DOC_PLACEHOLDER` | `MEDIUM` | La cabecera tiene `TODO`, `FIXME`, `TBD` o `XXX`: el esqueleto de `--doc-header` está sin completar. |
| `DOC_RUNTIME_MISMATCH` | `MEDIUM` | `Paso Script:` contradice `--groovy` o el `import` del `Message` (v1/v2). Es `LOW` si no indica versión o API. |
| `DOC_SECRET_IN_COMMENT` | `CRITICAL` | Password, token, API key o credencial `Bearer`/`Basic` en un comentario. |
| `DOC_SENSITIVE_COMMENT` | `HIGH` | Email, URL de un host real o IP en un comentario. Se permiten `*.example.com`, `*.invalid`, rangos de documentación y enlaces a `sap.com`, `w3.org` y `apache.org`. |
| `DOC_HEADER_NOT_FIRST`, `DOC_MISSING_SUMMARY`, `DOC_SUMMARY_FORMAT`, `DOC_MISSING_RUNTIME`, `DOC_MISSING_SECTION`, `DOC_MISSING_VERSION`, `DOC_HISTORY_FORMAT`, `DOC_HISTORY_VERSION_MISMATCH` | `LOW` | Forma de la cabecera: posición, resumen de una frase terminada en punto, secciones obligatorias (`Errores` si hay `throw`), `@version X.Y.Z` y entradas `X.Y.Z  AAAA-MM-DD  texto` con la más reciente primero. |
| `DOC_MISSING_METHOD_DOC`, `DOC_PARAM_MISMATCH` | `LOW` | Métodos auxiliares sin Groovydoc, o con `@param` que no coinciden con la firma. |
| `DOC_COMMENT_LANGUAGE` / `XSLT_DOC_COMMENT_LANGUAGE` | `MEDIUM` | Un comentario (cabecera, Groovydoc, `//` o `<!-- -->`) está escrito en español: los comentarios van siempre en inglés. Heurística por vocabulario frecuente; los mensajes de excepción y los textos al usuario final no cuentan. Solo con `--docs`. |
| `DOC_COMMENTED_OUT_CODE`, `DOC_TODO_LEFT`, `DOC_BANNER_COMMENT`, `DOC_MARKDOWN_DOC_COMMENT` | `LOW` | Código comentado, TODO/FIXME, banners `// ====` o comentarios `///`. |
| `XSLT_DOC_*` | igual que su equivalente | Las mismas reglas para la cabecera `<!-- -->` de las hojas XSLT, más `XSLT_DOC_PARAM_MISMATCH` (un `xsl:param` sin documentar en `Parámetros:`). |

---

## 3. Reglas de Validación XSLT (`validate-xslt.mjs`)

1. **Bloqueo de Sintaxis Híbrida Inválida (`XSLT-CURLY-TEXT`):** En XSLT, las llaves `{campo}` (Attribute Value Templates) solo se evalúan dentro de atributos XML. Escribir `<Tag>{campo}</Tag>` imprime literalmente `{campo}`; debe usarse `<xsl:value-of select="campo"/>`.
2. **Compatibilidad de Motor XSLT 1.0 (Xalan):**
   - Prohibido usar `exclude-result-prefixes="#all"` (exclusivo de XSLT 2.0).
   - Prohibido usar `<xsl:for-each-group>` en XSLT 1.0 (requiere Muenchian Grouping con `<xsl:key>` y `generate-id()`).
3. **Limpieza de Nodos en Blanco:** Verifica la presencia de `<xsl:strip-space elements="*"/>`.
4. **Funciones de Extensión SAP CPI (`--scenario=headers`):** Exige declarar `xmlns:cpi="com.sap.it.rt.adapter.xpath.api.XmlExtFunctions"` o `xmlns:sapci="http://sap.com/it/"`, `exclude-result-prefixes` y `<xsl:param name="exchange"/>`. Para lecturas de cabeceras/propiedades entrantes se recomienda la inyección directa mediante `<xsl:param name="HeaderName" select="'DEFAULT'"/>`.
5. **XSLT 3.0 `json-to-xml()` (Saxon-HE):** Verifica que si se utiliza `json-to-xml()`, el atributo `version="3.0"` esté declarado junto con `xpath-default-namespace="http://www.w3.org/2005/xpath-functions"`.

---

## 4. Reglas de Expresiones Regulares y Apache Camel (`test-camel-regex.mjs`)

1. **Anclaje Estricto:** Toda expresión regular de validación debe iniciar con `^` y finalizar con `$` para evitar coincidencias parciales accidentales en el Router de SAP CPI.
2. **Prevención de ReDoS (*Catastrophic Backtracking*):** Detecta cuantificadores anidados ambiguos como `(.+)+`, `(.*)+` o `([a-zA-Z]+)*` que pueden bloquear los hilos de trabajo del tenant SAP CPI.
3. **Listas de Inclusión/Exclusión (`not in`) y Fechas con Zona Horaria:** Uso de alternancia anclada `^(US|CA|MX)$` con `regex` / `not regex` y expresiones `${date-with-timezone:now:UTC:yyyy-MM-dd'T'HH:mm:ss'Z'}`.

---

## 5. Reglas de Esquemas W3C XSD 1.0 (`validate-xsd.mjs`) y Mapeos Gráficos `.mmap` (`build-mmap.mjs`)

1. **Prohibición de `<xsd:all>`:** El motor gráfico de Message Mapping de SAP CPI presenta limitaciones severas con `<xsd:all>`; todos los elementos hijos complejos deben modelarse con `<xsd:sequence>`.
2. **Prevención de *Namespace Prefix Conflict*:** Cuando el esquema define `targetNamespace`, exige declarar también el prefijo propio (`xmlns:tns="..."`) junto con `elementFormDefault="qualified"`.
3. **Compatibilidad `nillable="true"` + `minOccurs="0"` (SAP Note 2624922):** Advierte cuando un elemento declara `nillable="true"` sin `minOccurs="0"`, ya que el *JSON to XML Converter* de SAP CPI puede omitir etiquetas nulas en lugar de emitir `xsi:nil="true"`.
4. **Límite de Nodos:** Verifica que el esquema no supere los `20.000` nodos XML para evitar bloqueos de memoria en el editor de mapeos.
5. **Estructura `<xiObj>` y Contenedores Padre en `.mmap` (`build-mmap.mjs`):** Verifica que todo archivo `.mmap` declare `<xiObj xmlns="urn:sap-com:xi">`, vincule los esquemas origen y destino en `src/main/resources/xsd` (`SOURCE_IFR_MESS` y `TARGET_IFR_MESS`), declare `<tr:XiTrafo xmlns:tr="urn:sap-com:xi:mapping:xitrafo">` e instancie un `<brick type="Dst">` contenedor (`Constant`) para cada nodo padre intermedio en rutas destino anidadas (`/Root/Padre/Hijo`).

---

## 6. Reglas de Empaquetado OSGi (`build-cpi-package.mjs` y `clone-iflow-bundle.mjs`)

Para que un paquete iFlow + Script Collection sea importable sin errores en SAP Integration Suite (`Upload the artifact failed. The project must contain a valid manifest file`):
- **Estructura en Raíz del ZIP (`stripRootFolderPrefix`)**: `.project`, `metainfo.prop`, `META-INF/MANIFEST.MF` y `src/main/resources/...` deben residir directamente en la raíz del archivo `.zip`, sin ninguna carpeta contenedora intermedia, y ordenados con `.project` y `META-INF/MANIFEST.MF` al inicio del archivo.
- **Plegado a 72 Bytes UTF-8 (`wrapManifestLine72`)**: Las líneas de `META-INF/MANIFEST.MF` nunca deben superar los **72 bytes UTF-8**; las continuaciones deben dividirse con `\r\n ` (CRLF + espacio inicial) y finalizar con línea en blanco (`\r\n\r\n`).
- El `MANIFEST.MF` del **Script Collection** debe declarar `Provide-Capability: scriptcollection.<SC_ID>;version:Version="1.0.0"`.
- El `MANIFEST.MF` del **Integration Flow** debe declarar `Require-Capability: scriptcollection.<SC_ID>;filter:="(&(version>=1.0.0))"` (o `resolution:=optional;bundleType:String="ScriptCollection";source:String="reference"`) y `SAP-BundleType: IntegrationFlow`.
- En el archivo `.iflw`, todo paso de script que invoque una Script Collection debe incluir `<ifl:property><key>scriptBundleId</key><value><SC_ID></value></ifl:property>`.
- **Subida Individual**: Cada `.zip` (`<ScriptCollection>.zip` y `<Iflow>.zip`) debe importarse individualmente en SAP CPI, nunca subiendo un `.zip` contenedor que agrupe varios archivos `.zip`.

---

## 7. Reglas de Exportación de Clientes de Prueba API (Postman & OpenAPI)

Aplicadas por `export-api-client.mjs`:
1. **Handshake CSRF Automático (`pm.sendRequest` en `prerequest`)**: Toda petición POST protegida por CSRF debe incluir un script `prerequest` que solicite automáticamente `x-csrf-token: fetch` mediante GET a la URL del tenant y guarde el token en `cpi_csrf_token`, garantizando la ejecución autónoma tanto en Postman UI como en suites automatizadas Newman / CI/CD.
2. **Soporte de URL Base Configurable (`--base-url`)**: Configura la variable `CPI_TENANT_BASE_URL` en la colección Postman y los servidores en OpenAPI 3.0.3 a partir del host del tenant especificado por el usuario.
3. **Parámetros Externalizados en Endpoints (privacidad por defecto)**: Si el canal declara una dirección externalizada `{{param}}`, se conserva como variable `{{param}}` en Postman/OpenAPI. Los valores de `src/main/resources/parameters.prop` solo se leen con `--resolve-params` (opt-in explícito; `resolveParams: true` en MCP).
4. **Esquemas Duales XML y JSON en OpenAPI**: Infiere y publica ejemplos sintéticos tanto en `application/xml` como en `application/json` a partir de los contratos XSD empaquetados en el iFlow.


---

## 8. Reglas de Robustez y Contrato (LL-019 a LL-026)

| Código | Severidad | Regla | Descripción Técnica |
| :--- | :--- | :--- | :--- |
| `MCP-001` | `HIGH` | **Argumentos validados contra `inputSchema`** | Toda llamada `tools/call` comprueba `required` y los tipos declarados. Si falta un campo o el tipo es incorrecto, responde un error JSON-RPC `-32602` y no ejecuta la herramienta (nunca cae al demo). |
| `MCP-002` | `MEDIUM` | **Errores JSON-RPC 2.0** | JSON malformado → `-32700`; petición inválida o `null` → `-32600`; método, tool, resource o prompt desconocido → `-32601`/`-32602`. Los batches reciben un array de respuestas. `protocolVersion` se negocia contra `SUPPORTED_PROTOCOL_VERSIONS`. |
| `MCP-003` | `HIGH` | **Raíz fija del sandbox** | `setup-skills.mjs --mcp` escribe `env.CPI_MCP_ROOT` en `.mcp.json` para que el sandbox no dependa del cwd del cliente. La extracción vía MCP (`extractDir`) redacta los `.prop`. |
| `REGEX-001` | `HIGH` | **Dialecto Java** | Las regex se traducen de `java.util.regex` antes de evaluarlas (`(?i)` y demás flags inline, `a++`/`a*+`, `\Q..\E`, `\p{L}`, `\p{Alpha}`…). Lo que no tiene equivalente se reporta como error, sin evaluarlo mal. |
| `REGEX-002` | `HIGH` | **ReDoS por alternancia solapada** | `findOverlappingAlternation` marca grupos cuantificados cuyas alternativas se solapan (`^(a|aa)+$`, `(\d|\d\d)*`) sin necesidad de casos de prueba largos. |
| `CAMEL-001` | `HIGH` | **Camel Simple en CPI (Camel 3)** | Error: `${property.X}` (usa `${exchangeProperty.X}`) y `${In.Body}` (Simple distingue mayúsculas). Aviso: `${in.body}` (obsoleto, eliminado en Camel 4; usa `${body}`). |
| `DIFF-001` | `HIGH` | **Diff por contenido** | `diff-iflow-zip` compara entradas por hash, no por tamaño, y lista pasos añadidos/eliminados, parámetros eliminados y la versión del manifest en consola, JSON y PDF. |
| `XSD-001` | `CRITICAL` | **XSD bien formado y tipos resueltos** | Parser XML real: etiquetas desemparejadas, prefijos sin declarar, `type`/`base`/`ref` que no resuelven a un tipo XSD integrado o propio, declaraciones globales duplicadas y elementos hermanos con el mismo nombre y tipos distintos o anónimos (*Element Declarations Consistent*) son errores. |
| `XSD-002` | `HIGH` | **Nombres NCName en la inferencia** | `--infer` convierte claves JSON, `--root` y prefijos a NCName válidos (`toNCName`) y avisa de cada cambio. `--ns` se escapa. Entradas vacías, inexistentes, con BOM, raíz array o `{}` dan error con exit 1, nunca un XSD vacío. |
| `MMAP-001` | `MEDIUM` | **Mapeos y rutas del `.mmap`** | `--map` mal formado o flag desconocido → exit 2. `--source-xsd`/`--target-xsd` aceptan rutas Windows (`C:\…`). El simulador escapa una sola vez, resuelve XPath absolutas hijo a hijo y valida la salida contra `--target-xsd`. |
| `MOCK-001` | `HIGH` | **Mock suite estricta y reproducible** | XML validado con parser real. Las claves se correlacionan sin distinguir mayúsculas ni `_-.`. Con `--strict` los desajustes son errores. Sin `--timestamp` el ZIP es idéntico byte a byte. Si hay errores no se escribe nada. |
| `XSLT-001` | `CRITICAL` | **XSLT bien formado y prefijos declarados** | Parser XML real. La raíz debe ser `xsl:stylesheet`/`xsl:transform` con el namespace XSL y `version`. Los prefijos usados en elementos y en XPath deben estar declarados (se ignoran literales y ejes). |
| `XSLT-002` | `HIGH` | **Construcciones por motor (`--engine 1.0/2.0/3.0`)** | En 1.0: elementos 2.0/3.0, `as`, `#all`, funciones XPath 2.0, `if/then/else`, `for`, `some/every`, `instance of`, `xs:*()`, `*:name`, `to/except/intersect` (cada uno una vez y con línea). En 2.0: elementos solo 3.0. `json-to-xml()` y otras funciones 3.0 exigen 3.0. |
| `XSLT-003` | `HIGH` | **Variables y parámetros** | `$var` sin declarar (teniendo en cuenta `for`/`let`/`some`/`every`) y `xsl:param`/`xsl:variable` duplicados en el mismo ámbito son errores. `<xsl:param name="exchange"/>` debe ser de nivel superior. |
| `MESSAGE_GETMESSAGELOG` | `HIGH` | **`message.getMessageLog()` no existe** | La interfaz `Message` no tiene ese método: lanza `MissingMethodException` y, si un catch la silencia, los custom headers del MPL no se escriben nunca. Usa `messageLogFactory?.getMessageLog(message)` (LL-030). |
| `ODATA_SUCCESS_ONLY_200_201` | `MEDIUM` | **Éxito OData solo con 200/201** | Un script que da por buena la respuesta solo si contiene `HTTP/1.1 200/201` o `<statusCode>200/201</statusCode>`, sin contemplar 204 ni 2xx, trata como error un PATCH o DELETE correcto. Recoge todos los códigos y exige que todos sean 2xx (LL-035). |
| `ITAPIFACTORY_GETSERVICE` | `LOW` | **`ITApiFactory.getService()`** | Acceso antiguo a los servicios de la API de scripts. Usa `ITApiFactory.getApi(X.class, null)` para SecureStoreService, ValueMappingApi o PartnerDirectoryService (LL-041). |
| `SLEEP_IN_SCRIPT` | `MEDIUM` | **Espera fija en el script** | `Thread.sleep(...)` o `sleep(<n>)` en un paso Groovy. Retiene el hilo del worker y solo es una apuesta de tiempo; se sustituye por una ventana con retraso de seguridad y solape, y un Idempotent Process Call contra duplicados (LL-044). |
| `STRAY_COMMENT_CLOSE` | `CRITICAL` | **`*/` sin comentario abierto** | Una línea con solo `*/` fuera de un comentario de bloque (normalmente un cierre de cabecera duplicado). El script no compila y el paso falla con `MultipleCompilationErrorsException` (LL-039). |
| `DUPLICATE_LOCAL_VARIABLE` | `CRITICAL` | **Variable declarada dos veces** | Una variable local se declara otra vez en el mismo bloque o en uno que la contiene. El script no compila: `The current scope already contains a variable of the name x`. Suele ser un bloque pegado dos veces (LL-040). |
| `UNDECLARED_VARIABLE_READ` | `HIGH` | **Variable leída sin declarar** | Un nombre en minúscula se usa como valor y no está declarado como variable, parámetro, ni variable de bucle o `catch`. Compila, pero falla en ejecución con `MissingPropertyException: No such property`. Suele pasar cuando al pegar se sustituye la línea que la declaraba (LL-040). |
| `SCRIPT_NAME_MISMATCH` | `MEDIUM` | **El script se declara con otro nombre** | La cabecera (`Nombre.groovy - ...` en las primeras líneas) o el mensaje `CPI-ERR: Nombre failed` no coinciden con el nombre del archivo. Suele ser código pegado en el script equivocado de una Script Collection: se ejecuta en otro iFlow, sin sus propiedades, y el error apunta a otro archivo (LL-039). |
| `GROOVY-LIT-001` | `MEDIUM` | **Literales ignorados** | Las reglas estructurales de `validate-groovy` se evalúan sobre el código con los literales String enmascarados (`stripStringLiterals`), así que un patrón prohibido dentro de un texto no se marca. |
| `DOC-001` | `MEDIUM` | **Secciones con contenido** | `--validate-doc` exige las 8 secciones con contenido real: una sección vacía o con TBD, todo, pendiente o n/a es un error (exit 1). |
| `CLI-001` | `LOW` | **Contrato CLI uniforme** | `--help` → exit 0. Sin argumentos, o con flag desconocido o sin valor → exit 2 y uso en stderr. Entrada inválida → exit 1 con mensaje, nunca stack trace. Importar el módulo no imprime nada. |

## 9. Dependencias de Script Collections compartidas (`check-script-dependencies.mjs`, LL-037)

| Código | Severidad | Regla | Descripción Técnica |
| :--- | :--- | :--- | :--- |
| `DEP-MISSING` | `CRITICAL` | **Script que la collection no tiene** | Un paso Script con `scriptBundleId` igual al `Bundle-SymbolicName` de la collection apunta a un fichero que no está en `src/main/resources/script/`. El despliegue del iFlow falla. |
| `DEP-REMOVED` | `CRITICAL` | **Script quitado que se sigue usando** | Con `--baseline`: el script existía en la versión anterior, se ha quitado y algún iFlow lo sigue llamando. |
| `DEP-CHANGED` | `WARNING` | **Script cambiado** | Con `--baseline`: el contenido cambia (sin contar finales de línea ni espacios al final). Cada iFlow que lo usa debe probarse con la versión nueva. |
| `DEP-UNUSED` | `INFO` | **Script sin uso** | Ningún iFlow de los indicados lo llama. Antes de quitarlo, comprueba que no lo usa otro iFlow que no se haya pasado. |
| `DIFF-VARS` | `ADVISORY` | **Variables persistidas nuevas o renombradas** | `diff-iflow-zip.mjs` compara los nombres (y el ámbito global/local) de las variables persistidas entre dos versiones; si una desaparece y otra aparece, avisa de que es una variable nueva y su cursor empieza en el `Default`. |
| `NAME-001..006` | `HIGH`..`LOW` | **Reglas generales de nombre** | Nombre vacío, nombre por defecto de SAP (`script1.groovy`, `Content Modifier 1`…), espacios, caracteres no ASCII (palabras de otro idioma) y segmentos que no están en UpperCamelCase. |
| `NAME-010/020/030/040` | `MEDIUM` | **Patrón de paquete / iFlow / Script Collection / Value Mapping** | Paquete `<BU\|Global>_<Escenario>…`, iFlow `<BU\|Global>_<ObjetoDeNegocio>_[Emisor_to_Receptor]…`, `SC_<BU\|Global>_<Descripción>` y `VM_<BU\|Global>_<Objeto>`; `NAME-011` (LOW) pide la versión `vN`. El ID del paquete es el nombre sin guiones bajos y el del iFlow es igual al nombre. |
| `NAME-050..053` | `MEDIUM`/`LOW` | **Participantes** | `<Protocolo>_<SND\|RCV>_[Aplicación]_<Operación>`, protocolo en mayúsculas. |
| `NAME-070/071`, `NAME-090`, `NAME-100` | `MEDIUM` | **Mappings, Routers y esquemas** | `OM_/MM_/XSL_…`; el nombre de un Router es una pregunta que termina en `?`; esquema `<Sistema>_<Objeto>_<Función>_<vN>`. |
| `NAME-080/081`, `NAME-170` | `LOW`/`MEDIUM` | **Scripts** | `<Operación><ObjetoDeNegocio>` en UpperCamelCase que empieza por un verbo; `NAME-170` marca un script local en el iFlow (debe ir a una Script Collection del mismo paquete). |
| `NAME-110`, `NAME-120/121` | `LOW` | **Headers/properties y componentes** | Los propios van en UpperCamelCase (los estándar conservan su notación); un paso empieza por un verbo y es corto. |
| `NAME-130..131`, `NAME-140` | `MEDIUM`/`LOW` | **Seguridad y JDBC** | `<BU\|Global>_<Sistema>_<TipoDeMaterial>` y `<TipoDeBD>_<Objeto>`. |
| `NAME-150..152`, `NAME-160` | `MEDIUM`/`LOW` | **Variables y coherencia del ID** | `<GV\|LV>_<NombreDelIflow sin _>_<Propósito>`; `NAME-160` avisa de que `Bundle-SymbolicName` y `Bundle-Name` no coinciden. |
