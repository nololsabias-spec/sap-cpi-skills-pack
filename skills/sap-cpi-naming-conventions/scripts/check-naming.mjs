#!/usr/bin/env node
/**
 * SAP CPI Naming Conventions checker (zero dependencies).
 *
 * Validates names of Integration Suite artifacts against the team's "Cloud Integration Naming
 * Conventions": packages, integration flows, script collections, participants, channels, mappings,
 * value mappings, scripts, routers, schemas, headers/properties, components, security artifacts,
 * JDBC data sources and variables.
 *
 * Usage:
 *   node check-naming.mjs --kind <kind> --name "<name>" [--iflow "<IflowName>"] [--json]
 *   node check-naming.mjs <bundle.zip|file.iflw> [--json]      (audits the names found in the bundle)
 *   node check-naming.mjs --demo [--json]
 *
 * Kinds: package, iflow, script-collection, participant, channel, mapping, value-mapping, script,
 *        router, schema, header, property, component, security, jdbc, variable.
 *
 * Privacy: in bundle mode only artifact names, step names, Content Modifier names and file names are read.
 * Values of parameters.prop, aliases and secrets are never read or printed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isMainModule } from '../../../shared/cli-utils.mjs';
import { readZipEntries } from '../../../shared/zip-utils.mjs';
import { parseXmlLite, walkXml, unescapeXml } from '../../../shared/xml-lite.mjs';

export const KINDS = [
  'package', 'iflow', 'script-collection', 'participant', 'channel', 'mapping', 'value-mapping',
  'script', 'router', 'schema', 'header', 'property', 'component', 'security', 'jdbc', 'variable'
];

// Names SAP creates by default; the convention forbids keeping them.
const DEFAULT_NAME_RE = /^(?:script\d*|groovyscript\d*|content\s*modifier\s*\d*|request\s*reply\s*\d*|send\s*\d*|router\s*\d*|gateway\s*\d*|mapping\s*\d*|splitter\s*\d*|gather\s*\d*|end\s*message\s*\d*|integration\s*process|call\s*\d*|local\s*call\s*\d*|new\s*\w*\s*\d+|untitled\s*\d*)(?:\.groovy|\.xsl|\.xslt|\.xsd|\.mmap)?$/i;
// Verbs a component name is expected to start with ("Gather Payload Info"). Advisory, not exhaustive.
const VERBS = new Set(('set get check build prepare split gather send call write read map convert create delete log handle resolve ' +
  'enqueue dequeue query join merge validate transform filter route fetch load store save update remove add init initialize ' +
  'extract parse format generate publish consume notify raise throw catch retry wait ignore skip mark clear reset lookup find ' +
  'select enrich encode decode encrypt decrypt sign verify compress decompress calculate compute count sort group aggregate ' +
  'replace apply start end stop process receive reply request post put patch fetch download upload attach detach classify ' +
  'rethrow acquire release lock unlock idempotent register unregister collect compose define expand flatten cache evaluate').split(' '));
const PROTOCOLS = new Set(['SOAP', 'HTTP', 'HTTPS', 'SFTP', 'FTP', 'JDBC', 'JMS', 'AMQP', 'MAIL', 'ODATA', 'REST', 'IDOC', 'RFC', 'XI',
  'PROCESSDIRECT', 'AS2', 'AS4', 'KAFKA', 'MAIL', 'SUCCESSFACTORS', 'SERVICENOW', 'TWITTER', 'FACEBOOK']);
const DB_TYPES = new Set(['AS400', 'HDB', 'ORACLE', 'POSTGRES', 'MSSQL', 'MYSQL', 'DB2']);
const MAPPING_TYPES = new Set(['OM', 'MM', 'XSL']);
const SECURITY_TYPES = new Set(['UserCredentials', 'SuccessFactors', 'OpenConnectors', 'OAuth', 'SecureParameter']);
const STANDARD_HEADER_RE = /^(?:Camel[A-Z]\w*|SAP_\w+|SAP[A-Z]\w*|JMS\w+|Content-\w+(?:-\w+)*|Accept(?:-\w+)*|Authorization|Cookie|Set-Cookie|Host|User-Agent|X-[\w-]+|If-[\w-]+|Cache-Control|Location|Origin|Referer|Transfer-Encoding|Connection|Date|ETag|Expires|Pragma|Vary|Allow|Link)$/;

const UPPER_CAMEL = /^[A-Z][A-Za-z0-9]*$/;
const VERSION = /^v\d+$/;

const finding = (id, severity, message, suggestion = '') => ({ id, severity, message, suggestion });
const segs = (s) => String(s).split('_');
const isUpperCamel = (s) => UPPER_CAMEL.test(s) && /[a-z0-9]/.test(s) && !/^[A-Z]+$/.test(s.replace(/\d/g, '')) || /^[A-Z][A-Z0-9]{1,5}$/.test(s);
const toUpperCamel = (s) => String(s).split(/[\s_\-.]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');

function generalChecks(name, { allowSpaces = false, allowUnderscore = true } = {}) {
  const f = [];
  if (!name || !String(name).trim()) return [finding('NAME-001', 'HIGH', 'El nombre está vacío.')];
  if (DEFAULT_NAME_RE.test(String(name).trim())) {
    f.push(finding('NAME-002', 'MEDIUM', `"${name}" parece un nombre por defecto de SAP.`, 'Pon un nombre con significado (la convención prohíbe los nombres por defecto, también en pruebas).'));
  }
  if (!allowSpaces && /\s/.test(name)) {
    f.push(finding('NAME-003', 'MEDIUM', `"${name}" contiene espacios.`, 'Usa UpperCamelCase y "_" solo para separar las partes.'));
  }
  if (!allowUnderscore && name.includes('_')) {
    f.push(finding('NAME-003', 'LOW', `"${name}" contiene guiones bajos.`, 'Usa UpperCamelCase.'));
  }
  if (/[^\x20-\x7E]/.test(name)) {
    f.push(finding('NAME-004', 'MEDIUM', `"${name}" contiene caracteres no ASCII o palabras de otro idioma.`, 'Escribe el nombre en inglés correcto, sin acentos.'));
  }
  return f;
}

function checkParts(parts, label) {
  const f = [];
  parts.forEach((p, i) => {
    if (!p) f.push(finding('NAME-005', 'MEDIUM', `${label}: hay un segmento vacío (guiones bajos seguidos o al principio o final).`));
    else if (!(VERSION.test(p) || p === 'to' || isUpperCamel(p))) {
      f.push(finding('NAME-006', 'LOW', `${label}: el segmento "${p}" no está en UpperCamelCase.`, `Prueba con "${toUpperCamel(p)}".`));
    }
  });
  return f;
}

export function checkName(kind, rawName, { iflowName = '' } = {}) {
  const name = String(rawName ?? '').trim();
  let findings = [];
  const note = {};

  switch (kind) {
    case 'package': {
      findings = generalChecks(name);
      const p = segs(name);
      findings.push(...checkParts(p, 'Package'));
      if (p.length < 2) findings.push(finding('NAME-010', 'MEDIUM', 'Un paquete es <BusinessUnit|Global>_<IntegrationScenario>_[Sistemas]_[Información]_[vN].', 'Añade al menos la unidad de negocio (o Global) y el escenario.'));
      if (!VERSION.test(p[p.length - 1])) findings.push(finding('NAME-011', 'LOW', 'Falta la versión mayor (vN); se recomienda añadirla siempre que sea posible.', `${name}_v1`));
      note.id = name.replace(/_/g, '');
      note.idRule = 'El ID del paquete es el nombre sin guiones bajos.';
      break;
    }
    case 'iflow': {
      findings = generalChecks(name);
      const p = segs(name);
      findings.push(...checkParts(p, 'iFlow'));
      if (p.length < 2) findings.push(finding('NAME-020', 'MEDIUM', 'Un iFlow es <BusinessUnit|Global>_<BusinessObject>_[Emisor_to_Receptor]_[Información]_[endpoint]_[vN].', 'Añade la unidad de negocio (o Global) y el objeto de negocio.'));
      if (!VERSION.test(p[p.length - 1])) findings.push(finding('NAME-011', 'LOW', 'Falta la versión mayor (vN); se recomienda añadirla siempre que sea posible.', `${name}_v1`));
      const toIdx = p.indexOf('to');
      if (toIdx !== -1 && (toIdx === 0 || toIdx === p.length - 1 || toIdx === p.length - 2 && VERSION.test(p[p.length - 1]))) {
        findings.push(finding('NAME-021', 'LOW', 'Emisor_to_Receptor: "to" debe ir entre el nombre del emisor y el del receptor.'));
      }
      note.id = name;
      note.idRule = 'El ID del iFlow es igual al nombre.';
      break;
    }
    case 'script-collection': {
      findings = generalChecks(name);
      const p = segs(name);
      if (p[0] !== 'SC') findings.push(finding('NAME-030', 'MEDIUM', 'Una Script Collection empieza por "SC_": SC_<BusinessUnit|Global>_<Description>_[vN].', `SC_${name}`));
      findings.push(...checkParts(p.slice(p[0] === 'SC' ? 1 : 0), 'Script Collection'));
      if (p.length < 3) findings.push(finding('NAME-031', 'MEDIUM', 'Faltan partes: SC_<BusinessUnit|Global>_<Description>.'));
      if (!VERSION.test(p[p.length - 1])) findings.push(finding('NAME-011', 'LOW', 'Falta la versión mayor (vN).', `${name}_v1`));
      break;
    }
    case 'value-mapping': {
      findings = generalChecks(name);
      const p = segs(name);
      if (p[0] !== 'VM') findings.push(finding('NAME-040', 'MEDIUM', 'Un Value Mapping empieza por "VM_": VM_<BusinessUnit|Global>_<Object>_[Información].', `VM_${name}`));
      if (p.length < 3) findings.push(finding('NAME-041', 'MEDIUM', 'Faltan partes: VM_<BusinessUnit|Global>_<Object>.'));
      findings.push(...checkParts(p.slice(p[0] === 'VM' ? 1 : 0), 'Value Mapping'));
      note.idRule = 'El ID de un Value Mapping no se puede cambiar después: elígelo con el prefijo del paquete y un propósito amplio.';
      break;
    }
    case 'participant': {
      findings = generalChecks(name);
      const p = segs(name);
      if (p.length < 3) findings.push(finding('NAME-050', 'MEDIUM', 'Un participante es <Protocolo>_<SND|RCV>_[Aplicación]_<Operación>, p. ej. HTTPS_SND_GetPrices.'));
      if (p[0] && p[0] !== p[0].toUpperCase()) findings.push(finding('NAME-051', 'LOW', `El protocolo "${p[0]}" va en mayúsculas.`, p[0].toUpperCase()));
      if (p[1] && !['SND', 'RCV'].includes(p[1])) findings.push(finding('NAME-052', 'MEDIUM', 'La dirección es SND (emisor) o RCV (receptor).', `${p[0]}_${/snd|send|sender/i.test(p[1]) ? 'SND' : 'RCV'}_…`));
      const op = p[p.length - 1];
      if (p.length >= 3 && op && !isUpperCamel(op)) findings.push(finding('NAME-053', 'LOW', `La operación "${op}" va en UpperCamelCase (objeto + operación), p. ej. PurchaseOrderCreation.`));
      break;
    }
    case 'channel': {
      findings = generalChecks(name);
      if (/\s|_/.test(name)) findings.push(finding('NAME-060', 'LOW', 'Un canal conserva el nombre del protocolo por defecto (HTTPS, ProcessDirect…), sin sufijos.'));
      break;
    }
    case 'mapping': {
      findings = generalChecks(name);
      const p = segs(name);
      if (!MAPPING_TYPES.has(p[0])) findings.push(finding('NAME-070', 'MEDIUM', 'Un mapping empieza por OM_, MM_ o XSL_ (OM solo si viene de SAP Process Orchestration).', `MM_${name}`));
      if (p.length < 2) findings.push(finding('NAME-071', 'MEDIUM', 'Formato: <Tipo>_<Origen>_to_<Destino> o <Tipo>_<Mensaje>_<Transformación>.'));
      findings.push(...checkParts(p.slice(MAPPING_TYPES.has(p[0]) ? 1 : 0), 'Mapping'));
      break;
    }
    case 'script': {
      const base = name.replace(/\.(groovy|js)$/i, '');
      findings = generalChecks(base, { allowUnderscore: false });
      if (!UPPER_CAMEL.test(base)) findings.push(finding('NAME-080', 'LOW', 'Un script es <Operación><ObjetoDeNegocio> en UpperCamelCase, p. ej. GetQueryParamsPrices.', toUpperCamel(base)));
      else {
        const first = (base.match(/^[A-Z][a-z0-9]*/) || [''])[0].toLowerCase();
        if (!VERBS.has(first)) findings.push(finding('NAME-081', 'LOW', `El script "${base}" no empieza por un verbo reconocido (Set, Get, Check, Build…).`, 'Empieza por la operación o por un nombre que describa la función.'));
      }
      break;
    }
    case 'router': {
      findings = generalChecks(name, { allowSpaces: true });
      if (!name.endsWith('?')) findings.push(finding('NAME-090', 'MEDIUM', 'El nombre de un Router es siempre una pregunta que termina en "?", p. ej. "Schema Valid?".', `${name}?`));
      break;
    }
    case 'schema': {
      const base = name.replace(/\.(xsd|wsdl)$/i, '');
      findings = generalChecks(base);
      const p = segs(base);
      if (p.length < 3) findings.push(finding('NAME-100', 'MEDIUM', 'Formato: <Sistema>_<ObjetoDeNegocio>_<Función>_<versión>, p. ej. Rest_Prices_Response_v1.'));
      findings.push(...checkParts(p, 'Schema'));
      if (!VERSION.test(p[p.length - 1])) findings.push(finding('NAME-011', 'LOW', 'Falta la versión del esquema (vN).', `${base}_v1`));
      break;
    }
    case 'header':
    case 'property': {
      if (kind === 'header' && STANDARD_HEADER_RE.test(name)) { note.standard = true; break; }
      findings = generalChecks(name);
      if (!/^[A-Z][A-Za-z0-9]*$/.test(name)) {
        findings.push(finding('NAME-110', 'LOW', `Un ${kind === 'header' ? 'header' : 'property'} propio va en UpperCamelCase (p. ej. ElementCounter); "${name}" no lo cumple.`, toUpperCamel(name.replace(/([a-z0-9])([A-Z])/g, '$1 $2'))));
      }
      break;
    }
    case 'component': {
      findings = generalChecks(name, { allowSpaces: true });
      const words = name.split(/\s+/).filter(Boolean);
      if (words.length > 6) findings.push(finding('NAME-120', 'LOW', 'El nombre de un componente es corto (verbo + objeto); este tiene más de 6 palabras.'));
      if (words.length && !VERBS.has(words[0].toLowerCase().replace(/[^a-z]/g, ''))) {
        findings.push(finding('NAME-121', 'LOW', `"${name}" no empieza por un verbo reconocido (Gather Payload Info, Set Order Headers…).`, 'Empieza por un verbo que diga qué hace el paso.'));
      }
      break;
    }
    case 'security': {
      findings = generalChecks(name);
      const p = segs(name);
      if (p.length < 3) findings.push(finding('NAME-130', 'MEDIUM', 'Formato: <BusinessUnit|Global>_<SystemIdentifier>_<TypeOfMaterial>, p. ej. Global_CAPDeliveryNotes_OAuth.'));
      else if (!SECURITY_TYPES.has(p[p.length - 1])) findings.push(finding('NAME-131', 'LOW', `El tipo de material "${p[p.length - 1]}" no es uno de ${[...SECURITY_TYPES].join(', ')}.`));
      findings.push(...checkParts(p, 'Security artifact'));
      break;
    }
    case 'jdbc': {
      findings = generalChecks(name);
      const p = segs(name);
      if (p.length < 2 || !DB_TYPES.has(p[0])) findings.push(finding('NAME-140', 'MEDIUM', 'Formato: <TipoDeBD>_<ObjetoDeNegocio> (AS400, HDB…), p. ej. HDB_Stocks.'));
      break;
    }
    case 'variable': {
      findings = generalChecks(name, { allowSpaces: false });
      const m = /^(GV|LV)_([^_]+)_([^_]+)$/.exec(name);
      if (!m) {
        findings.push(finding('NAME-150', 'MEDIUM', 'Formato: <GV|LV>_<NombreDelIflow>_<Propósito>, p. ej. LV_GlobalProductsCDCChangesProducerv1_LastChangeRead.',
          'Usa GV (global) o LV (local), el nombre del iFlow sin guiones bajos y el propósito en UpperCamelCase.'));
      } else {
        if (!isUpperCamel(m[3])) findings.push(finding('NAME-151', 'LOW', `El propósito "${m[3]}" va en UpperCamelCase.`));
        if (iflowName) {
          const expected = iflowName.replace(/_/g, '');
          if (m[2] !== expected) {
            const caseOnly = m[2].toLowerCase() === expected.toLowerCase();
            findings.push(finding('NAME-152', caseOnly ? 'LOW' : 'MEDIUM',
              `El nombre del iFlow en la variable es "${m[2]}" y el del iFlow sin guiones bajos es "${expected}"${caseOnly ? ' (solo cambian las mayúsculas)' : ''}.`,
              `${m[1]}_${expected}_${m[3]}`));
          }
        }
        note.scope = m[1] === 'GV' ? 'global' : 'local';
      }
      break;
    }
    default:
      throw new Error(`Tipo no soportado "${kind}". Tipos: ${KINDS.join(', ')}`);
  }

  const worst = findings.some((x) => x.severity === 'HIGH') ? 'HIGH' : findings.some((x) => x.severity === 'MEDIUM') ? 'MEDIUM' : findings.length ? 'LOW' : 'OK';
  return { kind, name, valid: findings.length === 0, worst, findings, ...note };
}

// ---------------------------------------------------------------------------------------------
// Bundle mode
// ---------------------------------------------------------------------------------------------
const decodeRows = (value) => {
  const rows = [];
  const xml = unescapeXml(String(value || ''));
  for (const r of xml.matchAll(/<row>(.*?)<\/row>/gs)) {
    const cells = [...r[1].matchAll(/<cell(?:\s+id='([^']*)')?>(.*?)<\/cell>/gs)].map((c) => ({ id: c[1] || '', text: c[2] }));
    rows.push(cells);
  }
  return rows;
};

export function collectBundleNames(entries) {
  const out = { manifest: {}, iflows: [], participants: [], channels: [], components: [], routers: [], scripts: [], mappings: [], schemas: [], localScripts: [], headers: [], properties: [], variables: [], processes: [] };
  for (const e of entries) {
    const p = e.path || e.name;
    if (/(^|\/)META-INF\/MANIFEST\.MF$/i.test(p)) {
      const unfolded = e.text.replace(/\r?\n /g, '');
      for (const k of ['Bundle-Name', 'Bundle-SymbolicName', 'SAP-BundleType']) {
        const m = new RegExp(`^${k}:\\s*(.*)$`, 'mi').exec(unfolded);
        if (m) out.manifest[k] = m[1].trim();
      }
    } else if (/\.groovy$/i.test(p)) {
      const base = path.posix.basename(p);
      out.scripts.push({ file: base, path: p });
      const text = e.text || '';
      for (const m of text.matchAll(/\.setHeader\(\s*['"]([^'"$]+)['"]/g)) out.headers.push({ name: m[1], source: base });
      for (const m of text.matchAll(/\.setProperty\(\s*['"]([^'"$]+)['"]/g)) out.properties.push({ name: m[1], source: base });
    } else if (/\.(xsl|xslt)$/i.test(p)) out.mappings.push({ file: path.posix.basename(p) });
    else if (/\.mmap$/i.test(p)) out.mappings.push({ file: path.posix.basename(p) });
    else if (/\.(xsd|wsdl)$/i.test(p)) out.schemas.push({ file: path.posix.basename(p) });
    else if (/\.iflw$/i.test(p)) {
      out.iflows.push(p);
      const parsed = parseXmlLite(e.text);
      if (!parsed.ok) continue;
      walkXml(parsed.root, (n) => {
        const kindOf = n.local;
        const props = {};
        for (const c of n.children) {
          if (c.local === 'extensionElements') {
            for (const pr of c.children) {
              if (pr.local === 'property') {
                const k = pr.children.find((x) => x.local === 'key')?.text;
                const v = pr.children.find((x) => x.local === 'value')?.text;
                if (k) props[k] = v;
              }
            }
          }
        }
        if (kindOf === 'participant') {
          const t = n.attrs['ifl:type'] || '';
          if (/Endpoint(Sender|Recevier|Receiver)/.test(t)) out.participants.push({ name: n.attrs.name || '', type: t });
          else if (t === 'IntegrationProcess') out.processes.push({ name: n.attrs.name || '' });
        } else if (kindOf === 'messageFlow') out.channels.push({ name: n.attrs.name || '', component: props.ComponentType || '' });
        else if (kindOf === 'exclusiveGateway') out.routers.push({ name: n.attrs.name || '' });
        else if (kindOf === 'callActivity' || kindOf === 'serviceTask') {
          const activity = props.activityType || '';
          out.components.push({ name: n.attrs.name || '', activity });
          if (activity === 'Script' || /GroovyScript|JavaScript/.test(props.cmdVariantUri || '')) {
            if (props.script) out.scripts.push({ file: props.script, path: `${n.attrs.name || 'step'} (script referenciado)` });
            if (!props.scriptBundleId) out.localScripts.push({ step: n.attrs.name || '', script: props.script || '' });
          }
          for (const [key, list] of [['headerTable', out.headers], ['propertyTable', out.properties]]) {
            if (props[key]) {
              for (const row of decodeRows(props[key])) {
                const action = row.find((c) => c.id === 'Action')?.text || row[0]?.text;
                const nameCell = row.find((c) => c.id === 'Name') || row[1];
                const typeCell = row.find((c) => c.id === 'Type');
                const type = typeCell?.text || '';
                if (nameCell && nameCell.text && /persisted variables/.test(type)) {
                  out.variables.push({ name: nameCell.text, scope: /global/.test(type) ? 'GV' : 'LV', source: n.attrs.name || '' });
                }
                if (nameCell && nameCell.text && !/\{\{|\$\{|^Global_|^LV_|^GV_/.test(nameCell.text) && action !== 'Delete') list.push({ name: nameCell.text, source: n.attrs.name || '' });
              }
            }
          }
        }
      });
    }
  }
  return out;
}

export function checkBundle(entries) {
  const c = collectBundleNames(entries);
  const results = [];
  const add = (kind, name, ctx = {}, extra = {}) => {
    const r = checkName(kind, name, ctx);
    if (!r.valid) results.push({ ...r, ...extra });
    return r;
  };
  const bundleName = c.manifest['Bundle-SymbolicName'] || c.manifest['Bundle-Name'] || '';
  const type = c.manifest['SAP-BundleType'] || '';
  if (bundleName) add(type === 'ScriptCollection' ? 'script-collection' : 'iflow', c.manifest['Bundle-Name'] || bundleName, {}, { where: 'MANIFEST.MF Bundle-Name' });
  if (c.manifest['Bundle-Name'] && c.manifest['Bundle-SymbolicName'] && c.manifest['Bundle-Name'] !== c.manifest['Bundle-SymbolicName']) {
    results.push({ kind: type === 'ScriptCollection' ? 'script-collection' : 'iflow', name: c.manifest['Bundle-SymbolicName'], valid: false, worst: 'LOW',
      findings: [finding('NAME-160', 'LOW', 'El ID (Bundle-SymbolicName) no coincide con el nombre (Bundle-Name); para un iFlow el ID es igual al nombre.')], where: 'MANIFEST.MF' });
  }
  const seen = new Set();
  const once = (kind, arr, getName, extraCtx = () => ({}), where) => {
    for (const it of arr) {
      const n = getName(it);
      const key = `${kind}|${n}`;
      if (!n || seen.has(key)) continue;
      seen.add(key);
      add(kind, n, extraCtx(it), { where: where(it) });
    }
  };
  once('participant', c.participants, (x) => x.name, () => ({}), () => 'Participante');
  once('channel', c.channels, (x) => x.name, () => ({}), () => 'Canal');
  once('router', c.routers, (x) => x.name, () => ({}), () => 'Router');
  once('component', c.components.filter((x) => x.name && !/^(Start|End|StartEvent|EndEvent)/i.test(x.name)), (x) => x.name, () => ({}), () => 'Componente');
  once('script', c.scripts, (x) => x.file, () => ({}), (x) => `Script ${x.path}`);
  once('mapping', c.mappings, (x) => x.file.replace(/\.(xsl|xslt|mmap)$/i, ''), () => ({}), () => 'Mapping');
  once('schema', c.schemas, (x) => x.file, () => ({}), () => 'Esquema');
  once('header', c.headers, (x) => x.name, () => ({}), (x) => `Header en ${x.source}`);
  once('property', c.properties, (x) => x.name, () => ({}), (x) => `Property en ${x.source}`);
  once('variable', c.variables, (x) => x.name, () => ({ iflowName: bundleName }), (x) => `Variable en ${x.source}`);
  for (const s of c.localScripts) {
    results.push({ kind: 'script', name: s.script || s.step, valid: false, worst: 'MEDIUM',
      findings: [finding('NAME-170', 'MEDIUM', 'Hay un script local en el iFlow; la convención dice no usarlos y llevarlos a una Script Collection del mismo paquete.')], where: `Paso ${s.step}` });
  }
  const order = { HIGH: 0, MEDIUM: 1, LOW: 2, OK: 3 };
  results.sort((a, b) => order[a.worst] - order[b.worst]);
  const flat = results.flatMap((r) => r.findings.map((f) => ({ ...f, kind: r.kind, name: r.name, where: r.where })));
  return {
    bundle: bundleName,
    bundleType: type,
    counts: { participants: c.participants.length, channels: c.channels.length, components: c.components.length, scripts: c.scripts.length, headers: c.headers.length, properties: c.properties.length, variables: c.variables.length },
    results,
    total: flat.length,
    high: flat.filter((f) => f.severity === 'HIGH').length,
    medium: flat.filter((f) => f.severity === 'MEDIUM').length,
    low: flat.filter((f) => f.severity === 'LOW').length
  };
}

// ---------------------------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------------------------
const DEMO_CASES = [
  ['package', 'Global_ProductsCDC_v1'], ['iflow', 'Global_Prices_PerClient_v1'], ['iflow', 'Global_Orders_ERP_to_Queue_v1'],
  ['script-collection', 'SC_Global_ErrorHandling_v1'], ['participant', 'HTTPS_SND_GetPrices'], ['mapping', 'MM_JDBCPricesXML_to_RESTPricesJson'],
  ['value-mapping', 'VM_Global_CurrencyConversions'], ['script', 'GetQueryParamsPrices.groovy'], ['router', 'Schema Valid?'],
  ['schema', 'Rest_Prices_Response_v1'], ['header', 'Content-Type'], ['property', 'ElementCounter'], ['component', 'Gather Payload Info'],
  ['security', 'Global_CAPDeliveryNotes_OAuth'], ['jdbc', 'HDB_Stocks'], ['variable', 'LV_GlobalProductsCDCChangesProducerv1_LastChangeRead'],
  ['iflow', 'prices flow'], ['script', 'script1.groovy'], ['router', 'Schema Valid'], ['property', 'last_sys_id'], ['participant', 'ERPSYSTEM'],
  ['variable', 'Global_ERP_Last_RunId'], ['component', 'Idle']
];

function printResult(r) {
  const mark = r.valid ? 'OK  ' : r.worst === 'LOW' ? 'LOW ' : r.worst === 'MEDIUM' ? 'WARN' : 'FAIL';
  console.log(`[${mark}] ${r.kind}: ${r.name}${r.where ? `   (${r.where})` : ''}`);
  for (const f of r.findings) console.log(`       - ${f.id} ${f.message}${f.suggestion ? `\n         → ${f.suggestion}` : ''}`);
  if (r.id) console.log(`       ID: ${r.id}  (${r.idRule})`);
}

const isMain = isMainModule(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const val = (flag) => { const i = args.indexOf(flag); return i === -1 ? '' : args[i + 1]; };
  try {
    if (args.includes('--demo')) {
      const results = DEMO_CASES.map(([k, n]) => checkName(k, n, k === 'variable' ? { iflowName: 'Global_ProductsCDCChangesProducer_v1' } : {}));
      if (json) console.log(JSON.stringify({ results, valid: results.filter((r) => r.valid).length, invalid: results.filter((r) => !r.valid).length }, null, 2));
      else { console.log('=== SAP CPI NAMING CONVENTIONS CHECKER (DEMO) ==='); results.forEach(printResult); }
    } else if (val('--kind')) {
      const r = checkName(val('--kind'), val('--name'), { iflowName: val('--iflow') || '' });
      if (json) console.log(JSON.stringify(r, null, 2)); else printResult(r);
      process.exitCode = r.worst === 'HIGH' || r.worst === 'MEDIUM' ? 1 : 0;
    } else {
      const file = args.find((a) => !a.startsWith('--'));
      if (!file) {
        console.log('Uso:\n  node check-naming.mjs --kind <tipo> --name "<nombre>" [--iflow "<NombreIflow>"] [--json]\n  node check-naming.mjs <bundle.zip|file.iflw> [--json]\n  node check-naming.mjs --demo [--json]\nTipos: ' + KINDS.join(', '));
        process.exit(1);
      }
      const entries = /\.iflw$/i.test(file)
        ? [{ path: path.basename(file), name: path.basename(file), text: fs.readFileSync(file, 'utf8') }]
        : readZipEntries(file);
      const report = checkBundle(entries);
      if (json) console.log(JSON.stringify(report, null, 2));
      else {
        console.log(`=== NAMING CONVENTIONS — ${report.bundle || path.basename(file)} ===`);
        console.log(`Hallazgos: ${report.total} (HIGH ${report.high} · MEDIUM ${report.medium} · LOW ${report.low})`);
        const groups = new Map();
        for (const r of report.results) for (const f of r.findings) {
          if (!groups.has(f.id)) groups.set(f.id, { first: f, items: [] });
          groups.get(f.id).items.push(`${r.kind}: ${r.name}`);
        }
        for (const [id, g] of [...groups].sort((a, b) => ({ HIGH: 0, MEDIUM: 1, LOW: 2 }[a[1].first.severity] - { HIGH: 0, MEDIUM: 1, LOW: 2 }[b[1].first.severity]))) {
          console.log(`\n[${g.first.severity}] ${id} — ${g.first.message.replace(/"[^"]*"/g, '"…"')}  (${g.items.length})`);
          g.items.slice(0, 8).forEach((x) => console.log(`       · ${x}`));
          if (g.items.length > 8) console.log(`       · … y ${g.items.length - 8} más (usa --json para la lista completa)`);
        }
      }
      process.exitCode = report.high ? 1 : 0;
    }
  } catch (err) {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  }
}
