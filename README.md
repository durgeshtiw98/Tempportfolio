# Durgesh Tiwari — Portfolio

A responsive, buildless portfolio styled after [Umoh Samuel’s portfolio](https://www.umohsg.com/), with Durgesh’s own projects, experience, education, and contact details. The design uses a black and off-white palette, orange accents, Plus Jakarta Sans typography, oversized type, and dashed editorial grids.

## Preview locally

From this directory, run `python3 -m http.server 8000 --directory dist` and visit http://localhost:8000.

## Features

- Full-screen navigation, keyboard focus management, and a small local terminal
- Persistent light/dark themes revealed by a sweep of soft drifting blobs, with an older-browser curtain fallback
- A small asterisk beside the name grows across the page and lifts away as an orange wave
- Button labels roll upward word by word on hover, matching the reference
- Complete experience, education, and technical skills
- Filterable project gallery and accessible project dialogs
- Email and social links, clipboard copy, and résumé PDF download
- Reduced-motion support, keyboard navigation, and print styles
- Lenis smooth scrolling driven by the GSAP ticker, with GSAP section reveals
- Cursor-driven perspective tilt and artwork parallax on project cards, with static cards on touch devices and in reduced-motion mode
- Dock magnification on social links and brief text scrambling on section labels
- A scroll-controlled render study with 48 local image frames and a monochrome-to-color image mask

## Edit

- `dist/index.html`: page content
- `dist/styles.css`: layout, colors, typography, responsive styles
- `dist/app.js`: project details and interactions
- `dist/swipe.js`: name reveal, button label rolls, section reveals, and the connected star/wave sequence
- `dist/cards.js`: project card tilt and artwork parallax
- `dist/effects.js`: dock, text scrambling, image sequence, and image mask
- `dist/assets/sequence/`: original render-study frames, regenerated with `node scripts/generate-sequence.mjs`
- `dist/vendor/`: locally served GSAP 3.15.1, ScrambleTextPlugin and Lenis 1.3.4 (MIT, `LICENSE-lenis.txt`), plus retained Observer/SplitText assets (license notices preserved)
- `dist/resume.html`: printable résumé source
- `dist/Durgesh-Tiwari-Resume.pdf`: downloadable résumé

GitHub profile links use codemonk33, and the Sidewatch repository link is verified. Other project dialogs provide details without guessing repository URLs. The menu and About section display the supplied portrait at `dist/assets/durgesh-tiwari.png`. LinkedIn links use the supplied durgesh-t-b22448455 profile.

Lenis smooths wheel and touch scrolling on one continuous page; it pauses while the menu or a dialog is open, scrollable panels keep native scrolling, and reduced-motion preferences turn it off. A sticky hero supplies the star transition’s scroll range without intercepting input. Theme and text animations respect reduced-motion preferences, including changes made while an animation is running. Heading and portrait reveals run as content enters the viewport. Navigation uses native anchor links and browser history. Reduced-motion preferences disable decorative motion. GSAP is served locally under its [standard license](https://gsap.com/standard-license/); no installation or build is needed.

Project cards adapt [GSAP’s cursor-driven perspective tilt](https://demos.gsap.com/demo/cursor-driven-perspective-tilt/), measuring a stationary outer card while rotating its inner surface. Versioned stylesheet and application script URLs keep cached assets consistent. Page content remains readable if animation scripts fail to load.

The social links use proximity magnification inspired by the [macOS Dock demo](https://demos.gsap.com/demo/macos-dock-effect/). Section labels briefly [scramble](https://demos.gsap.com/demo/text-scrambling/) while their accessible text stays unchanged. The Lab render study combines an [image sequence](https://demos.gsap.com/demo/image-sequence/) with an opposing [image mask](https://demos.gsap.com/demo/image-mask-on-scroll/). Original SVG frames load on demand with three concurrent decodes; touch devices use fewer frames. The scene has a short scroll range and a “Back to selected work” link to bypass it. Reduced-motion mode shows the static poster and removes the extra scroll space.

Plus Jakarta Sans is self-hosted in `dist/fonts/` under the included SIL Open Font License. Project illustrations and the rendering frames are original local assets.

## Verify scrolling

With the local server running and a dedicated Chrome instance accepting debugging connections on port 9222, run `node verify-scroll.mjs`. The check sends continuous wheel input down and back through every section, then verifies touch and keyboard scrolling, dialog cleanup, navigation, the image scene, and responsive layouts. It leaves résumé files unchanged.

## Deploy elsewhere

Deploy the `dist` directory with any static host, including Vercel. No installation or build command is required. `.openai/hosting.json` configures ChatGPT Sites hosting.
