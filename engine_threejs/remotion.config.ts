import { Config } from '@remotion/cli/config';

const gl = (process.env.REMOTION_GL || 'swangle') as
  | 'angle'
  | 'swangle'
  | 'swiftshader'
  | 'egl'
  | 'angle-egl'
  | 'vulkan';

Config.setChromiumOpenGlRenderer(gl);
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(92);
Config.setConcurrency(2);
Config.setDelayRenderTimeoutInMilliseconds(120000);
