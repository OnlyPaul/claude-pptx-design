Playwright Chromium is the browser binary that our verifier opens to render slides exactly as the
audience will see them. It is separate from the app’s own Electron window and is downloaded into the
project environment so verification stays pinned to the expected browser revision.

We need it to capture screenshots, check layout and asset loading, and support screenshot-based PPTX
export.

If it is missing, verification fails and the app cannot safely ship slide output or gallery thumbnails.
