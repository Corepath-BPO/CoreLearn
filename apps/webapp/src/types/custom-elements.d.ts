import type { DetailedHTMLProps, VideoHTMLAttributes } from "react";

/**
 * Media Chrome and the hls-, youtube- and vimeo-video elements are web
 * components, so TypeScript needs telling they exist. React 19 passes unknown
 * props through as properties when the element defines them and as attributes
 * otherwise, which is what these elements expect.
 */
declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "hls-video": DetailedHTMLProps<
        VideoHTMLAttributes<HTMLVideoElement> & { slot?: string },
        HTMLVideoElement
      >;
      "youtube-video": DetailedHTMLProps<
        VideoHTMLAttributes<HTMLVideoElement> & {
          slot?: string;
          /** Extra player parameters, such as `disablekb`. */
          config?: Record<string, string | number>;
        },
        HTMLVideoElement
      >;
      "vimeo-video": DetailedHTMLProps<
        VideoHTMLAttributes<HTMLVideoElement> & { slot?: string },
        HTMLVideoElement
      >;
      "media-controller": DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement> & { audio?: boolean },
        HTMLElement
      >;
    }
  }
}

export {};
