/**
 * `hls.js/light` is hls.js without subtitles, alternate audio or DRM — all a
 * camera stream needs, at two thirds of the size. The package ships types for
 * its main entry only; the light build has the same API.
 */
declare module 'hls.js/light' {
  export { default } from 'hls.js';
}
