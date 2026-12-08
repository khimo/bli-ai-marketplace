/** What the icons are rendered from: icon.svg, pwa.background_color and the layout. */
export function sourceStamp(app: string): string;
/** The stamp a PNG carries, or undefined for one not rendered by this script. */
export function renderedFrom(png: Buffer): string | undefined;
/** Wait until the drawing in `tab` has loaded; throws, naming `svgPath`, when it cannot be decoded. */
export function untilDecoded(tab: { waitForFunction(fn: () => unknown): Promise<{ jsonValue(): Promise<unknown> }> }, svgPath: string): Promise<void>;
/** Render public/icons/ from icon.svg, in Playwright's Chromium. */
export function renderIcons(app: string): Promise<void>;
