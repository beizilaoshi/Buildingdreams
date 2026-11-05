# PCL feature expansion implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Execute one implementation task then independent review at a time.

**Goal:** Restore the requested cinematic home with real player appearance, then reach explicit feature coverage against the supplied PCL archive.
**Architecture:** Retain working Electron/TypeScript services and selectively port PCL behavior. Inventory source methods before decomposing each additional subsystem; no wholesale renamed binary or unmeasured percentage claim.
**Tech Stack:** Electron45/TypeScript/XMCL, current tested versions.
**Spec:** docs/superpowers/specs/2026-11-04-pcl-parity-design.md

## Global constraints
- User opted out of questions; choose sound defaults, report technical blockers to controller.
- Each task has separate implementation and scoped independent review. No concurrent source implementers.
- Preserve original archive/art; keep source attribution and independent third-party notices.
- General choices use visible cards; Minecraft and project version browsers may use expandable groups per the latest screenshots. The cinematic screenshot supersedes the compact home.
- Credentials remain encrypted in main process; real network evidence distinguished from fixtures.

## Review focus
- Host/redirect/image bounds on texture URLs and no bearer leakage.
- Stale appearance result after identity change must never show another player's head.
- Old encrypted vaults without texture metadata still load and launch.
- Small/light layout keeps launch/account controls and all navigation usable.
- Partial feature coverage must remain visible in inventory, never a false full-parity claim.

### Task 1: Cinematic home and real player avatar
Files: renderer home/styles (and main nav only if needed for screenshot), focused renderer avatar component; main account appearance service or focused skin service; account-router/shared typed command; account auth metadata; tests/accounts.test.ts or focused appearance.test.ts and tests/ui.spec.ts; source-reference docs.
- [x] Write meaningful failing service/UI cases for official active texture, fallback, legacy and malicious/oversized input and screenshot home structure.
- [x] Read original PCL home/login/skin source and record exact reference paths/methods.
- [x] Implement original cinematic structure and responsive clear launch/account actions with visible choice cards/dialogs.
- [x] Add typed accounts.appearance command, persist safe official texture metadata on auth/refresh; bounded official public fallback for legacy Microsoft accounts. Return bounded data, no token.
- [x] Render face+hat correctly with stale response guard and honest default/error fallback. Switch account/game, login/settings actions remain functional.
- [x] Run affected tests while iterating, full typecheck/unit/build/Electron once final; capture4home screenshots and inspect pixels/layout.
- [x] Update documentation, commit, self-review/report; controller independent review before packaging.

### Remaining subsystem plans
Source-derived inventory is being written to docs/pcl-parity-inventory.md. Controller will turn each missing/partial category into focused tasks with exact commands, backend/UI integration and verification before implementation. Categories already observed: external auth and skin management; OptiFine/LiteLoader; version lifecycle/repair/per-game launch options; all content types and pack formats; multiplayer; custom-home/music/help/crash/update/system settings. None are silently excluded or marked done by this first task.

2026-11-05 dependency recheck: after4C, implement **6B** common launch options/owned process lifecycle beforeTask5, then **6C** crash diagnostics separately. Task5 safe maintenance requires running-game state that currentLaunchService does not retain; its script export requires the commonbuilder plannedTask6. Move that export deliverable into6B; all otherTask5 requirements remain. Order4C→6B→5→6C→7–12, no feature dropped.6A Java remains approved. Detailedruling in SDD progress.md and task-6b-brief.md; no parallel source implementation.

### Task 2: PCL-style version browser (latest user screenshot override)
Files: create focused renderer components/version-browser.ts and shared/minecraft-versions.ts as needed; modify services/install.ts, game-router.ts, shared/types.ts for validated real catalogue metadata; renderer/views/download.ts and styles.css; tests/install.test.ts, tests/ui.spec.ts; source-reference docs.
- [x] Read original PageDownloadClient/ModDownload source for precise release/snapshot/ancient/April-Fools classification and newest selection, copy permitted small icon assets with exact provenance.
- [x] Write failing tests for latestrelease/snapshot, known historical/April-Fools groups, releaseTime preserved, invalid entries, initial bounded rows/search/loadmore and expand collapse choice.
- [x] Preserve install.versions compatibility; expose typed install.catalog with real latest IDs and release timestamps. Share fetching/validation rather than duplicate network logic. Do not claim unknown timestamp.
- [x] Replace generic Minecraft choice grid with top latestversion card and four independently expandable groups, icon+version+date rows. Selection visible, search fullcatalogue and bound render count. Screenshot style adapted to glass surfaces.
- [x] Selecting a version opens its installation detail with visible chosen version/name, name input and component loader cards, Back to versionlist. Preserve async loader generation guards, pending/error/empty states, and tasks/progress retention; don't auto-install merely on selection.
- [x] Update previous UI tests for explicit version browser exception and real new navigation; all other choices stay cards. Test category toggles, searchhidden/versionselection, old stale-loader test and keyboard interaction. Capture collapsed/expanded/installselected at1280/960.
- [x] Verify focused/full suite, self-review, commit/report then independent scoped review.

### Task 3: PCL-style Mod and modpack project browser/details
Files: extract content search from views/mods.ts to focused components/content-browser.ts; create project detail component; shared/content.ts, shared/types.ts; services/modrinth.ts and mod-router.ts typed project details command; views/mods.ts and packs.ts integration; styles.css; tests/mods.test.ts or focused content.test.ts and tests/ui.spec.ts; source-reference docs.
- [x] Read PCL PageDownloadCompDetail and ResourceSearcher source for result/detail/version behavior. Use existing real Modrinth services, extend project info instead of fake metadata.
- [x] Define validated ContentProject (name/icon/description/body, author/team where available, categories/downloads/followers, license, source/issues/wiki links, gallery if provided). Fetch actual project/team data in main; strictly validate shape and bound strings/collections. Publicexternal links must go via typed allowlisted HTTPS opening, no arbitrary schemes.
- [x] Write failing cases for both mod and modpack hits with metadata, project/version API failure, out-of-order searches/project switching, empty/incompatible versions and real selected install path.
- [x] Search results are accessible clickable rows/cards with image or honest fallback, project title/author/summary/download metrics. Preserve query, MC/loader/source filters, paging, scroll/selection when returning from details.
- [x] Details open as actual navigable view/panel with Back, projectidentity header, overview and versions sections; safely render remote Markdown as text/approved bounded formatting (never raw remote HTML), show screenshots safely if used. Version rows show game/loader/version/date/file names, install explicit selected version via existing mods.install or packs.installModrinth. Capture install target before async to avoid wronginstance.
- [x] Modpack entry point prominently exposes online search, local import/export remain visible secondary cards. Both types show logos/names/author before and after drilldown.
- [x] Test rendered actual fixturedetails, safe hostiletext/links, back preserving results, stale-response isolation and compatible install actual tasks. Capture mod+pack result/detail/error/min/light screens; fullverify once then commit/report and independent review.

### Tasks 4 onward: source-derived parity groups
Use docs/pcl-parity-inventory.md as authoritative gap list, refine one medium subsystem plan before dispatching it. Account/server and full skins; version lifecycle/repair; launchcompatibility/crash; missing loaders; all resources/providers; otherpackformats; EasyTier; customhome/music/help; systemnetwork/update/support. Full parity remains OPEN until each matrix row has implementation and test evidence, or a specific external prerequisite that cannot be inherited is recorded. Do not stop merely because Tasks1-3 are attractive UI.

### Task 4: Complete resource categories and provider-backed browsing
Execution split (same requirements, sequential independent reviews): **4A** Modrinth resource categories; **4B** CurseForge provider/credential/online integration; **4C** local Mod batch management. Tasks1–4C/4D/4E/4F and6A/6B are implemented and independently approved. Current release `ca2bea5` adds Mod batches, common launch options/owned lifecycle and redacted argv script export.788asaritems/62distfiles match; actual desktop/portable/DPAPI and NSIS static checks pass. User now prioritizes release: unfinished Task5 source is preserved but excluded, remaining work favors selective PCL module ports over fresh redesign. Task5/6C/7–12 remain open. Real authenticatedCF still requires legitimatekey; no fullparityclaim. Product source is implemented by one worker at a time.

Latest user steering: reuse PCL Chinese names and tag search for Mods/packs, and PCL-like automatic Java selection/configuration/download. **4D** and **6A** are implemented and independently approved; Java checkpoint02c87cc includes exact-family/cancellation fixes. Actual packaged inventory/restart reuse passed; packaged fresh online download failed twice due network, distinct from successful earlier source live acquisition. PCL's actual WikiEntry database maps Mod/datapack only; pack native Chinese names and source category labels are retained, no invented translations. These additions do not close remaining Task6 launch/crash items. New priority: **4B** includes compact PCL-like project introduction/result cards; **4E** global tasks and notifications follows local Cupbox `E:\测试\desktop\ui\interactions.js/.css` behavior before4C and other optimizations.4E design/requirements are recorded in this plan's SDD task-4e-brief.md; no extra approval questions per user instruction.

Prerequisites: Task3 shared contentbrowser. Files: shared/content.ts+types, mod-router; focused services/curseforge-content.ts and content-install.ts; extend modrinth service supported project types; renderer resource hub (reuse contentbrowser) and navigation; tests/content*.test.ts and UI.
- [ ] Extend project types to resourcepack/shader/datapack, define explicit install destination: instance/resourcepacks, instance/shaderpacks, selected existing save/datapacks. Enumerate real save directories in main, no arbitrary relative destination accepted.
- [ ] Add Modrinth filters/type behavior and CurseForge search/project/versions/download adapter with explicit temporary/userconfigured key held main only. Missingkey/forbidden distributions have real explainable states, not empty success. Reuse known classID mapping and provider identity to avoid cross-provider ID collision.
- [ ] Normalize project/version data without dropping provider source, version compatibility and dependency relationships. Support user provider chips and project icon/name/details likeTask3; no unverified fabricated translations.
- [ ] Stage verified downloads with hashes, reject traversal/reserved aliases, detect target conflicts, preserve existing bytes on fail/cancel and never install datapack into mods.
- [ ] Test each5resource type bothproviderfixtures, zero/wrongkey, failed/blockeddownload, target-worldsafe paths, gameversion/loader filtering, wrongproject IDs and rollback; actual live publicModrinth resourcepack+shader sample download if permitted, no credentialclaim forCF.
- [ ] Preserve local modbatchselection/filter/type metadata and explicit batch result report; no accidental batchdelete without selectednames.
- [ ] Fullverify/scopedreview, update corresponding inventoryrows only with evidence.

### Task 4E: Global task and notification feedback (priority after4B, before4C)

User's latest requirement: project introductions nearPCLsize (4B) and task/notification interaction from localCupbox. No further approval questions. Source reference read-only `E:\测试\desktop\ui\interactions.js`, `interactions.css`, `index.html`; preserve cinematic home and glass themes. Narrow file units: new renderer feedback store/controller for notification/timer/panel lifecycle, reusable task rows, integration in `ui.ts`, `main.ts`, `views/download.ts`, `styles.css` and neutral unknown-origin cancellation in `views/home.ts`. No new network/email/backendtaskfeatures.

- [x] Write focused failing state/Electron tests for last30 history, max3 toasts, error persistence,6500ms paused expiry, task terminal transition dedup and historical bootstrap, realcancel/retry, panel focus and960bounds; save RED log.
- [x] Implement typed notifications and global bell panel with390px/maxviewportwidth; text-only messages, close/clear, Escape/outsideclick/focusreturn, themes/reducedmotion. Keep existing notify call compatibility.
- [x] Share compact task rows between globalpanel/downloadpage; actualTaskService statuses/progress/actions, no fakepause/ETA. Transition notifications onlyonce; pending action errors honest; navigation/liveupdates preserve focus. Fix deferredJavahome cancellation wording.
- [x] Covering7unit/4newElectron/4existingregression/finalJava1 passed; source050cdfc independentlyapproved, 4F outputcleanup9882aed alsoapproved. Rawlogs/screens/report in SDD, finalpackage checks above. No unchangedfullsuite rerun.

### Task 5: Version lifecycle and repair
Files: instances.ts, new services/instance-maintenance.ts, game-router/shared types; renderer instance-detail.ts integratedlibrary; tests/instances+maintenance+UI.
- [ ] Extend optional backwardcompatible name/description/icon/category/favorite metadata, full persisted validator; keep physical versionId stable on displayrename. Directory registry supports add/scan/displayrename/remove mapping, separate physicaldelete action.
- [ ] Detail screen shows actual Minecraft+components, directory shortcuts (root/mods/saves/resourcepacks/screenshots), perinstance settings, explicit rename/description/icon/category. Customicons managedcopy bound image validation.
- [ ] Safe unregister and explicitdelete: never recursively delete imported resource root/sharedgameDir; user-visible planlists exact paths and requires explicit destructive confirmation. New launcher-owned isolated directories can be deleted only after ownership/path/reference validation and runninggame/active tasks blocked.
- [ ] Repair task calculates hashes for required client/assets/libraries/native prerequisites, downloads official manifests/rules via existing guardednetwork and task infrastructure, rechecks results. Preserve version JSON modifications, usermods/saves/config; no substitute freshinstall that losesfiles. Imported/custom loaders error clearly if upstream reference cannotbevalidated.
- [ ] Export launchscript through the same launchoption builder, redact identity tokens by default and require separate explicit choice for credentialbearing runtime env; don't write secretliteral to script. Use platformproperquoting/testpathspaces.
- [ ] Test legacyrecords/metadata persist, root/sharedfolder deletionrejection, unregisterretainsfiles, repair missing/corrupt samplebytes+cancelrollback, no changes to saves/mods, launchscript whitespaceand token exclusion; real repair one previouslyvalidated vanilla fixture corruptedcopy only.
- [ ] Fullverify/review/inventoryevidence.

### Task 6: Launch options, process lifecycle and crash diagnosis
Files: shared launch-settings.ts, settings+instances schema/defaults, launch.ts with focused launch-options.ts and crash.ts, game-router/indexwindow lifecycle; renderersettings/instance detail/logdetail; tests/launch/crash/UI.
- [ ] Backwardcompatible global/default and perinstance inherit/override settings: resolution/fullscreen, serveraddress, game/JVMargs, GCmode, customwindowtitle/info, prelaunchcommand+wait, launcher hide/minimize/restore, processpriority/GPUchoice where platform supports. Keep userenteredvalues separatedfromshell; explicit precommand only runs whenenabled, never from remotecontent silently.
- [ ] Central pure optionbuilder consumed actuallaunch+script export. Java compatibility includes legacynewversions via metadata/rules with explicit incompatible warning decision; do not silently treat every higherJava compatible with alloldMinecraft. Automaticruntime install only verified vendor/manifests and userchoice.
- [ ] Track ownedgame PIDs, lifecycle+state stream and boundlogs; cancel/stop only selected ownedprocess, never global imagekill. Restart/failedspawn/windowrestore handled; no duplicatecontroller mutation when gamealreadyclosed.
- [ ] Port PCL crashreason rules selectively with sourcecredit: collect bounded latest.log/crashreports/hs_err from selected game, importeddiagnosticfile explicitpicker, name implicatedmods conservatively, evidence excerpt+reason+suggestion, unknownfallback and exportredactedreport. No guarantee heuristiccausecertain.
- [ ] Tests actualdummychild lifecycle and secretredaction, neverkillforeignfixture, optioninheritance/ranges/quoting, oldJava compatible cases, crashsample missingdependency/outofmemory/incompatibleJava/driver/unknown; run actualexistingvanilla initialization with changedresolution thenstop ownPID if needed.
- [ ] Fullverify/review; platformunsupportedoperations explicitstate, not false success.

### Task 7: External authentication and complete skin management
Files: focused services/yggdrasil.ts, authlib.ts, skin-management.ts; accounts service/router/types, instanceloginpolicy, launchinjector options, rendereraccountdetail/settings; tests/authlib+accounts+UI.
- [ ] Reuse PCL protocolbehavior source, verify against provider primarydocs/actualrequests. PublicHTTPStypedAPI validation for userconfigured Yggdrasil, Nide server ID/metadata, challenge/error states, profile selection, refresh/validate/logout invalidation. Never persistpasswords, vaultencrypted tokens/clienttokens and publicsummary separated. Multipleprofiles actualselection beforelaunch.
- [ ] Verified authlib-injector binary retrieval/version/hash, per-instance loginpolicy, JVMagent injection onlyforselectedserver. Existing Microsoft/localaccounts remaincompatible. Prevent untrustedremoteprofileURL redirects leaking credentials; endpoint origins distinctfromtextureorigins.
- [ ] Complete real Microsoft skinupload(reset/model) and capeenable/disable, fetch current profile skins/capes, uploadPNGbound check, savecurrentPNGtochosenpath, explicit refreshcache. Handle unauthorized/revoked/ratelimit and don't show success before APIacknowledgment. Optionallegacyprofile canupgrade onreauth.
- [ ] Offline choice default/Steve/Alex/random/officialplayer/customPNG and model; displayedskin vs actualgameinjection clearly distinguished with versiondependentcorrectlytested mechanism. No claim modern offlinegame skinchanged merely because launcheravatar changes.
- [ ] Mockprovider roundtrips + actualowned localHTTPStest authority with explicittestconfiguration only, multipleprofiles/refresh races/cancel/remove, authlib Javaarg safety and no logs/tokens. Realprivateaccountcredential remains externalcondition if unavailable.
- [ ] Fullverify/review/inventoryupdate.

Further distinctplans required before remainingmissingloaders/combinationinstall, otherpackformats, EasyTier, customhome+music+help, systemnetwork+updates+toolbox. Inventoryrows for each remainOPEN; do not mark them absentbecause not neededforTasks1-7.

### Task3 source-based refinement (latest Mod/整合包 user instruction)

Read .superpowers/sdd/2026-11-03-zhumeng-launcher/pcl-content-detail-flow.md alongside Task3. Version-group expansion exception also applies to Mod/pack detail version groups, as user explicitly said these should behave similarly. General settings/identity choices remain cards.

PCL default detail is project identity/summary header, source/openwiki-if-known/copyname actions, version filter, then expandable Minecraft+loader groups; it does NOT require a giant unverified richdescription page. If adding actual Modrinth body, use an optional overview tab and safe Markdown renderer; defaultversiondrilldown matchesPCL. Fullresult rowclick opens detail only, neverdownloads. Versions sort actualdate descending and distinguish duplicate displaynames with file names. Recommended/currentMinecraft+loader group pinsfirst and opens, otherskeepcollapsed; independentexpandstate restored onback. Grouping based exactMC thenminorDrop/ancientfold untilfewerthan9filterchips; share testednew26.x/old1.xcomparison fromTask2. Ifmanyversions, bound/lazyrender and showmore.

Dependencies should be navigableproject rows above modfileversions (nested detail/back preservesparentgroups); use actualprojectmetadata and displayunknownstate onfailedfetch. Mod defaultfileactionisSaveAs, optional explicitInstallToSelectedInstance retainsourdependencyflow. Modpack defaultactionprompts/validatesnewinstancenameandinstallsnewinstance; separateSaveAsbutton must not bubble/alsoinstall. Add typed content.saveVersion main entry that resolves exactactualversionfile, showsnativeSaveDialog+overwriteconfirmation, downloadsverifiedbytesusingTaskService/NetworkService, returns cancelorTaskId. Existingrenderer cannotfetchcontentdirectly. Do not treat openingexternalprojectwebsite as projectdetailimplementation. No hardcoded upstreamcredentials/keys borrowedfromPCLsource.

### Task 8: Missing installers and download-only actions
Files: shared loader/component model, loaders.ts plus focused installer adapter modules, installer-safety.ts, install/game-router; installationdetail component; tests/loaders+installers+UI.
- [ ] Consult exact installed XMCL optifine.d.ts/liteloader.d.ts and original ModDownload/ModDownloadLib compatibility and JSONmerge rules. Generalize multiple components without silently overwriting singleloader legacy field. Model base loader plus OptiFine/FabricAPI/OptiFabric components, validate allowed combinations before any filesystemwrites.
- [ ] Add real OptiFine/LiteLoader catalogue adapters, verified actual installer retrieval or explicit localofficialinstaller picker if provider accessrestricted. Existing preflightchecks apply to archives/processors/paths. Use installOptifine/installLiteloader where suitable, stage and publish version ID matching actualgeneratedJSON; explicitJava before anyprocessor.
- [ ] Add Forge+OptiFine and supportedFabricAPI/OptiFabric recommendation rules, legacyversionmetadata and launcharguments tests. Original launcherfunctionality and source notices reused selectively; no redistributed thirdparty gamefiles inside launcherEXE.
- [ ] Download-only server/client/loaderinstaller actions use actual selectedmetadata filename/hash/size, nativeSaveDialog with cancel/overwrite and trackedverifiednetworktask. Savinginstaller never registersfakeinstalledinstance.
- [ ] Test supported/incompatible combos, legacy and current samples, manifestpath andzip attack cases, processorfail/cancel no partialregistration. Actualupstreamsmoke oneOptiFine+oneLiteLoader and Forgecombo ifdownloadsavailable; record preciseexternalprovider failures and don't label fixture a livepass.
- [ ] Fullverify/review/inventoryupdate.

### Task 9: Remaining pack formats
Files: focused services/pack-formats/{hmcl,multimc,mcbbs,launcher,archive}.ts, existingpacks orchestration, shared packs/rendererpreview; tests/packs-formats+UI.
- [ ] Read original ModModpack detectors/parsers performat; define normalizedpreview preserving name/MC/components/overrides/packicon. Distinguish format detection, not extensiononly. Existing ZIP limits/traversal/symlink/case-collision guards shared acrossallformats.
- [ ] HMCL pack.json, MultiMC instance.cfg/mmc-pack.json, MCBBS mcbbs.packmeta, PCL launcherpack and ordinaryMinecraftarchive supported with correct overrides and versionmetadata. If no versionmetadata, actualuserdecision required inimportpreview, not a guessedlatestversion.
- [ ] Install transaction stages realbase/loader/resources andoverrides, applies defaults beforeprocessor, respects optionalfiles and dataisolation, thenregisters; cancellation/failure doesn't remove sharedoriginals. Localpack importnever runs bundledlauncherexecutables/scripts.
- [ ] Add completefixturearchives eachformat with meaningfulcontents; malformedmetadata/entry/path collisions/cancel rollback; actualgeneratedlocalpackroundtrips with hashes. Exportformat choices only if actuallyimplemented, no bogusziprenaming.
- [ ] Fullverify/review/inventoryupdate.

### Task 10: EasyTier multiplayer end-to-end
Files: services/multiplayer.ts plus easiertier-binary.ts and focusedprocessadapter, router/sharedmodel, renderer multiplayer view/settings/nav; tests/multiplayer+UI.
- [ ] Read PCL ModLink/modules for roomcode/node/coreCLI behavior and primary EasyTier protocol/CLI docs at pinnedversion; no reuseof privateoperatortokens. Trustedofficialrelease selection with assethash/provenance, safe extraction and explicitdownload/update task. Binaryinstalledonlyappmanageddir, neverexecuteunknownuserarchive.
- [ ] Create/join/leave room with correct private network name/secret, roomcode encode/decode/versioning, selectedpublic/customnode, hostLAN gameport, actualcore/CLI inspect state/peer/IP/ping. Ownedprocess lifecycle/restart/error/disconnect, boundedredactedlogs andneverkillforeignprocess.
- [ ] Meaningful networkstatus and actualnodeerrors, not fakeconnectedwhenchildspawned. Invitescopy andjoin UI integrated; runtimecommandargs validated, plaintextroomsecrets neverlogged or exported unintentionally.
- [ ] Tests roomcodec/stalejoin/cancel/ownedPID/security; launch2ownedcores for actuallocalpeer/loopbackTCPmessage end-to-end ifplatformallows withoutsystemwideadapterchanges. Ifadapter/permissionneeded, record prerequisite and verifyprotocol plusactualcore readiness separately, don'tclaimnetworkplay proved.
- [ ] Fullverify/review/inventoryupdate.

### Task 11: Custom home, music and help
Files: shared custom-home schema, services/home-content.ts, custom-events.ts, music.ts, help.ts; rendererhomecustompanel/music/help views/settings; tests eachboundary+UI.
- [ ] Define bounded declarative homepageformat and safe subsetimporter for PCLXAML if practical; built-in/local/remote presets, refresh/cache/errorfallback. Preserve user'scinematichome asdefault; usersconfigurecustomcontent knowingly. RawremoteHTML/scripts/WPFcode never executes inrenderer.
- [ ] Typed eventactions matchsource semantically: navigation/copy/notice/help/launch/packdownload/settings actions; webpageHTTPS via main, localfile/command actions onlyfromexplicittrustedlocalconfiguration with matchingruntimeconfirmation. Remotedata cannot silentlyexecutecommands/changecredentials. Variables boundednamesandvalues, persistenthomecache privateuserdata.
- [ ] Localmusicfolder scanner+playlist, sequential/shuffle/next/pause/volume/startupchoice; reliable gamebefore/afterpause/resume using ownedlaunchstate, no autoplay surprises against saveddisabledpreference. Managedfileprotocol serves onlyselectedapprovedaudiofiles, notarbitrarydiskpaths.
- [ ] Help index/search/detail with built-in actionable docs and boundedlocal/remotesources, safe eventlinks andcache/error refresh. Navigationhide choices+temporaryF12 reveal, privacyhideaccountmail if available; state persists andcannotmakeallsettingsunreachable.
- [ ] Tests hostilecustomcontent/networkfailure/cachelimits/events trustboundary, musicplaylistordering/pause lifecycle and audioURLpath escape, helpsearch/back; Electronactualmediafixture controls and homefallback screens.
- [ ] Fullverify/review/inventoryupdate.

### Task 12: Network/system settings, updates and toolbox
Files: sharedsystemschemas/settings, networkpolicy/cache/scheduler, update.ts and tools.ts, systemsettings/help/about/toolbox views; tests/networkpolicy/update/tools/UI.
- [ ] Realofficial/mirror/catalogue/communitysourcepriorities with userconfig, verifiedfallbacks, concurrency/timeout/limit/caching; per-sourceidentity+TLSredirect/hashrules preserved. Don't turn TLSverificationoff. Centralpolicy actuallyused by allclient/assets/libraries/content/installer paths, not merelysettingsstored.
- [ ] Settings import/export with strictschema/knownfields, skipcredentials/clientprivatekeys; selectablemanagedcachelocation, clearcache preview thatcannotdeleteactivefiles/usergames. Language/naming/version/updatepreferences whereverimplemented actuallyaffect output/UI.
- [ ] Own筑梦updatemanifest+signedhashverification usingconfiguredpublisherpublickey, explicitcheck/download/restart/rollback transactional replacement; never fetch/replacewithPCLbinary. Withoutconfiguredreleasefeed show honestconfiguration/prerequisite and supportlocal signedfixturetesting; nofakeupdateavailable. Announcement/feedbackpointtoownprojectconfiguredURLs, notinheritedprivatePCLservices.
- [ ] Toolbox actualcustomdownload withhash+task, selectedcachegarbagepreview/clear, memoryoptimization usingownedprocess/platformsupportedAPIs with explicituseraction andhonestpermissionerrors; date-seededrandomfortune/localtips workswithoutprivatePCLservers. Remoteecho/rank/themeentitlements requireownconfiguredbackend andcannotbeclaimed inherited.
- [ ] Test settingsroundtrip/secret exclusion, eachnetworkconsumer fallback+ratecancel, updateinvalidsignature/hash/rollback/oldprocessownership, cleanup containment/symlinks/activefiles, toolboxownedprocessonly; freshpackagedsmoke+allrelevanttests. No testsperform machinewidecleanup/install/elevation.
- [ ] Independentreview, complete source-derivedrow-by-rowassessment. Fullfunctionality claim ONLY after uncoveredrows are handled truthfully; credential/provider/private-service prerequisites remain named externalconditions, notimplemented-successstubs.

### Task4 primary API references and adapter caution

Checked2026-11-04 official primary sources: [Modrinth search projects](https://docs.modrinth.com/api/operations/searchprojects/), [Modrinth OpenAPI](https://github.com/modrinth/docs/blob/master/static/openapi.yaml), [CurseForge REST API](https://docs.curseforge.com/rest-api/). Searchfacetproject_type advertises mod/resourcepack/datapack/shader/modpack/plugin, while directprojectschema historicallyuses mod/modpack/resourcepack/shader; validate actualendpointresponse anddon'tassumeallsearchtypesmap1:1to project.project_type. Datapack/plugin compatibleversions/loaders and explicit destination must drive install, not genericmodfallback. CurseForgekey comesfrom user'sconfiguration/developerconsole; nevercopyupstreamPCLembeddedkeys oruseunofficialcredentialproxy.
