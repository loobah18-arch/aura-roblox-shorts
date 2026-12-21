import React from 'react';
import { Composition } from 'remotion';
import { AuraVideo } from './Video';
import timings from './timings.json';

export const RemotionRoot: React.FC = () => {
  const fps = timings.fps || 30;
  const totalFrames = timings.total_frames || 300;
  return (
    <Composition
      id="AuraRoblox"
      component={AuraVideo}
      durationInFrames={totalFrames}
      fps={fps}
      width={1080}
      height={1920}
    />
  );
};
