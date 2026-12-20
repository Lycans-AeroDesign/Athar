## [1.49.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.48.3...v1.49.0) (2026-12-20)

### Features

* **markdown:** show @-mentions as @Title instead of raw links ([89614ec](https://github.com/Lycans-AeroDesign/Athar/commit/89614ec82c3f19a9538b554dbe3d8f03282e1f3d))
* **search:** navigate global search results with arrow keys ([3e37f87](https://github.com/Lycans-AeroDesign/Athar/commit/3e37f874ac372f8f753660b81f3c2cf28e809f28))
* **ui:** revamp the interface ([afbc947](https://github.com/Lycans-AeroDesign/Athar/commit/afbc9473f08204d684ae074b26db1bf23d5b319e))
* **ui:** roll clipped truncated text into view ([e84d67f](https://github.com/Lycans-AeroDesign/Athar/commit/e84d67f138250b857b37cfc7f215eb52ee969c8f))
* **website:** add public landing page ([6a0bab4](https://github.com/Lycans-AeroDesign/Athar/commit/6a0bab44e1fa6131bb0ecd6615629f3b34a66a04))
* **website:** merge the public landing page into main ([91179e2](https://github.com/Lycans-AeroDesign/Athar/commit/91179e298e04e4419b09408e32c917ac5026efe1))
* **website:** new screenshots, missing features and a hosted option ([ca9cd0e](https://github.com/Lycans-AeroDesign/Athar/commit/ca9cd0ea70df0b81c2594cc1c777be903c721a97))
* **website:** redesign the landing page and support static hosting ([8e9ee5d](https://github.com/Lycans-AeroDesign/Athar/commit/8e9ee5dc1e2847c814b5051eedbb5e68083f71aa))
* **website:** tilt hero screenshot in 3D and enable static export ([bad6246](https://github.com/Lycans-AeroDesign/Athar/commit/bad6246933f7576c87768c2944fcf4390ebb14ff))

### Bug Fixes

* **auth:** stop reloads and multiple tabs from signing people out ([d64684c](https://github.com/Lycans-AeroDesign/Athar/commit/d64684ce0198853f391e34d5c15229b86c53c35e))
* **ci:** don't fail image builds when the GHA cache export errors ([73d9cd5](https://github.com/Lycans-AeroDesign/Athar/commit/73d9cd576c20456c1d822f2d0fcdd1a780f0ea41))
* **ui:** stack list page search, filters and actions on mobile ([c329085](https://github.com/Lycans-AeroDesign/Athar/commit/c32908589b4338308aed9c3aeaa8d101a7d67126))

## [1.48.3](https://github.com/Lycans-AeroDesign/Athar/compare/v1.48.2...v1.48.3) (2026-12-13)

### Bug Fixes

* **backups:** query org members via User so pyrefly can type the check ([cb88274](https://github.com/Lycans-AeroDesign/Athar/commit/cb88274e8a6095bcf8f65b4ac6464b52d799d7db))
* **deploy:** harden fresh-server setup, restore and production defaults ([da6398c](https://github.com/Lycans-AeroDesign/Athar/commit/da6398c7f25893409d1c749511613fc6cda13bf0))

## [1.48.2](https://github.com/Lycans-AeroDesign/Athar/compare/v1.48.1...v1.48.2) (2026-12-13)

### Bug Fixes

* **backups:** keep SOP co-authors and org settings through backup and restore ([20733c6](https://github.com/Lycans-AeroDesign/Athar/commit/20733c62c7686a163cb0bb8b552a5314d68e4719))
* **deps:** bump Django to 6.1.4 for CVE-2026-132092 and CVE-2026-124827 ([5109ab4](https://github.com/Lycans-AeroDesign/Athar/commit/5109ab4e96214e934987999c96ad65acd79ac8be))

## [1.48.1](https://github.com/Lycans-AeroDesign/Athar/compare/v1.48.0...v1.48.1) (2026-12-11)

### Bug Fixes

* **ui:** stop the drawer tagline overlapping the menu and fix theme color fields ([737484f](https://github.com/Lycans-AeroDesign/Athar/commit/737484fbdcb84dce2e52686811bf05f30df6b549))

## [1.48.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.47.0...v1.48.0) (2026-12-11)

### Features

* **knowledge:** show category and series/collections in search results and lists ([6e4cb7e](https://github.com/Lycans-AeroDesign/Athar/commit/6e4cb7e0f59654c67fcf3a9b4f71f6d3cf919444))

### Bug Fixes

* **knowledge:** satisfy pyrefly in list and search collection memberships ([cdbe9c0](https://github.com/Lycans-AeroDesign/Athar/commit/cdbe9c071b61e37aee928f3a2cb098f1b7613014))

## [1.47.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.46.0...v1.47.0) (2026-12-11)

### Features

* **whats-new:** announce the main changes since November 18 ([1d6922f](https://github.com/Lycans-AeroDesign/Athar/commit/1d6922fd0c5e9efc6e1a213e40e16edbaa921e43))

## [1.46.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.45.0...v1.46.0) (2026-12-11)

### Features

* **ui:** collapsible side menu, animated side panels and styled tooltips everywhere ([87680f5](https://github.com/Lycans-AeroDesign/Athar/commit/87680f5dda4ee8e144bcc1837e8a51db0332dc4e))

## [1.45.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.44.1...v1.45.0) (2026-12-11)

### Features

* **backups:** download backups through short-lived links and drop unencrypted archives ([de6218d](https://github.com/Lycans-AeroDesign/Athar/commit/de6218d90ac25323b14ab3c7244b880f0251e818))

## [1.44.1](https://github.com/Lycans-AeroDesign/Athar/compare/v1.44.0...v1.44.1) (2026-12-11)

### Performance Improvements

* **deploy:** run 2 gunicorn workers and 1 celery child to cut memory ([f334326](https://github.com/Lycans-AeroDesign/Athar/commit/f3343264e4f6071ae12a14925e90838bb38d06f1))

## [1.44.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.43.0...v1.44.0) (2026-12-07)

### Features

* **collections:** add a share button and reorder by drag or arrow keys only ([ccd6fdc](https://github.com/Lycans-AeroDesign/Athar/commit/ccd6fdc9557c1c491f77b33428e065fd46a9a9ba))

## [1.43.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.42.0...v1.43.0) (2026-12-06)

### Features

* **editor:** turn pasted @"Title" references into mentions ([24a152b](https://github.com/Lycans-AeroDesign/Athar/commit/24a152b750b29389ce1b5cd6b61862477828e9cb))

### Bug Fixes

* **ui:** hide the Published status pill on article and course pages ([1127e5c](https://github.com/Lycans-AeroDesign/Athar/commit/1127e5c540387035efa5f239cfef48c02bd73113))

## [1.42.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.41.0...v1.42.0) (2026-12-06)

### Features

* **collections:** label each item's type with a styled tooltip ([9cdd665](https://github.com/Lycans-AeroDesign/Athar/commit/9cdd665b51e2d726eca6f5bff8f348f273f3aa2e))
* **knowledge:** collapsible reading panels, collection descriptions and dashboard SOP count ([3eba5ef](https://github.com/Lycans-AeroDesign/Athar/commit/3eba5ef829fafa0109025486105f06e219196a96))

## [1.41.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.40.0...v1.41.0) (2026-12-06)

### Features

* **collections:** pick and edit a collection's scope, allow mixed series ([4489d44](https://github.com/Lycans-AeroDesign/Athar/commit/4489d44a3e13e8072fae8b41e7e94a5cf6eb965e))

### Bug Fixes

* **ui:** stop nested scrollbars around rendered markdown ([3befd3b](https://github.com/Lycans-AeroDesign/Athar/commit/3befd3b10e2a8a093a0f9de6af2ee574364684f4))

## [1.40.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.39.0...v1.40.0) (2026-12-03)

### Features

* **auth:** refresh the login, register and password reset pages ([7692c7d](https://github.com/Lycans-AeroDesign/Athar/commit/7692c7d15958f9b02bc22b54bca00de9c57146a1))
* **search:** find records by the text inside their attached PDFs ([a398585](https://github.com/Lycans-AeroDesign/Athar/commit/a398585acf38d1161a390f7fbafe180c10962af2))

### Bug Fixes

* **deps:** patch vulnerable frontend dependencies ([1b58997](https://github.com/Lycans-AeroDesign/Athar/commit/1b58997de494fbe5071a1a4cfe4477cde0730acd))
* **search:** satisfy pyrefly in PDF text extraction ([18679d5](https://github.com/Lycans-AeroDesign/Athar/commit/18679d5f2215e52caad0bdc7bc5904f53dbc8887))

## [1.39.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.38.0...v1.39.0) (2026-11-19)

### Features

* **deploy:** opt-in image update alerts and scheduled image/EOL scans ([4d8c485](https://github.com/Lycans-AeroDesign/Athar/commit/4d8c4856d00f5dcac3c5191286ddf9f94c119bb2))
* **platform:** show the client IP address in the error log ([a5558fd](https://github.com/Lycans-AeroDesign/Athar/commit/a5558fdce21f400a147a36316c182255900acaef))

### Bug Fixes

* **auth:** stop refresh-token reuse alarms from logging users out in a loop ([ecc38d1](https://github.com/Lycans-AeroDesign/Athar/commit/ecc38d1aa8c18db366032711f653dc9a280eccfe))
* make None-guards explicit so type checkers can follow them ([b6ee31f](https://github.com/Lycans-AeroDesign/Athar/commit/b6ee31f309a2ceba9a1293beffdee55229e2234b))

## [1.38.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.37.0...v1.38.0) (2026-11-18)

### Features

* **billing:** block registration and new invite codes while expired ([1282c1e](https://github.com/Lycans-AeroDesign/Athar/commit/1282c1e20a82c4563890bab54aa8a3a0af2c573c))
* **billing:** per-organization annual subscriptions ([ed6da87](https://github.com/Lycans-AeroDesign/Athar/commit/ed6da8792a6240cbf5dbbb126f79a6a55460f974))

### Bug Fixes

* **knowledge:** return 400, not 500, when editing an answer without a body ([0ae513d](https://github.com/Lycans-AeroDesign/Athar/commit/0ae513db783ab30f5e7332a4c0aa48cd65f10c86))

## [1.37.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.36.0...v1.37.0) (2026-11-16)

### Features

* **frontend:** focus the title field on create forms ([e3dc6a9](https://github.com/Lycans-AeroDesign/Athar/commit/e3dc6a9b8965948acea326911a5d5ebb7ecc0168))
* **frontend:** theme the page and main column scrollbars ([3d95eaa](https://github.com/Lycans-AeroDesign/Athar/commit/3d95eaafb51bae5bb47efbbe0305358ee8ca51ed))

### Bug Fixes

* **docker:** bind dev Postgres to localhost only ([47514b6](https://github.com/Lycans-AeroDesign/Athar/commit/47514b6ab23c239302dc49d24577896b520532aa))

## [1.36.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.35.0...v1.36.0) (2026-11-16)

### Features

* **frontend:** one release date in what's new, plus two new entries ([911a34e](https://github.com/Lycans-AeroDesign/Athar/commit/911a34e24a43edf9987651dc3a20838542430c1e))
* **frontend:** preview and edit tabs in the lesson editor ([4668fb4](https://github.com/Lycans-AeroDesign/Athar/commit/4668fb45473d43c8207126c7413ad38b581ab237))
* **frontend:** show document PDFs and images inline ([c28ac63](https://github.com/Lycans-AeroDesign/Athar/commit/c28ac63c2c148e005130aeb7044d48a09249997e))

## [1.35.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.34.0...v1.35.0) (2026-11-16)

### Features

* **frontend:** thin scrollbars and a scrolling modal body ([13ec977](https://github.com/Lycans-AeroDesign/Athar/commit/13ec9778c19da22694c5bb851b69afe17d27b494))

## [1.34.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.33.0...v1.34.0) (2026-11-15)

### Features

* **frontend:** clearer what's new layout with one release date ([d880560](https://github.com/Lycans-AeroDesign/Athar/commit/d880560457a8121252fe9c3ca435f7948d3e4459))

## [1.33.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.32.0...v1.33.0) (2026-11-15)

### Features

* **frontend:** what's new pop-up for user-facing changes ([72081ec](https://github.com/Lycans-AeroDesign/Athar/commit/72081ecc998600569f087becb8853c3a968ce0f1))

## [1.32.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.31.0...v1.32.0) (2026-11-15)

### Features

* **platform:** error log with tracebacks, and phone layout ([a69c220](https://github.com/Lycans-AeroDesign/Athar/commit/a69c220f357be1796cf8fd08abfddfcffea49b4d))

### Bug Fixes

* **ci:** dispatch docker publish with GITHUB_TOKEN ([83de677](https://github.com/Lycans-AeroDesign/Athar/commit/83de677ae5e0a9465f3ccc378204f939d76f26d5))

## [1.31.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.30.0...v1.31.0) (2026-11-15)

### Features

* **components:** image hover preview in grid view ([af9a057](https://github.com/Lycans-AeroDesign/Athar/commit/af9a057e1044c97911386cb215d0a8a7b022248d))
* **knowledge:** compare and restore article revisions ([c74899d](https://github.com/Lycans-AeroDesign/Athar/commit/c74899ddf1a9fe9290f11697cce33defa011268a))
* **knowledge:** read-only public share links ([669024a](https://github.com/Lycans-AeroDesign/Athar/commit/669024ab6d852cc4c323325dc0117aabad99e3fa))
* move deleted content to a 30-day trash ([df7c998](https://github.com/Lycans-AeroDesign/Athar/commit/df7c998a6a3a63f85da48a670c98376fca491f07))

## [1.30.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.29.0...v1.30.0) (2026-11-15)

### Features

* **files:** serve downscaled image thumbnails ([c60e35d](https://github.com/Lycans-AeroDesign/Athar/commit/c60e35dd5e758c2928f70de34c46a98427d242f1))
* **nginx:** add a report-only Content Security Policy ([0aa6185](https://github.com/Lycans-AeroDesign/Athar/commit/0aa6185739caaaa61a226b25e25c2eb582f99b83))

### Bug Fixes

* **backend:** malformed id filters, double-submit races, restore cleanup ([caaa47f](https://github.com/Lycans-AeroDesign/Athar/commit/caaa47fc2a216868880108a0369481568e253b40))
* **frontend:** RTL mirroring and translated training strings ([f108d0c](https://github.com/Lycans-AeroDesign/Athar/commit/f108d0c83b3e8c4fa5d76f4f51df568424377667))
* **frontend:** stale responses, load errors, and unsaved-changes guard ([aa240b7](https://github.com/Lycans-AeroDesign/Athar/commit/aa240b78bd93aca2fbe789e1e92af07c3e8cd949))
* **training:** validate curriculum import input ([592a2af](https://github.com/Lycans-AeroDesign/Athar/commit/592a2afaaf33a5b006dad2e67c85a47133d248fb))

### Performance Improvements

* **api:** cut per-request and per-row queries ([9351877](https://github.com/Lycans-AeroDesign/Athar/commit/9351877fb68b2d5c0b7ef23905f758badc2f1c32))
* **knowledge:** cache contribution scores and batch bookmark visibility ([3939784](https://github.com/Lycans-AeroDesign/Athar/commit/3939784216715f0168bd84e539680266b3d292cc))
* **server:** gthread gunicorn, connection reuse, gzip, Celery limits ([80d3f85](https://github.com/Lycans-AeroDesign/Athar/commit/80d3f85610abf2005eb36ae3ba0450f3201d5914))

## [1.29.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.28.0...v1.29.0) (2026-11-15)

### Features

* **markdown:** treat @-mentions as atomic, highlighted tokens ([9f47005](https://github.com/Lycans-AeroDesign/Athar/commit/9f470056eaa5d0124e9474a82d8a3ddcefaf7ea5))

### Bug Fixes

* **backups:** recover interrupted jobs and prevent overlapping restores ([0bcb33f](https://github.com/Lycans-AeroDesign/Athar/commit/0bcb33f48a4aafff2526960cc7760e90e4e3e3c3))
* **config:** refuse placeholder SECRET_KEY outside DEBUG, keep dev API local ([f54680b](https://github.com/Lycans-AeroDesign/Athar/commit/f54680bedc8da4f4f6de055a6f99db0e33599bb8))
* **deploy:** reload nginx for renewed certs and harden the deploy job ([5f128da](https://github.com/Lycans-AeroDesign/Athar/commit/5f128daf761c3b608da7b6032be96299a600a3c3))
* **knowledge:** validate CSV imports, reject duplicate categories, drop stale links ([44b543f](https://github.com/Lycans-AeroDesign/Athar/commit/44b543f9f8d28227281521a4377f0c823269a46e))
* **training:** keep inline uploads and fix ordering after deletes ([b6b9f4c](https://github.com/Lycans-AeroDesign/Athar/commit/b6b9f4c2272f9ec9fa81dc898ca74e787a997ea5))
* **training:** match link providers by parsed host, not substring ([9d5acf6](https://github.com/Lycans-AeroDesign/Athar/commit/9d5acf62fb06b27d1fedfe24922f91e80887ab43))
* **training:** stop the lesson quick editor deleting uploaded files ([1e4f619](https://github.com/Lycans-AeroDesign/Athar/commit/1e4f6196de640576eda1013dda48d26d3a98a7a1))
* **ui:** make clipped-text rolling smooth and stop it restarting ([1907c14](https://github.com/Lycans-AeroDesign/Athar/commit/1907c147e1c44f44e3008acd7e577a5935a4fd6a))

## [1.28.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.27.0...v1.28.0) (2026-11-14)

### Features

* **markdown:** show @-mentions as @Title instead of raw links ([846365a](https://github.com/Lycans-AeroDesign/Athar/commit/846365a2c6dd36d2921c0c9fb6fcbe3bfeef702a))
* **search:** navigate global search results with arrow keys ([d7b5bc3](https://github.com/Lycans-AeroDesign/Athar/commit/d7b5bc389abfad55ba2ff77e7e90324b244c71fc))
* **ui:** roll clipped truncated text into view ([54f8bb6](https://github.com/Lycans-AeroDesign/Athar/commit/54f8bb633e09ea6c8bdead34be9ae8689698c9fd))

### Bug Fixes

* **ui:** stack list page search, filters and actions on mobile ([5662724](https://github.com/Lycans-AeroDesign/Athar/commit/566272477facaa4ca55b1182126a57df0616b920))

## [1.27.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.26.0...v1.27.0) (2026-11-02)

### Features

* **documents:** add a grid view alongside the table ([71e13d9](https://github.com/Lycans-AeroDesign/Athar/commit/71e13d99820eaae1b438f64b7ea986411b5f380d))
* **policies:** walk through policy acceptance one step at a time ([5e4aaf9](https://github.com/Lycans-AeroDesign/Athar/commit/5e4aaf971ff3448efa3b6123c5dedbaba9e66e67))
* **projects:** show description, linked work and collaborators on cards ([5b5b3f3](https://github.com/Lycans-AeroDesign/Athar/commit/5b5b3f368204bbec0c218c7454a7049350608484))
* **training:** separate courses awaiting approval on the manage page ([d7d0403](https://github.com/Lycans-AeroDesign/Athar/commit/d7d0403cd564a429a9b4179d191ecb73b4e1352c))

### Bug Fixes

* **backups:** bound zstd decompression of uploaded archives ([5b77fad](https://github.com/Lycans-AeroDesign/Athar/commit/5b77fad0f6e9394a31af7a75b867742489a21917))
* **ui:** use the theme's amber for in-review and caution badges ([e0a7539](https://github.com/Lycans-AeroDesign/Athar/commit/e0a753927747a763882beba0755ff42a81e667c5))

## [1.26.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.25.0...v1.26.0) (2026-10-25)

### Features

* **backups:** accelerate backup compression using zstandard solid stream ([8fb2075](https://github.com/Lycans-AeroDesign/Athar/commit/8fb20751dd38d995f6afe956e7af7fed5e252f65))

## [1.25.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.24.0...v1.25.0) (2026-10-25)

### Features

* **accounts,backups:** enforce username validation, backup deletion, browser download, and lzma compression ([5d6c06f](https://github.com/Lycans-AeroDesign/Athar/commit/5d6c06f3dbb7bc8061e51262c72339fc53e10d3e))

## [1.24.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.23.0...v1.24.0) (2026-10-24)

### Features

* **training:** add course co-authors, delete override, media caching, and exercise document support ([b424187](https://github.com/Lycans-AeroDesign/Athar/commit/b42418767a8f15213d41f095cfde13d1739ce0c3))

## [1.23.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.22.0...v1.23.0) (2026-10-24)

### Features

* **knowledge:** fix course publish scoring attribution, add contributors modal, and render markdown in sop safety notes ([129fcc3](https://github.com/Lycans-AeroDesign/Athar/commit/129fcc35b5b799f042b29473ab50e4e44bb2a44b))

## [1.22.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.21.0...v1.22.0) (2026-10-24)

### Features

* **training:** add contribution scoring and profile links for course creators ([cbb95de](https://github.com/Lycans-AeroDesign/Athar/commit/cbb95deb27f62a2fd7cc2aacd73203e88ae7cacd))
* **training:** support SharePoint and Office embed iframes in lesson viewer and parser ([28b064f](https://github.com/Lycans-AeroDesign/Athar/commit/28b064fa1a22353ef1b4f047b2da6fb28f3d4477))

## [1.21.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.20.0...v1.21.0) (2026-10-24)

### Features

* **training:** curriculum import, interactive cropper, and lesson viewer enhancements ([bf09ba1](https://github.com/Lycans-AeroDesign/Athar/commit/bf09ba1dedb517f93ab2cf8b785b6ddaa2508fa4))

### Bug Fixes

* **frontend:** add size prop to Button and resolve course editor type errors ([0e498a9](https://github.com/Lycans-AeroDesign/Athar/commit/0e498a918fc6a4cbed41338c1de9b08732455bb9))
* **frontend:** resolve eslint rules for hooks, a11y, and unused imports ([f828885](https://github.com/Lycans-AeroDesign/Athar/commit/f8288854f641aed1b7e0c286bbfa4d6fea0edb6d))

## [1.20.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.19.0...v1.20.0) (2026-10-23)

### Features

* add SOP co-authors and share, crop existing images in markdown editor ([d70464a](https://github.com/Lycans-AeroDesign/Athar/commit/d70464a5d076b81e959225eb505a3073902b0c1b))
* **frontend:** crop pasted and dropped images in the markdown editor ([4e4c9a7](https://github.com/Lycans-AeroDesign/Athar/commit/4e4c9a79400d9d0095e2e41fefa51e7ba0c4b00e))

## [1.19.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.18.1...v1.19.0) (2026-10-23)

### Features

* **frontend:** flip the updated badge to the labeled creation date ([f64e8f9](https://github.com/Lycans-AeroDesign/Athar/commit/f64e8f9960e6b289205d51c736e57a61537added))
* **frontend:** show a last-updated badge atop every content page ([ad11375](https://github.com/Lycans-AeroDesign/Athar/commit/ad11375f351990f0404fea95e84218f0940e0fe9))

### Bug Fixes

* **frontend:** flip the updated badge to the exact timestamp on hover ([38b27be](https://github.com/Lycans-AeroDesign/Athar/commit/38b27be03c73159f99054e004ad3a4b17dcf0fab))
* **platform:** assert free <= total - used in the disk-summary test ([c87df1c](https://github.com/Lycans-AeroDesign/Athar/commit/c87df1cafc0d40c96876cd953449c2e6984527d6))
* **platform:** relax the disk-summary invariant to match shutil's math ([787bbd3](https://github.com/Lycans-AeroDesign/Athar/commit/787bbd34e096074c768f2d7a2e3f064ddefff45e))

## [1.18.1](https://github.com/Lycans-AeroDesign/Athar/compare/v1.18.0...v1.18.1) (2026-10-23)

### Bug Fixes

* **backups:** cover Collections and the upload limit in org backups ([d380d1a](https://github.com/Lycans-AeroDesign/Athar/commit/d380d1a3eebf682cda5e5ddb6248e8d7452319d9))
* **security:** stop leaking exception text and drop CI token privileges ([6599c5b](https://github.com/Lycans-AeroDesign/Athar/commit/6599c5b32002779378d9c05fda4e4114798d07f7))

## [1.18.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.17.0...v1.18.0) (2026-10-23)

### Features

* per-org upload limits and knowledge Collections/Series ([36cde8f](https://github.com/Lycans-AeroDesign/Athar/commit/36cde8f9ccb08edd53f9863157addca0de3a88ba))
* **platform:** show system disk usage on the instance dashboard ([28c8c1d](https://github.com/Lycans-AeroDesign/Athar/commit/28c8c1dc619edfe14bad0d70a0d5fe2bc65fc775))

## [1.17.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.16.0...v1.17.0) (2026-10-22)

### Features

* **frontend:** replace plain loading messages with per-page skeleton loaders ([8191606](https://github.com/Lycans-AeroDesign/Athar/commit/8191606900941b399f5c27e74515490a50648803))

### Bug Fixes

* **engineering:** link failure component/project relations and stop photo popovers blocking table clicks ([53f88bb](https://github.com/Lycans-AeroDesign/Athar/commit/53f88bbff343c0f0d5d540d654ce7e9f47cbea48))

## [1.16.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.15.0...v1.16.0) (2026-10-18)

### Features

* add platform admin dashboard for instance operators ([0cd24ef](https://github.com/Lycans-AeroDesign/Athar/commit/0cd24ef6bb991a426b1f87c26da42468194b81f2))
* **platform:** email-only password resets and a registration toggle ([ff6bdac](https://github.com/Lycans-AeroDesign/Athar/commit/ff6bdacbb0bc63d4577efa25eb44ea3f39a8411c))

## [1.15.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.14.0...v1.15.0) (2026-10-18)

### Features

* **backend:** add token reuse detection, tenant isolation tests, upload validation, data export and deletion, and opt-in error tracking ([80592dd](https://github.com/Lycans-AeroDesign/Athar/commit/80592dd58f4d64eddb79639ac6ce2cff6121b824))
* **frontend:** add Privacy & data tab for data export and account deletion ([cb1c05f](https://github.com/Lycans-AeroDesign/Athar/commit/cb1c05fdbb2e99fc78f8fbf1eeb5e43a0e3aad1e))

### Bug Fixes

* **docker:** drop npm from the frontend runtime image ([674137c](https://github.com/Lycans-AeroDesign/Athar/commit/674137c9771cf5bb79c21833974ad650a3666e93))

## [1.14.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.13.1...v1.14.0) (2026-10-18)

### Features

* encrypt backups, tighten data privacy, and index hot queries ([3f36555](https://github.com/Lycans-AeroDesign/Athar/commit/3f3655554ef4139abfefbbf0f16a2bf88b78e330))

## [1.13.1](https://github.com/Lycans-AeroDesign/Athar/compare/v1.13.0...v1.13.1) (2026-10-14)

### Bug Fixes

* **files:** add shared PdfViewer for mobile-safe PDF rendering ([72e1d04](https://github.com/Lycans-AeroDesign/Athar/commit/72e1d0498939e20d8fb25f9d5402cc578cc5743b))

## [1.13.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.12.1...v1.13.0) (2026-10-13)

### Features

* **settings:** group settings into routed sections with a live branding preview ([42fd05d](https://github.com/Lycans-AeroDesign/Athar/commit/42fd05dae64148d731276e37b19f9ff67c066775))
* **ui:** show a create action in empty list states ([9a491d7](https://github.com/Lycans-AeroDesign/Athar/commit/9a491d71570ceafce0e5a622ff9fda2d0cbb8b7f))

### Bug Fixes

* **search:** stop the scope filter overlapping the global search text ([1e0eb3f](https://github.com/Lycans-AeroDesign/Athar/commit/1e0eb3f7b2d5288c24498f3db20cebbc2d6122bd))

## [1.12.1](https://github.com/Lycans-AeroDesign/Athar/compare/v1.12.0...v1.12.1) (2026-10-12)

### Bug Fixes

* **organization:** keep the uploaded favicon applied across navigation ([a66990c](https://github.com/Lycans-AeroDesign/Athar/commit/a66990c4621ce3fb790c813961296cde9b289b7b))

## [1.12.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.11.0...v1.12.0) (2026-10-12)

### Features

* **help:** replace About with a Help page covering each section and Markdown ([38e265b](https://github.com/Lycans-AeroDesign/Athar/commit/38e265b2148dcce7303b47ba9f2a88b699f65f66))
* **markdown:** add math, code highlighting, callouts, heading links and image zoom ([ea6603a](https://github.com/Lycans-AeroDesign/Athar/commit/ea6603af641d1e9bd16a949d62ed16ecce21aeb0))
* **organization:** use the uploaded favicon as the browser tab icon ([ef617d9](https://github.com/Lycans-AeroDesign/Athar/commit/ef617d9df43f44618fa8abc9dd9dc48ccf65cc93))
* **settings:** flag unsaved changes and warn before losing them ([667c266](https://github.com/Lycans-AeroDesign/Athar/commit/667c266385672825c7771cb564973b90d21ddaaa))

## [1.11.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.10.1...v1.11.0) (2026-10-10)

### Features

* **backups:** restore the whole organization, including from an uploaded archive ([4cc6a74](https://github.com/Lycans-AeroDesign/Athar/commit/4cc6a74d404dc4732b4ca0c33178680ec966ec1a))

## [1.10.1](https://github.com/Lycans-AeroDesign/Athar/compare/v1.10.0...v1.10.1) (2026-10-09)

### Bug Fixes

* **deps:** update dependencies to patch security advisories ([2868027](https://github.com/Lycans-AeroDesign/Athar/commit/2868027dc295a0299c761e9997d3cb5a9b302c41))

## [1.10.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.9.0...v1.10.0) (2026-10-09)

### Features

* **accounts:** email password reset links and add self-service forgot-password ([37e3bb3](https://github.com/Lycans-AeroDesign/Athar/commit/37e3bb3c69ed98eca03bb4bffabb1a12a527c02a))
* **policies:** guide members through accepting every pending policy ([71dd9c5](https://github.com/Lycans-AeroDesign/Athar/commit/71dd9c5dd2665202a7ffa8ee62cc249faa575715))
* **settings:** add user search and a per-user actions menu ([881e9ae](https://github.com/Lycans-AeroDesign/Athar/commit/881e9aee79dbefe76b3b013c8ae8b287d1885f38))

## [1.9.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.8.0...v1.9.0) (2026-10-09)

### Features

* **accounts:** add admin-generated one-time password reset links ([c34fe86](https://github.com/Lycans-AeroDesign/Athar/commit/c34fe869c637b1d4b71be7aa4bf28384e8b61c31))
* **policies:** require members to accept privacy and confidentiality policies ([baa72f8](https://github.com/Lycans-AeroDesign/Athar/commit/baa72f89bf337ee9d014918604316dff47d8fbf5))

## [1.8.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.7.0...v1.8.0) (2026-10-09)

### Features

* **knowledge:** add co-authors to articles and questions ([5ffca8d](https://github.com/Lycans-AeroDesign/Athar/commit/5ffca8d8ede788a2d2f868c8a706f7f7978098ea))
* **knowledge:** add project picker, visibility inheritance and related content to creation forms ([6261712](https://github.com/Lycans-AeroDesign/Athar/commit/626171224ae067e654372cfb7c6694ea7fd49349))
* **knowledge:** edit and remove related-content links ([2a41afc](https://github.com/Lycans-AeroDesign/Athar/commit/2a41afc96102257071413bfe12c01928d34b7912))

### Bug Fixes

* **frontend:** prevent duplicate creates on repeated save clicks ([7a12e53](https://github.com/Lycans-AeroDesign/Athar/commit/7a12e53d540b71706538cabe005619dfa3360089))
* **knowledge:** scope write-serializer foreign keys to the caller's organization ([f7a5918](https://github.com/Lycans-AeroDesign/Athar/commit/f7a59189ecd124a0db1cc20c6c2efa2f68aae644))

## [1.7.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.6.1...v1.7.0) (2026-09-25)

### Features

* **components:** add workshop inventory with two-way CSV sync, switch pks to uuid7 ([888a9c4](https://github.com/Lycans-AeroDesign/Athar/commit/888a9c4aeade68247379146c3e222c62b213e449))
* **frontend:** add icons to dropdown options across forms and filters ([4c175b8](https://github.com/Lycans-AeroDesign/Athar/commit/4c175b81fe5f786c01b4f04f81cf175e812d31aa))

## [1.6.1](https://github.com/Lycans-AeroDesign/Athar/compare/v1.6.0...v1.6.1) (2026-09-24)

### Bug Fixes

* activity feed names/links and restricted-item leak, detail meta spacing, plain-text search snippets ([b3c749f](https://github.com/Lycans-AeroDesign/Athar/commit/b3c749f2fa8d41d77ae43d6e246e129b6f8caeee))

## [1.6.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.5.0...v1.6.0) (2026-09-24)

### Features

* restricted courses, security hardening and Node 24 CI actions ([c2d5047](https://github.com/Lycans-AeroDesign/Athar/commit/c2d50479cb00309aaa02d1dea28c02401ba0e89a))

## [1.5.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.4.3...v1.5.0) (2026-09-24)

### Features

* **frontend:** align course categories with knowledge categories workflow ([9c8dc13](https://github.com/Lycans-AeroDesign/Athar/commit/9c8dc13c1f86cacf3f751ff9718500403e2ae8ef))

### Bug Fixes

* **frontend:** mobile overflow on detail pages, course categories and account menu ([31c253d](https://github.com/Lycans-AeroDesign/Athar/commit/31c253deac80a3bfd8c7f50e3860dffe5f87a523))

## [1.4.3](https://github.com/Lycans-AeroDesign/Athar/compare/v1.4.2...v1.4.3) (2026-09-23)

### Bug Fixes

* **frontend:** swap import/export CSV icons on components page ([2d0ddd1](https://github.com/Lycans-AeroDesign/Athar/commit/2d0ddd17ff248b060d0d882460fc83143122ad99))

## [1.4.2](https://github.com/Lycans-AeroDesign/Athar/compare/v1.4.1...v1.4.2) (2026-09-23)

### Bug Fixes

* **deploy:** wire ENABLE_ORGANIZATION_REGISTRATION into prod compose ([72bfae8](https://github.com/Lycans-AeroDesign/Athar/commit/72bfae89974a4baad3e08fc74b2cb35112c1881a))
* **frontend:** mobile layout fixes and editor save/discard consistency ([0a38619](https://github.com/Lycans-AeroDesign/Athar/commit/0a38619715c22c0cc7508d66f760b3f5b63a610d))

## [1.4.1](https://github.com/Lycans-AeroDesign/Athar/compare/v1.4.0...v1.4.1) (2026-09-22)

### Bug Fixes

* **organization:** rate-limit and validate org self-signup properly ([147613a](https://github.com/Lycans-AeroDesign/Athar/commit/147613a8d4e8e8739f32b00d33702b963d123f65))

## [1.4.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.3.0...v1.4.0) (2026-09-22)

### Features

* **auth,organization,layout:** togglable org signup, login/register slogan, mobile sidebar fix ([ce70ef6](https://github.com/Lycans-AeroDesign/Athar/commit/ce70ef68949ed30858da26da5e8e798ce2f6dab5))

### Bug Fixes

* **auth:** avoid setState-in-effect lint error on register page ([09a2147](https://github.com/Lycans-AeroDesign/Athar/commit/09a21473e2723f558e7d5878b04d273a9f2d5242))
* **frontend:** surface plain-string backend validation errors correctly ([a2e64ba](https://github.com/Lycans-AeroDesign/Athar/commit/a2e64bae07ec8d3bf1ab5c88f0e2ef5c3abb0fcf))

## [1.3.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.2.0...v1.3.0) (2026-09-21)

### Features

* **auth:** allow logging in with username as well as email ([805b96d](https://github.com/Lycans-AeroDesign/Athar/commit/805b96d190cdc5ece5af5500a83317fab672fa1a))
* **training:** embed video/PDF resources inline, fix editor gaps and bugs ([22ad00c](https://github.com/Lycans-AeroDesign/Athar/commit/22ad00c0628b1231ea3a0faefbd393a938638775))

### Bug Fixes

* **frontend:** stop component photo hover preview from being clipped ([898c482](https://github.com/Lycans-AeroDesign/Athar/commit/898c48229556f1f3fecd5c391bc188c04aae3526))

## [1.2.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.1.0...v1.2.0) (2026-09-20)

### Features

* add CSV bulk import and sortable table view to Components, extend table view to Failures/Tests/Documents ([a8e9d8b](https://github.com/Lycans-AeroDesign/Athar/commit/a8e9d8be8d6f8d4c59bf1ca0c1b603adb815fe4d))

### Bug Fixes

* **docker:** give celery-beat a writable schedule file path ([9f05ec8](https://github.com/Lycans-AeroDesign/Athar/commit/9f05ec8a8abfd0544045b21d9bd3a6b98e242242))
* **docker:** set prod bridge network MTU to 1460 to match GCE NICs ([4c0e2cc](https://github.com/Lycans-AeroDesign/Athar/commit/4c0e2cc1d7a5907ee8c0902d8c0ca5268eac340d))

## [1.1.0](https://github.com/Lycans-AeroDesign/Athar/compare/v1.0.2...v1.1.0) (2026-09-17)

### Features

* add drag-and-drop uploads, progress, file preview, and orphan cleanup ([f75878c](https://github.com/Lycans-AeroDesign/Athar/commit/f75878c1a5c178d20d09dc0e2fdd8e0530c70bdd))

## [1.0.2](https://github.com/Lycans-AeroDesign/Athar/compare/v1.0.1...v1.0.2) (2026-09-15)

### Bug Fixes

* **docker:** stop baking a team's domain into published frontend images ([b592b2c](https://github.com/Lycans-AeroDesign/Athar/commit/b592b2cf65c5d478c2e4881d00d6a8622898c6aa))
* fix the org-fallback test's endpoint ([c93a13d](https://github.com/Lycans-AeroDesign/Athar/commit/c93a13de6120d26c734a9febd635becf22409fc5))
* **frontend:** fix invite highlight, onboarding tour, branding tab, mobile settings, course categories ([9e67690](https://github.com/Lycans-AeroDesign/Athar/commit/9e6769025a70b6f06f1acd3435d0b2c5a1b67044))

## [1.0.1](https://github.com/Lycans-AeroDesign/Athar/compare/v1.0.0...v1.0.1) (2026-09-14)

### Bug Fixes

* resolve public-org branding bug, back up Training content, default theme light ([94aa53a](https://github.com/Lycans-AeroDesign/Athar/commit/94aa53a5b17c23b5e92354753969fd5e6327cc27))

## 1.0.0 (2026-09-14)

### Features

* add a first-run product tour, rename roles to match team structure, and rebuild migrations ([9d7bcf3](https://github.com/Lycans-AeroDesign/Athar/commit/9d7bcf34ffad6656ecaaf9489e77d1c99b151d53))
* add an nginx reverse proxy and a health check endpoint ([dae2876](https://github.com/Lycans-AeroDesign/Athar/commit/dae287661e79f6d13ac3c7e442a25a4822e3a545))
* add authentication, RBAC, org settings, and i18n foundation ([faab19f](https://github.com/Lycans-AeroDesign/Athar/commit/faab19f5c69323c1eec5d6322e12ea7c9725082d))
* add bookmarks, restricted-access grants, and user blocking ([f91e64c](https://github.com/Lycans-AeroDesign/Athar/commit/f91e64cbad5fa00486c322ffa3d878348323815b))
* add inventory quantity, photo, and link fields to components, plus CSV export ([3d0d4df](https://github.com/Lycans-AeroDesign/Athar/commit/3d0d4df8093a09e3b8a2ac62367a47fb60d7a81a))
* add invitation-code registration, article archive/unarchive, and markdown image/diagram support ([3cb879e](https://github.com/Lycans-AeroDesign/Athar/commit/3cb879e478a36ef4cbfecbb4e87e20751369d4f8))
* add Knowledge module (articles + Q&A) as a minimal, non-throwaway first slice ([3a19d3d](https://github.com/Lycans-AeroDesign/Athar/commit/3a19d3dd0129cebb9b914ccfb09da3e28110cdfc))
* add mobile-aware tour, markdown help, and contribution score periods ([1e385d0](https://github.com/Lycans-AeroDesign/Athar/commit/1e385d07d62a9d7f53f9648448b639d23234f044))
* add Projects/Components/Failures/SOPs engineering domain, @-mention picker, and nav polish ([846f899](https://github.com/Lycans-AeroDesign/Athar/commit/846f8995da3a665f97dae69fa27b90de2d939b89))
* add S3-ready storage, Postgres search ranking, and backup/restore ([194884a](https://github.com/Lycans-AeroDesign/Athar/commit/194884ae78d53458f80dd85226aabfb331ae2c64))
* add tag-based browsing, fix RTL sidebar and avatar bugs, self-host fonts ([ba7c442](https://github.com/Lycans-AeroDesign/Athar/commit/ba7c4424dd25083047a0fd798efa1323fe3060e0))
* add Test/Document knowledge types, relationship registry, and profile pages ([672b7de](https://github.com/Lycans-AeroDesign/Athar/commit/672b7de1f7ea93d3a7f21f4130673c7c7531bc90))
* add Training Center - structured courses with modules, lessons, and progress tracking ([04f9fbe](https://github.com/Lycans-AeroDesign/Athar/commit/04f9fbe7adba9a2602f4cdaa79d1b85d11e018d9))
* add user profile pictures, used system-wide ([52f0509](https://github.com/Lycans-AeroDesign/Athar/commit/52f0509f3ae62d52cf25a42f7c1d2ad880ab9521))
* expand Knowledge workflows, harden backend security, and add user profiles ([178c26c](https://github.com/Lycans-AeroDesign/Athar/commit/178c26c9ff6af7a614c7e1731ea13d055f4c989e))
* lock down container exposure, add real HTTPS via Let's Encrypt, trim README for public release ([1d00fbf](https://github.com/Lycans-AeroDesign/Athar/commit/1d00fbf8c96ae2b32d5e488b20da139bdda8891d))
* make search consistent across content types and add configurable filters ([db9a917](https://github.com/Lycans-AeroDesign/Athar/commit/db9a917ac64681281ac85494a5113c6c3c6e1b29))
* paginate Knowledge, add visibility/relations/attachments, rebuild dashboard and search ([c77a669](https://github.com/Lycans-AeroDesign/Athar/commit/c77a6697f3f4fd746c22e6a2e523443fa124672f))
* remove primary domain setting, add a demo content seed command ([1567cf8](https://github.com/Lycans-AeroDesign/Athar/commit/1567cf8ddb16255ff2616a3874dfcdb9e85f611b))
* retrofit multi-tenancy and add a contribution/recognition system ([756d637](https://github.com/Lycans-AeroDesign/Athar/commit/756d6376e278395a5d8a5dd2f796fa5a5159be89))
* wire up Roles & Permissions UI, RTL support, and per-user preferences ([fdbb90a](https://github.com/Lycans-AeroDesign/Athar/commit/fdbb90ae78a8c57f91c7c77741da850e184e2652))

### Bug Fixes

* stabilize Q&A, engineering domain, and relation visibility ([808cc4c](https://github.com/Lycans-AeroDesign/Athar/commit/808cc4ce3d91106655238d2abcd055ba022ad7a9))
