# Third-Party Notices

This project (`chat-private`) is licensed under the **MIT License** (see `LICENSE`).

All **direct** runtime and development dependencies in `package.json` use approved permissive licenses (`MIT`, `ISC`, or `Apache-2.0`), with **zero GPL or AGPL packages** anywhere in the dependency tree. In particular, `@block65/webcrypto-web-push` (`MIT`) is used for Web Push instead of `web-push` (`MPL-2.0`), and `frimousse` (`MIT`) is used for the emoji picker.

---

## 1. Direct Runtime Dependencies (`dependencies`)

| Package                       | Resolved Version | License      | Source / Homepage                                      |
| :---------------------------- | :--------------- | :----------- | :----------------------------------------------------- |
| `@block65/webcrypto-web-push` | `2.0.0`          | `MIT`        | https://github.com/block65/webcrypto-web-push          |
| `@livekit/components-react`   | `2.9.26`         | `Apache-2.0` | https://github.com/livekit/components-js               |
| `@supabase/ssr`               | `0.12.7`         | `MIT`        | https://github.com/supabase/ssr                        |
| `@supabase/supabase-js`       | `2.120.0`        | `MIT`        | https://github.com/supabase/supabase-js                |
| `@tanstack/react-query`       | `5.108.7`        | `MIT`        | https://tanstack.com/query                             |
| `@tanstack/react-virtual`     | `3.14.34`        | `MIT`        | https://tanstack.com/virtual                           |
| `browser-image-compression`   | `2.0.2`          | `MIT`        | https://github.com/Donaldcwl/browser-image-compression |
| `class-variance-authority`    | `0.7.1`          | `Apache-2.0` | https://github.com/joe-bell/cva                        |
| `cloudinary`                  | `2.11.0`         | `MIT`        | https://cloudinary.com                                 |
| `clsx`                        | `2.1.1`          | `MIT`        | https://github.com/lukeed/clsx                         |
| `frimousse`                   | `0.4.0`          | `MIT`        | https://frimousse.liveblocks.io                        |
| `livekit-client`              | `2.26.3`         | `Apache-2.0` | https://github.com/livekit/client-sdk-js               |
| `livekit-server-sdk`          | `2.20.2`         | `Apache-2.0` | https://github.com/livekit/node-sdks                   |
| `lucide-react`                | `1.90.0`         | `ISC`        | https://lucide.dev                                     |
| `next`                        | `16.5.1`         | `MIT`        | https://nextjs.org                                     |
| `radix-ui`                    | `1.8.4`          | `MIT`        | https://radix-ui.com/primitives                        |
| `react`                       | `19.3.1`         | `MIT`        | https://react.dev                                      |
| `react-dom`                   | `19.3.1`         | `MIT`        | https://react.dev                                      |
| `server-only`                 | `0.0.1`          | `MIT`        | https://react.dev                                      |
| `sonner`                      | `2.0.8`          | `MIT`        | https://sonner.emilkowal.ski                           |
| `tailwind-merge`              | `3.7.3`          | `MIT`        | https://github.com/dcastil/tailwind-merge              |
| `zod`                         | `4.6.7`          | `MIT`        | https://zod.dev                                        |

---

## 2. Direct Development & Testing Dependencies (`devDependencies`)

| Package                     | Resolved Version | License      | Source / Homepage                                        |
| :-------------------------- | :--------------- | :----------- | :------------------------------------------------------- |
| `@playwright/test`          | `1.66.0`         | `Apache-2.0` | https://playwright.dev                                   |
| `@tailwindcss/postcss`      | `4.3.5`          | `MIT`        | https://tailwindcss.com                                  |
| `@testing-library/jest-dom` | `8.0.0`          | `MIT`        | https://github.com/testing-library/jest-dom              |
| `@testing-library/react`    | `16.3.3`         | `MIT`        | https://github.com/testing-library/react-testing-library |
| `@types/node`               | `26.6.12`        | `MIT`        | https://github.com/DefinitelyTyped/DefinitelyTyped       |
| `@types/react`              | `19.3.3`         | `MIT`        | https://github.com/DefinitelyTyped/DefinitelyTyped       |
| `@types/react-dom`          | `19.3.0`         | `MIT`        | https://github.com/DefinitelyTyped/DefinitelyTyped       |
| `@vitejs/plugin-react`      | `6.3.1`          | `MIT`        | https://github.com/vitejs/vite-plugin-react              |
| `eslint`                    | `9.39.5`         | `MIT`        | https://eslint.org                                       |
| `eslint-config-next`        | `16.5.1`         | `MIT`        | https://nextjs.org/docs/app/api-reference/config/eslint  |
| `jsdom`                     | `31.2.0`         | `MIT`        | https://github.com/jsdom/jsdom                           |
| `prettier`                  | `3.10.2`         | `MIT`        | https://prettier.io                                      |
| `supabase`                  | `3.6.0`          | `MIT`        | https://github.com/supabase/cli                          |
| `tailwindcss`               | `4.3.5`          | `MIT`        | https://tailwindcss.com                                  |
| `typescript`                | `5.9.3`          | `Apache-2.0` | https://www.typescriptlang.org                           |
| `vitest`                    | `5.1.2`          | `MIT`        | https://vitest.dev                                       |

---

## 3. Transitive Build / Internal Toolchain Dependencies

Audited across all 575 installed packages via `node scripts/verify-licenses.mjs`:

- **Permissive non-MIT/ISC/BSD/Apache-2.0 transitive utilities:**
  - `tslib@2.8.1` / `tslib@2.9.1` (`0BSD`)
  - `language-subtag-registry@0.3.23` (`CC0-1.0`)
  - `caniuse-lite@1.0.30001832` (`CC-BY-4.0`)
  - `argparse@2.0.1` (`Python-2.0`)
  - `graceful-fs@4.2.12`, `lru-cache@11.6.0`, `minimatch@11.0.12`, `@isaacs/nonrecursive-glob-match@1.1.0` (`BlueOak-1.0.0`)
- **Internal compile-time / dev-only transitive toolchain packages (pulled indirectly by Next.js / Tailwind CSS v4 / `eslint-config-next`, not imported directly by application code):**
  - `lightningcss@1.33.0` & `lightningcss-win32-x64-msvc@1.33.0` (`MPL-2.0`): internal CSS compiler used at build time by `@tailwindcss/postcss`.
  - `axe-core@4.14.1` (`MPL-2.0`): dev-only accessibility rule dataset pulled by `eslint-plugin-jsx-a11y` via `eslint-config-next`.
  - `@img/sharp-win32-x64@0.35.6` (`Apache-2.0 AND LGPL-3.0-or-later`): optional platform binary used internally by Next.js image optimization (`sharp` / `libvips`).

---

## 4. Assets, Fonts & External Services

- **Fonts:** `Plus Jakarta Sans` loaded via `next/font/google` (OFL-1.1 font data self-hosted by Next.js at build time).
- **Stickers:** Original self-drawn SVG stickers in `public/stickers/*.svg` (authored for this project under `MIT`).
- **Icons:** `lucide-react` (`ISC`). Zero Facebook/Messenger trademarks, logos, or assets are used.
