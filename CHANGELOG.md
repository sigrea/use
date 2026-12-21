# Changelog

## v0.3.0

[compare changes](https://github.com/sigrea/use/compare/v0.2.2...v0.3.0)

### Breaking changes

- `@sigrea/use` now ships as ESM only and requires Node.js 26 or later and `@sigrea/core` 0.8.x. In Node.js, `import` and `require()` load the same module.
- In a molecule, `useFetch` starts automatic requests on mount and cancels them on unmount. To fetch before mount or during server rendering, call `execute()`. Set `immediate: false` to skip the request on mount.
- `useWebSocket` now closes the socket by default on unmount. It also clears buffered messages, listeners, and timers. With `autoClose: false`, the socket stays open and can be reused on remount if the connection settings still match.

### Fixes

- `useFetch` sends one request when the URL and payload change together. A late response from an earlier request can no longer overwrite the latest result.
- Errors in `useFetch` event listeners no longer change the request result. Use `execute(true)` to catch them.
- `createEventHook` and `useEventBus` give each registration its own unsubscribe handle. A callback shared across scopes still runs once per event.
- `useBroadcastChannel` and `useEventSource` close automatic connections on unmount. An EventSource opened with `open()` stays active until closed, replaced, or disposed.
- `useStorageAsync` ignores pending reads when its scope is disposed. Queued writes still finish in order.

## v0.2.2

[compare changes](https://github.com/sigrea/use/compare/v0.2.1...v0.2.2)

### 🩹 Fixes

- Resolve CommonJS types when requiring `@sigrea/use` from TypeScript with `module: node16`.
- Use the standard `anonymous` CORS value when `useBase64` clones an image.

### ❤️ Contributors

- Aose ([@aose-yuu](https://github.com/aose-yuu))

## v0.2.1

[compare changes](https://github.com/sigrea/use/compare/v0.2.0...v0.2.1)

### 📖 Documentation

- Clarify event-driven action examples ([#202](https://github.com/sigrea/use/pull/202))
- Improve use package docs ([#203](https://github.com/sigrea/use/pull/203))

### 🏡 Chore

- Harden createEvents contract and release checks ([#200](https://github.com/sigrea/use/pull/200))
- Verify core 0.7.1 dependency ([#201](https://github.com/sigrea/use/pull/201))

### ❤️ Contributors

- Aose ([@aose-yuu](https://github.com/aose-yuu))

## v0.2.0

[compare changes](https://github.com/sigrea/use/compare/v0.1.1...v0.2.0)

### 🚀 Enhancements

- Add typed createEvents channels ([#198](https://github.com/sigrea/use/pull/198))

### 🏡 Chore

- Support core 0.7 peer range ([#199](https://github.com/sigrea/use/pull/199))

### ❤️ Contributors

- Aose ([@aose-yuu](https://github.com/aose-yuu))

## v0.1.1

[compare changes](https://github.com/sigrea/use/compare/v0.1.0...v0.1.1)

### 🏡 Chore

- Align use package surface ([#197](https://github.com/sigrea/use/pull/197))

### ❤️ Contributors

- Aose ([@aose-yuu](https://github.com/aose-yuu))

## v0.1.0


### 🚀 Enhancements

- Add @sigrea/use package foundation ([#2](https://github.com/sigrea/use/pull/2))
- Add event and element composables ([459f087](https://github.com/sigrea/use/commit/459f087))
- Add timer composables ([81c14c2](https://github.com/sigrea/use/commit/81c14c2))
- Add browser composables ([66a38ad](https://github.com/sigrea/use/commit/66a38ad))
- Add state history composables ([ff7b238](https://github.com/sigrea/use/commit/ff7b238))
- Add storage composables ([fc7cb9a](https://github.com/sigrea/use/commit/fc7cb9a))
- Add computedAsync ([#8](https://github.com/sigrea/use/pull/8))
- Add computedEager ([#9](https://github.com/sigrea/use/pull/9))
- Add computedWithControl ([#11](https://github.com/sigrea/use/pull/11))
- Add createEventHook ([#12](https://github.com/sigrea/use/pull/12))
- Add createSignal ([#13](https://github.com/sigrea/use/pull/13))
- Add createResolveValueFn ([#14](https://github.com/sigrea/use/pull/14))
- Add extendSignal ([#15](https://github.com/sigrea/use/pull/15))
- Add resolveValue ([#16](https://github.com/sigrea/use/pull/16))
- Add isDefined ([#17](https://github.com/sigrea/use/pull/17))
- Add makeDestructurable ([#18](https://github.com/sigrea/use/pull/18))
- Add onElementRemoval ([#19](https://github.com/sigrea/use/pull/19))
- Add onKeyStroke ([#20](https://github.com/sigrea/use/pull/20))
- Add onLongPress ([#21](https://github.com/sigrea/use/pull/21))
- Add onStartTyping ([#22](https://github.com/sigrea/use/pull/22))
- Add reactify ([#23](https://github.com/sigrea/use/pull/23))
- Add reactifyObject ([#24](https://github.com/sigrea/use/pull/24))
- Add reactiveComputed ([#25](https://github.com/sigrea/use/pull/25))
- Add reactiveOmit support ([#26](https://github.com/sigrea/use/pull/26))
- Add reactivePick support ([#27](https://github.com/sigrea/use/pull/27))
- Add signalAutoReset support ([#28](https://github.com/sigrea/use/pull/28))
- Add signalDebounced support ([#29](https://github.com/sigrea/use/pull/29))
- Add signalDefault support ([#30](https://github.com/sigrea/use/pull/30))
- Add signalManualReset support ([#31](https://github.com/sigrea/use/pull/31))
- Add signalThrottled support ([#32](https://github.com/sigrea/use/pull/32))
- Add writable signal synchronization ([#33](https://github.com/sigrea/use/pull/33))
- Add one-way signal synchronization ([#34](https://github.com/sigrea/use/pull/34))
- Add plain object deep signal conversion ([#35](https://github.com/sigrea/use/pull/35))
- Add scoped cleanup registration ([#36](https://github.com/sigrea/use/pull/36))
- Add promised watch conditions ([#37](https://github.com/sigrea/use/pull/37))
- Add active element tracking ([#38](https://github.com/sigrea/use/pull/38))
- Add web animation controls ([#39](https://github.com/sigrea/use/pull/39))
- Add reactive array difference ([#40](https://github.com/sigrea/use/pull/40))
- Add reactive array every ([#41](https://github.com/sigrea/use/pull/41))
- Add reactive array filter ([#42](https://github.com/sigrea/use/pull/42))
- Add reactive array find ([#43](https://github.com/sigrea/use/pull/43))
- Add reactive array find index ([#44](https://github.com/sigrea/use/pull/44))
- Add reactive array find last ([#45](https://github.com/sigrea/use/pull/45))
- Add reactive array includes ([#46](https://github.com/sigrea/use/pull/46))
- Add reactive array join ([#47](https://github.com/sigrea/use/pull/47))
- Add reactive array map ([#48](https://github.com/sigrea/use/pull/48))
- Add reactive array reduce ([#49](https://github.com/sigrea/use/pull/49))
- Add reactive array some ([#50](https://github.com/sigrea/use/pull/50))
- Add reactive array unique ([#51](https://github.com/sigrea/use/pull/51))
- Add async queue ([#52](https://github.com/sigrea/use/pull/52))
- Add async state ([#53](https://github.com/sigrea/use/pull/53))
- Add reactive base64 conversion ([#54](https://github.com/sigrea/use/pull/54))
- Add reactive battery status ([#55](https://github.com/sigrea/use/pull/55))
- Add reactive bluetooth controls ([#56](https://github.com/sigrea/use/pull/56))
- Add reactive broadcast channel ([#57](https://github.com/sigrea/use/pull/57))
- Add reactive browser location ([#58](https://github.com/sigrea/use/pull/58))
- Add reactive cached value ([#59](https://github.com/sigrea/use/pull/59))
- Add reactive clipboard text controls ([#60](https://github.com/sigrea/use/pull/60))
- Add reactive clipboard item controls ([#61](https://github.com/sigrea/use/pull/61))
- Add reactive cloned value controls ([#62](https://github.com/sigrea/use/pull/62))
- Add reactive color mode controls ([#63](https://github.com/sigrea/use/pull/63))
- Add confirm dialog controls ([#64](https://github.com/sigrea/use/pull/64))
- Add countdown controls ([#65](https://github.com/sigrea/use/pull/65))
- Add CSS support detection ([#66](https://github.com/sigrea/use/pull/66))
- Add CSS variable controls ([#67](https://github.com/sigrea/use/pull/67))
- Add cycle list controls ([#68](https://github.com/sigrea/use/pull/68))
- Add dark mode controls ([#69](https://github.com/sigrea/use/pull/69))
- Add date formatting controls ([#70](https://github.com/sigrea/use/pull/70))
- Add debounced ref history controls ([#71](https://github.com/sigrea/use/pull/71))
- Add device motion controls ([#72](https://github.com/sigrea/use/pull/72))
- Add device orientation controls ([#73](https://github.com/sigrea/use/pull/73))
- Add device pixel ratio controls ([#74](https://github.com/sigrea/use/pull/74))
- Add devices list controls ([#75](https://github.com/sigrea/use/pull/75))
- Add display media controls ([#76](https://github.com/sigrea/use/pull/76))
- Add draggable controls ([#77](https://github.com/sigrea/use/pull/77))
- Add drop zone controls ([#78](https://github.com/sigrea/use/pull/78))
- Add element bounding controls ([#79](https://github.com/sigrea/use/pull/79))
- Add element by point controls ([#80](https://github.com/sigrea/use/pull/80))
- Add element hover controls ([#81](https://github.com/sigrea/use/pull/81))
- Add element visibility controls ([#82](https://github.com/sigrea/use/pull/82))
- Add event bus controls ([#83](https://github.com/sigrea/use/pull/83))
- Add event source controls ([#84](https://github.com/sigrea/use/pull/84))
- Add eye dropper controls ([#85](https://github.com/sigrea/use/pull/85))
- Add favicon controls ([#86](https://github.com/sigrea/use/pull/86))
- Add fetch request controls ([#87](https://github.com/sigrea/use/pull/87))
- Add file dialog controls ([#88](https://github.com/sigrea/use/pull/88))
- Add file system access controls ([#89](https://github.com/sigrea/use/pull/89))
- Add focus within tracking ([#90](https://github.com/sigrea/use/pull/90))
- Add fps tracking ([#91](https://github.com/sigrea/use/pull/91))
- Add fullscreen controls ([#92](https://github.com/sigrea/use/pull/92))
- Add gamepad controls ([#93](https://github.com/sigrea/use/pull/93))
- Add geolocation controls ([#94](https://github.com/sigrea/use/pull/94))
- Add idle tracking ([#95](https://github.com/sigrea/use/pull/95))
- Add image loading controls ([#96](https://github.com/sigrea/use/pull/96))
- Add infinite scroll controls ([#97](https://github.com/sigrea/use/pull/97))
- Add intersection observer controls ([#98](https://github.com/sigrea/use/pull/98))
- Add key modifier state ([#99](https://github.com/sigrea/use/pull/99))
- Add last changed timestamp state ([#100](https://github.com/sigrea/use/pull/100))
- Add magic key state ([#101](https://github.com/sigrea/use/pull/101))
- Add media control state ([#102](https://github.com/sigrea/use/pull/102))
- Add memoized function cache ([#103](https://github.com/sigrea/use/pull/103))
- Add memory usage polling ([#104](https://github.com/sigrea/use/pull/104))
- Add mounted state signal ([#105](https://github.com/sigrea/use/pull/105))
- Add mouse-in-element state ([#106](https://github.com/sigrea/use/pull/106))
- Add mouse pressed state ([#107](https://github.com/sigrea/use/pull/107))
- Add mutation observer state ([#108](https://github.com/sigrea/use/pull/108))
- Add navigator language state ([#109](https://github.com/sigrea/use/pull/109))
- Add network state ([#110](https://github.com/sigrea/use/pull/110))
- Add current date state ([#111](https://github.com/sigrea/use/pull/111))
- Add object URL state ([#112](https://github.com/sigrea/use/pull/112))
- Add offset pagination state ([#113](https://github.com/sigrea/use/pull/113))
- Add page leave state ([#114](https://github.com/sigrea/use/pull/114))
- Add parallax state ([#115](https://github.com/sigrea/use/pull/115))
- Add performance observer controls ([#116](https://github.com/sigrea/use/pull/116))
- Add permission state controls ([#117](https://github.com/sigrea/use/pull/117))
- Add pointer state controls ([#118](https://github.com/sigrea/use/pull/118))
- Add pointer lock controls ([#119](https://github.com/sigrea/use/pull/119))
- Add pointer swipe state ([#120](https://github.com/sigrea/use/pull/120))
- Add preferred color scheme state ([#121](https://github.com/sigrea/use/pull/121))
- Add preferred contrast state ([#122](https://github.com/sigrea/use/pull/122))
- Add preferred languages state ([#123](https://github.com/sigrea/use/pull/123))
- Add preferred reduced motion state ([#124](https://github.com/sigrea/use/pull/124))
- Add preferred reduced transparency state ([#125](https://github.com/sigrea/use/pull/125))
- Add animation frame controls ([#126](https://github.com/sigrea/use/pull/126))
- Add resize observer controls ([#127](https://github.com/sigrea/use/pull/127))
- Add screen orientation controls ([#128](https://github.com/sigrea/use/pull/128))
- Add screen safe area state ([#129](https://github.com/sigrea/use/pull/129))
- Add script tag controls ([#130](https://github.com/sigrea/use/pull/130))
- Add scroll controls ([#131](https://github.com/sigrea/use/pull/131))
- Add scroll lock controls ([#132](https://github.com/sigrea/use/pull/132))
- Add share controls ([#133](https://github.com/sigrea/use/pull/133))
- Add sorted array controls ([#134](https://github.com/sigrea/use/pull/134))
- Add speech recognition controls ([#135](https://github.com/sigrea/use/pull/135))
- Add speech synthesis controls ([#136](https://github.com/sigrea/use/pull/136))
- Add stepper controls ([#137](https://github.com/sigrea/use/pull/137))
- Add async storage controls ([#138](https://github.com/sigrea/use/pull/138))
- Add style tag controls ([#139](https://github.com/sigrea/use/pull/139))
- Add supported state helper ([#140](https://github.com/sigrea/use/pull/140))
- Add touch swipe controls ([#141](https://github.com/sigrea/use/pull/141))
- Add text direction controls ([#142](https://github.com/sigrea/use/pull/142))
- Add text selection controls ([#143](https://github.com/sigrea/use/pull/143))
- Add textarea autosize controls ([#144](https://github.com/sigrea/use/pull/144))
- Add throttled ref history controls ([#145](https://github.com/sigrea/use/pull/145))
- Add useTimeAgo ([#146](https://github.com/sigrea/use/pull/146))
- Add useTimeAgoIntl ([#147](https://github.com/sigrea/use/pull/147))
- Add useTimeoutPoll ([#148](https://github.com/sigrea/use/pull/148))
- Add useTimestamp ([#149](https://github.com/sigrea/use/pull/149))
- Add useTitle ([#150](https://github.com/sigrea/use/pull/150))
- Add useToNumber ([#151](https://github.com/sigrea/use/pull/151))
- Add useToString ([#152](https://github.com/sigrea/use/pull/152))
- Add useTransition ([#153](https://github.com/sigrea/use/pull/153))
- Add useUrlSearchParams ([#154](https://github.com/sigrea/use/pull/154))
- Add useUserMedia ([#155](https://github.com/sigrea/use/pull/155))
- Add useVibrate ([#156](https://github.com/sigrea/use/pull/156))
- Add useVirtualList ([#157](https://github.com/sigrea/use/pull/157))
- Add useWakeLock ([#158](https://github.com/sigrea/use/pull/158))
- Add useWebNotification ([#159](https://github.com/sigrea/use/pull/159))
- Add useWebSocket ([#160](https://github.com/sigrea/use/pull/160))
- Add useWebWorker ([#161](https://github.com/sigrea/use/pull/161))
- Add useWebWorkerFn ([#162](https://github.com/sigrea/use/pull/162))
- Add useWindowFocus ([#163](https://github.com/sigrea/use/pull/163))
- Add useWindowScroll ([#164](https://github.com/sigrea/use/pull/164))
- Add watchArray ([#165](https://github.com/sigrea/use/pull/165))
- Add at-most watch helper ([#166](https://github.com/sigrea/use/pull/166))
- Add debounced watch helper ([#167](https://github.com/sigrea/use/pull/167))
- Add deep watch helper ([#168](https://github.com/sigrea/use/pull/168))
- Add ignorable watch helper ([#169](https://github.com/sigrea/use/pull/169))
- Add immediate watch helper ([#170](https://github.com/sigrea/use/pull/170))
- Add once watch helper ([#171](https://github.com/sigrea/use/pull/171))
- Add pausable watch helper ([#172](https://github.com/sigrea/use/pull/172))
- Add throttled watch helper ([#173](https://github.com/sigrea/use/pull/173))
- Add triggerable watch helper ([#174](https://github.com/sigrea/use/pull/174))
- Add filtered watch helper ([#175](https://github.com/sigrea/use/pull/175))
- Add truthy watch helper ([#176](https://github.com/sigrea/use/pull/176))
- Add generic projection helper ([#177](https://github.com/sigrea/use/pull/177))
- Add numeric projection helper ([#178](https://github.com/sigrea/use/pull/178))
- Add logical and helper ([#179](https://github.com/sigrea/use/pull/179))
- Add logical not helper ([#180](https://github.com/sigrea/use/pull/180))
- Add logical or helper ([#181](https://github.com/sigrea/use/pull/181))
- Add absolute value helper ([#182](https://github.com/sigrea/use/pull/182))
- Add average value helper ([#183](https://github.com/sigrea/use/pull/183))
- Add ceiling value helper ([#184](https://github.com/sigrea/use/pull/184))
- Add clamp value helper ([#185](https://github.com/sigrea/use/pull/185))
- Add floor value helper ([#186](https://github.com/sigrea/use/pull/186))
- Add reactive Math method helper ([#187](https://github.com/sigrea/use/pull/187))
- Add maximum value helper ([#188](https://github.com/sigrea/use/pull/188))
- Add minimum value helper ([#189](https://github.com/sigrea/use/pull/189))
- Add precision value helper ([#190](https://github.com/sigrea/use/pull/190))
- Add numeric projection helper ([#191](https://github.com/sigrea/use/pull/191))
- Add rounded value helper ([#192](https://github.com/sigrea/use/pull/192))
- Add sum value helper ([#193](https://github.com/sigrea/use/pull/193))
- Add truncated value helper ([#194](https://github.com/sigrea/use/pull/194))

### 🩹 Fixes

- Ignore invalid storage targets ([119705d](https://github.com/sigrea/use/commit/119705d))

### 📖 Documentation

- Classify Vue-specific coverage entries ([#10](https://github.com/sigrea/use/pull/10))

### 🏡 Chore

- Bootstrap @sigrea/use repository ([#1](https://github.com/sigrea/use/pull/1))
- Add Codex environment setup ([#195](https://github.com/sigrea/use/pull/195))
- Require core 0.6 and Node 24 for use ([#196](https://github.com/sigrea/use/pull/196))

### ❤️ Contributors

- Aose ([@aose-yuu](https://github.com/aose-yuu))
- Aose-yuu <aose.developer@gmail.com>

