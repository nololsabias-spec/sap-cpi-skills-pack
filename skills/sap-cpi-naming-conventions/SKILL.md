---
name: sap-cpi-naming-conventions
description: >-
  Use this skill when the user wants to name, rename, review or audit SAP Cloud Integration
  (Integration Suite) artifacts against the team naming conventions: integration packages, iFlows,
  script collections, participants, channels, mappings, value mappings, scripts, routers, schemas,
  headers and properties, step names, security artifacts, JDBC data sources and local/global variables.
---

# SAP CPI Naming Conventions

Applies the team's *Cloud Integration Naming Conventions* (UpperCamelCase, English, no default names)
and checks names by code. Full table: [naming-conventions.md](./references/naming-conventions.md).

## When to use

- **Before creating** an artifact (iFlow, package, script, mapping, variable…): propose the name from the
  pattern and run `check-naming.mjs --kind ... --name ...`.
- **While generating** a package or a script with the other skills (`sap-cpi-architect`,
  `sap-cpi-groovy-generator`, `sap-cpi-xslt-studio`, `sap-cpi-xsd-studio`): apply the pattern to every name
  they produce (iFlow, Script Collection, scripts, step names, participants, variables, headers, properties).
- **When reviewing** a bundle: run the checker on the `.zip`/`.iflw` and report the findings by rule.

## Workflow

1. Ask for what is missing to fill the pattern (business unit or `Global`, business object or scenario,
   sender/receiver, version). Do not invent the business unit.
2. Build the name from the pattern in `references/naming-conventions.md` (UpperCamelCase segments joined by `_`).
3. Validate:
   ```bash
   node skills/sap-cpi-naming-conventions/scripts/check-naming.mjs --kind iflow --name "Global_Prices_PerClient_v1"
   node skills/sap-cpi-naming-conventions/scripts/check-naming.mjs --kind variable --name "LV_GlobalOrdersERPtoQueuev1_LastRunTime" --iflow "Global_Orders_ERP_to_Queue_v1"
   node skills/sap-cpi-naming-conventions/scripts/check-naming.mjs ./MyIflow.zip          # audits the names inside a bundle
   ```
4. Kinds: `package`, `iflow`, `script-collection`, `participant`, `channel`, `mapping`, `value-mapping`,
   `script`, `router`, `schema`, `header`, `property`, `component`, `security`, `jdbc`, `variable`.
5. MCP: `cpi_check_naming` (`kind` + `name`, or `filePath` for a bundle).

## Where it is applied automatically

- `inspect-iflow-zip.mjs` prints a naming summary (`5k`, advisory, no score impact).
- `diff-iflow-zip.mjs` lists new/removed persisted variables and warns when a rename or a global/local change restarts the cursor.
- `build-cpi-package.mjs` adds non-blocking `[Naming: …]` warnings for the iFlow, Script Collection and scripts it generates.

## Rules that need judgement (not only a pattern)

- **IDs**: a package ID is the name without underscores; an iFlow ID equals its name; a Value Mapping ID
  cannot be changed afterwards, so choose it with the package prefix and a broad purpose.
- **Variables**: `<GV|LV>_<IflowName>_<Purpose>`, the iFlow name without `_`. Renaming a persisted variable
  starts a new one: set its `Default` to the current cursor and delete the old variable (LL-044).
- **Scripts**: no local scripts; put them in a script collection in the same package.
- **Headers and properties**: custom ones in UpperCamelCase; keep the notation of standard headers.
- **Components**: start with a verb and say what the step does without opening it.
- Names that already exist in a running tenant: do not rename without a migration plan (IDs are immutable,
  variables restart, transports break). Report them as findings and propose the change for the next version.

## Privacy

In bundle mode only names are read (artifact, step, file, header, property and variable names). Never read or
print values of `parameters.prop`, aliases or secrets, and keep the usual sanitize rule for real exports.

## Output

Give the proposed name, the result of the checker and, if it fails, the corrected name with the rule IDs.
