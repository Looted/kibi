/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import type { Icon } from "@modelcontextprotocol/sdk/types.js";

const KIBI_LOGO_MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 308 309"><rect width="308" height="309" rx="64" fill="#1D1E23"/><ellipse cx="113.3" cy="150.9" rx="51.3" ry="51.5" fill="#A2D3F4"/><path d="M228.1 197.8L227.6 165.5H156.5L95.4 165.3V135.1H156.5L227.5 135.1V101.2H252.2V197.8Z" fill="#A2D3F4"/></svg>`;

const KIBI_ICON_SRC = `data:image/svg+xml;base64,${Buffer.from(
  KIBI_LOGO_MARK_SVG,
  "utf8",
).toString("base64")}`;

// The same mark rasterized at 128x128, for clients that show only PNG icons.
const KIBI_ICON_PNG_BASE64 =
  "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";

export const KIBI_ICONS: Icon[] = [
  {
    src: KIBI_ICON_SRC,
    mimeType: "image/svg+xml",
    sizes: ["any"],
  },
  {
    src: `data:image/png;base64,${KIBI_ICON_PNG_BASE64}`,
    mimeType: "image/png",
    sizes: ["128x128"],
  },
];
