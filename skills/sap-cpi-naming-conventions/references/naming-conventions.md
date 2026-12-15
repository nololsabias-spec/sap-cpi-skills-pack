# Cloud Integration Naming Conventions (reference)

Source: the team's "Cloud Integration Naming Conventions" for SAP Integration Suite (see also the SAP
documentation page *Naming Conventions* in Cloud Integration). Rule IDs are those emitted by
`scripts/check-naming.mjs`.

## General rules

- Professional, correct **English**. No words from other languages.
- Correct terminology; consistent, meaningful and unambiguous names.
- **UpperCamelCase** everywhere. `_` only separates the parts of a pattern.
- Never keep default names (`script1.groovy`, `Content Modifier 1`…), not even for tests.
- An artifact type not covered here: tell the team before inventing a pattern.

## Patterns

| Artifact | Pattern | Example | Rules |
| :--- | :--- | :--- | :--- |
| Integration package | `<BusinessUnit\|Global>_<IntegrationScenario>_[<InvolvedSystems>]_[<AdditionalInformation>]_[<vN>]` | `Global_Prices_v2` | NAME-010/011. **ID = name without underscores** (`GlobalPricesv2`). |
| Integration flow | `<BusinessUnit\|Global>_<BusinessObject>_[<Sender>_to_<Receiver>]_[<AdditionalInformation>]_[<endpoint>]_[<vN>]` | `Global_Prices_PerClient_v1` | NAME-020/021/011. **ID = name.** |
| Script collection | `SC_<BusinessUnit\|Global>_<Description>_[<vN>]` | `SC_Global_ErrorHandling_v1` | NAME-030/031. |
| Channel | `<Protocol>` (default protocol name) | `HTTPS`, `ProcessDirect` | NAME-060. |
| Participant | `<Protocol>_<SND\|RCV>_[<Application>]_<OperationDefinition>` | `HTTPS_SND_GetPrices`, `JDBC_RCV_HDB_GetPrices` | NAME-050..053. Protocol in capitals; no technical names in the application part. |
| Sender HTTPS endpoint address | `<IflowName>` | `Global_Stocks_v1` | — |
| Mapping | `<MappingType>_<SourceMessage>[<Format>]_to_<TargetMessage>[<Format>]` or `<MappingType>_<Message>[<Format>]_<Transformation>` | `MM_JDBCPricesXML_to_RESTPricesJson`, `XSL_PurchaseOrderXML_Split` | NAME-070/071. Types: `OM` (only if imported from SAP PO), `MM`, `XSL`. |
| Value mapping | `VM_<BusinessUnit\|Global>_<Object>_[<AdditionalInformation>]` | `VM_Global_CurrencyConversions` | NAME-040/041. The ID cannot be changed later. |
| Script (file) | `<Operation\|Purpose><BusinessObject>` | `GetQueryParamsPrices` | NAME-080/081. **No local scripts**: put them in a script collection of the same package (NAME-170). |
| Router | `<Field or Functionality Name>?` | `Schema Valid?` | NAME-090. Always a question; label the routes with meaningful answers. |
| Schema (XSD, WSDL) | `<System>_<BusinessObject>_<Function>_<version>` | `Rest_Prices_Response_v1` | NAME-100. |
| Custom headers and properties | `UpperCamelCase` | `ElementCounter` | NAME-110. Standard headers keep their notation (`Content-Type`). |
| Component (step) name | Starts with a **verb**, short and explanatory | `Gather Payload Info` | NAME-120/121. |
| Security artifact | `<BusinessUnit\|Global>_<SystemIdentifier>_<TypeOfMaterial>` | `SAPIS_PartnerA_UserCredentials`, `Global_CAPDeliveryNotes_OAuth` | NAME-130/131. Types: UserCredentials, SAP SuccessFactors, OpenConnectors, OAuth, SecureParameter. |
| JDBC data source | `<TypeOfDB>_<BusinessObject>` | `HDB_Stocks` | NAME-140. |
| Variable | `<GV\|LV>_<IflowName>_<Purpose>` | `LV_GlobalProductsCDCChangesProducerv1_LastChangeRead`, `GV_GlobalOrderStatusv1_Sync` | NAME-150..152. `GV` global, `LV` local; `IflowName` is the iFlow name **without underscores**. |

## Practical notes

- The variable's `IflowName` is the iFlow name with the `_` removed, so `Global_Orders_ERP_to_Queue_v1`
  becomes `GlobalOrdersERPtoQueuev1` (the `to` stays lowercase). The checker flags a mismatch that only
  differs in capitals as LOW (NAME-152).
- Renaming a persisted variable creates a **new** variable: set the new variable's `Default` to the current
  cursor value and delete the old one afterwards (see LL-044).
- Security artifact aliases live in `parameters.prop` as values: the checker never reads them. Check them with
  `--kind security --name "<alias>"`.
- Headers set from Groovy (`setHeader`) and properties (`setProperty`) are read from the scripts in the
  bundle. Names that are produced dynamically are not checked.
