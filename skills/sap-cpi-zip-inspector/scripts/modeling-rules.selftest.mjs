#!/usr/bin/env node
// Self-test for the modelling rules of inspect-iflow-zip.mjs (LL-045):
// IFLW-014 plain End in an Exception Subprocess, IFLW-015 Request-Reply without channel,
// IFLW-016 OData adapter version vs service path, IFLW-017 diagram pointing to a missing element.
// Prints one JSON object that verify-all.mjs checks.
import { inspectBundle } from './inspect-iflow-zip.mjs';
import { createZipBuffer } from '../../../shared/zip-utils.mjs';

const manifest =
  'Manifest-Version: 1.0\r\nBundle-ManifestVersion: 2\r\nBundle-Name: Flow\r\nBundle-SymbolicName: Flow\r\nBundle-Version: 1.0.0\r\nSAP-BundleType: IntegrationFlow\r\n\r\n';

const channel = (id, src, protocol, address) => `
    <bpmn2:messageFlow id="${id}" name="${id}" sourceRef="${src}" targetRef="Participant_${id}">
      <bpmn2:extensionElements>
        <ifl:property><key>MessageProtocol</key><value>${protocol}</value></ifl:property>
        <ifl:property><key>address</key><value>${address}</value></ifl:property>
      </bpmn2:extensionElements>
    </bpmn2:messageFlow>`;

const task = (id) => `
    <bpmn2:serviceTask id="${id}" name="${id}">
      <bpmn2:extensionElements>
        <ifl:property><key>activityType</key><value>ExternalCall</value></ifl:property>
      </bpmn2:extensionElements>
    </bpmn2:serviceTask>`;

const subProcess = (endBody) => `
    <bpmn2:subProcess id="SubProcess_1" name="Exception Subprocess">
      <bpmn2:extensionElements>
        <ifl:property><key>activityType</key><value>ErrorEventSubProcessTemplate</value></ifl:property>
      </bpmn2:extensionElements>
      <bpmn2:endEvent id="EndEvent_X" name="End">${endBody}</bpmn2:endEvent>
    </bpmn2:subProcess>`;

const iflw = ({ bad }) => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn2:definitions xmlns:bpmn2="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:ifl="http:///com.sap.ifl.model/Ifl.xsd">
  <bpmn2:collaboration id="Collaboration_1">${channel('MF_A', 'Task_A', bad ? 'OData V2' : 'OData V4', 'https://host.example.com/sap/opu/odata4/sap/svc/0001')}${bad ? channel('MF_B', 'Task_B', 'OData V4', 'https://host.example.com/sap/opu/odata/sap/SVC_SRV') : ''}
  </bpmn2:collaboration>
  <bpmn2:process id="Process_1" name="Main">${task('Task_A')}${bad ? task('Task_B') + task('Task_C') : ''}${subProcess(bad ? '' : '<bpmn2:messageEventDefinition/>')}
  </bpmn2:process>
  <bpmndi:BPMNDiagram id="D1"><bpmndi:BPMNPlane id="P1">
    <bpmndi:BPMNShape bpmnElement="Task_A" id="S1"/>${bad ? '<bpmndi:BPMNShape bpmnElement="Task_Gone" id="S2"/>' : ''}
  </bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn2:definitions>
`;

// A mapping that imports a function script (IFLW-018) and a Splitter with a tokenValue (LL-047).
const mmap = '<xiObj><lnkRole role="UsedFuncLib"><lnk><key typeID="gsh" version="1.1"><elem>helper.groovy</elem><elem>src/main/resources/script</elem></key></lnk></lnkRole></xiObj>';

const bundle = (bad) => createZipBuffer([
  { path: 'META-INF/MANIFEST.MF', content: manifest },
  { path: 'src/main/resources/scenarioflows/integrationflow/Flow.iflw', content: iflw({ bad }).replace('</bpmn2:process>', '<bpmn2:callActivity id="Split_1" name="Split"><bpmn2:extensionElements><ifl:property><key>tokenValue</key><value>/Root/Item</value></ifl:property></bpmn2:extensionElements></bpmn2:callActivity></bpmn2:process>') },
  { path: 'src/main/resources/mapping/Map.mmap', content: mmap },
  ...(bad ? [] : [{ path: 'src/main/resources/script/helper.groovy', content: 'def x = 1\n' }])
], { date: new Date(2020, 0, 1) });

const bad = inspectBundle(bundle(true), null, { sourceName: 'bad.zip' }).heuristics;
const good = inspectBundle(bundle(false), null, { sourceName: 'good.zip' }).heuristics;

console.log(JSON.stringify({
  plainEndFlagged: bad.exceptionSubprocessBadEnd.length === 1 && bad.exceptionSubprocessBadEnd[0].id === 'EndEvent_X',
  noChannelFlagged: bad.externalCallsWithoutChannel.map((x) => x.id).sort().join() === 'Task_C',
  versionMismatchFlagged: bad.odataVersionMismatch.length === 2,
  danglingFlagged: bad.diagramDanglingRefs.join() === 'Task_Gone',
  funcLibMissingFlagged: bad.manifestIssues.some((x) => x.includes('IFLW-018') && x.includes('helper.groovy')),
  tokenValueNotCredential: ![...good.hardcodedSensitivePatterns, ...bad.hardcodedSensitivePatterns].some((x) => x.key === 'tokenValue'),
  funcLibPresentClean: !good.manifestIssues.some((x) => x.includes('IFLW-018')),
  goodClean: good.exceptionSubprocessBadEnd.length === 0 && good.externalCallsWithoutChannel.length === 0 &&
    good.odataVersionMismatch.length === 0 && good.diagramDanglingRefs.length === 0
}));
