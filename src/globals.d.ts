import type { RendererKind } from "./renderer";

declare global {
  interface Window {
    /** Set once the scene has loaded and drawn a frame. The capture script waits for it. */
    __SCENE_READY__?: boolean;
    /** Set if the scene failed to start, so the capture script can stop waiting. */
    __SCENE_ERROR__?: string;
    /** Which renderer is really in use. */
    __RENDERER__?: RendererKind;
    /** GPU adapter or WebGL renderer string behind __RENDERER__. */
    __RENDERER_DETAIL__?: string;
  }
}

export {};
