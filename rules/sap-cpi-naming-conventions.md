# Regla de Nomenclatura — SAP CPI (Naming Conventions)

Esta regla aplica **siempre** que el agente **cree, renombre o proponga** el nombre de un artefacto de SAP Integration Suite, tanto si lo genera una skill (`sap-cpi-architect`, `sap-cpi-groovy-generator`, `sap-cpi-xslt-studio`, `sap-cpi-xsd-studio`) como si el usuario lo pide.

1. **Patrones**: sigue `skills/sap-cpi-naming-conventions/references/naming-conventions.md` (paquete, iFlow, Script Collection, participante, canal, mapping, Value Mapping, script, router, esquema, header/property, componente, artefacto de seguridad, JDBC y variable). Todo en inglés correcto y UpperCamelCase; sin nombres por defecto.
2. **No inventes la unidad de negocio**: pregunta por ella o usa `Global` si el usuario lo indica.
3. **Valida por código** antes de entregar: `node skills/sap-cpi-naming-conventions/scripts/check-naming.mjs --kind <tipo> --name "<nombre>"` (o MCP `cpi_check_naming`). Para un paquete existente, pasa el `.zip` o `.iflw` y resume los hallazgos por regla.
4. **No renombres nada que ya corre en un tenant** sin un plan: los ID son inmutables, una variable persistida renombrada empieza de cero (fija su `Default` en el cursor actual y borra la antigua) y el transporte puede romperse. Propón el cambio para la siguiente versión.
5. **Privacidad**: el comprobador solo lee nombres; nunca valores de `.prop`, alias ni secretos.
